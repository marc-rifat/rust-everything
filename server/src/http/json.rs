use axum::body::Bytes;
use axum::extract::{FromRequest, Request};
use axum::http::HeaderMap;
use axum::http::header::CONTENT_TYPE;
use serde::de::DeserializeOwned;
use serde_json::Value;

use crate::error::ApiError;
use crate::http::validation::Validate;

pub struct Valid<T: Validate>(pub T::Output);

impl<S, T> FromRequest<S> for Valid<T>
where
    S: Send + Sync,
    T: DeserializeOwned + Validate,
{
    type Rejection = ApiError;

    async fn from_request(request: Request, state: &S) -> Result<Self, Self::Rejection> {
        if !has_json_content_type(request.headers()) {
            return Err(ApiError::UnsupportedMediaType);
        }
        let bytes = Bytes::from_request(request, state)
            .await
            .map_err(|rejection| ApiError::malformed(rejection.body_text()))?;
        if bytes.is_empty() {
            return Err(missing_body());
        }
        let value: Value = serde_json::from_slice(&bytes).map_err(parse_error)?;
        let body: T = match value {
            Value::Null => return Err(missing_body()),
            Value::Object(_) => serde_json::from_value(value).map_err(parse_error)?,
            other => return Err(not_an_object(&other)),
        };
        body.validate().map(Valid).map_err(ApiError::Validation)
    }
}

fn has_json_content_type(headers: &HeaderMap) -> bool {
    headers
        .get(CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(';').next())
        .map(|essence| essence.trim().to_ascii_lowercase())
        .is_some_and(|essence| {
            essence == "application/json"
                || (essence.starts_with("application/") && essence.ends_with("+json"))
        })
}

fn missing_body() -> ApiError {
    ApiError::malformed("Required request body is missing")
}

fn not_an_object(value: &Value) -> ApiError {
    ApiError::malformed(format!(
        "JSON parse error: expected an object, found {value}"
    ))
}

fn parse_error(error: serde_json::Error) -> ApiError {
    ApiError::malformed(format!("JSON parse error: {error}"))
}

pub mod lenient {
    use serde::de::Error;
    use serde::{Deserialize, Deserializer};
    use serde_json::{Number, Value};

    use crate::domain::decimal::Decimal;
    use crate::domain::text::java_trim;

    pub fn string<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Option<String>, D::Error> {
        match Value::deserialize(deserializer)? {
            Value::Null => Ok(None),
            Value::String(text) => Ok(Some(text)),
            Value::Number(number) => Ok(Some(number.to_string())),
            Value::Bool(flag) => Ok(Some(flag.to_string())),
            other => Err(mismatch("a string", &other)),
        }
    }

    pub fn decimal<'de, D: Deserializer<'de>>(
        deserializer: D,
    ) -> Result<Option<Decimal>, D::Error> {
        match Value::deserialize(deserializer)? {
            Value::Null => Ok(None),
            Value::Number(number) => to_decimal(&number.to_string()).map(Some),
            Value::String(text) => match java_trim(&text) {
                "" => Ok(None),
                trimmed => to_decimal(trimmed).map(Some),
            },
            other => Err(mismatch("a number", &other)),
        }
    }

    pub fn long<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Option<i64>, D::Error> {
        to_long(Value::deserialize(deserializer)?)
    }

    pub fn long_list<'de, D: Deserializer<'de>>(
        deserializer: D,
    ) -> Result<Option<Vec<Option<i64>>>, D::Error> {
        match Value::deserialize(deserializer)? {
            Value::Null => Ok(None),
            Value::Array(items) => items
                .into_iter()
                .map(to_long)
                .collect::<Result<_, _>>()
                .map(Some),
            other => Err(mismatch("an array", &other)),
        }
    }

    pub fn boolean<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Option<bool>, D::Error> {
        match Value::deserialize(deserializer)? {
            Value::Null => Ok(None),
            Value::Bool(flag) => Ok(Some(flag)),
            Value::Number(number) => match integer(&number) {
                Some(integer) => Ok(Some(integer != 0)),
                None => Err(mismatch("a boolean", &Value::Number(number))),
            },
            Value::String(text) => match java_trim(&text) {
                "" => Ok(None),
                "true" | "True" | "TRUE" => Ok(Some(true)),
                "false" | "False" | "FALSE" => Ok(Some(false)),
                _ => Err(mismatch("a boolean", &Value::String(text))),
            },
            other => Err(mismatch("a boolean", &other)),
        }
    }

    fn to_long<E: Error>(value: Value) -> Result<Option<i64>, E> {
        match value {
            Value::Null => Ok(None),
            Value::Number(number) => match integer(&number).or_else(|| truncated(&number)) {
                Some(integer) => Ok(Some(integer)),
                None => Err(mismatch("a 64-bit integer", &Value::Number(number))),
            },
            Value::String(text) => match java_trim(&text) {
                "" => Ok(None),
                trimmed => trimmed
                    .parse()
                    .map(Some)
                    .map_err(|_| mismatch("a 64-bit integer", &Value::String(text.clone()))),
            },
            other => Err(mismatch("a 64-bit integer", &other)),
        }
    }

    fn to_decimal<E: Error>(text: &str) -> Result<Decimal, E> {
        Decimal::parse(text).ok_or_else(|| E::custom(format!("\"{text}\" is not a valid number")))
    }

    fn integer(number: &Number) -> Option<i64> {
        number.to_string().parse().ok()
    }

    fn truncated(number: &Number) -> Option<i64> {
        let text = number.to_string();
        if !text.contains(['.', 'e', 'E']) {
            return None;
        }
        let value: f64 = text.parse().ok()?;
        let whole = value.trunc();
        (whole >= i64::MIN as f64 && whole <= i64::MAX as f64).then_some(whole as i64)
    }

    fn mismatch<E: Error>(expected: &str, found: &Value) -> E {
        E::custom(format!("expected {expected}, found {found}"))
    }
}

#[cfg(test)]
mod tests {
    use serde::Deserialize;

    use super::lenient;
    use crate::domain::decimal::Decimal;

    #[derive(Deserialize)]
    struct Probe {
        #[serde(default, deserialize_with = "lenient::string")]
        text: Option<String>,
        #[serde(default, deserialize_with = "lenient::decimal")]
        amount: Option<Decimal>,
        #[serde(default, deserialize_with = "lenient::long")]
        id: Option<i64>,
        #[serde(default, deserialize_with = "lenient::long_list")]
        ids: Option<Vec<Option<i64>>>,
        #[serde(default, deserialize_with = "lenient::boolean")]
        flag: Option<bool>,
    }

    fn probe(json: &str) -> Result<Probe, serde_json::Error> {
        let value: serde_json::Value = serde_json::from_str(json)?;
        serde_json::from_value(value)
    }

    #[test]
    fn missing_and_null_fields_become_none() {
        let parsed = probe(r#"{"text":null,"amount":null}"#).unwrap();
        assert!(parsed.text.is_none() && parsed.amount.is_none() && parsed.id.is_none());
        assert!(parsed.ids.is_none() && parsed.flag.is_none());
    }

    #[test]
    fn strings_accept_scalars_but_not_containers() {
        assert_eq!(probe(r#"{"text":"x"}"#).unwrap().text.as_deref(), Some("x"));
        assert_eq!(
            probe(r#"{"text":123}"#).unwrap().text.as_deref(),
            Some("123")
        );
        assert_eq!(
            probe(r#"{"text":1.50}"#).unwrap().text.as_deref(),
            Some("1.50")
        );
        assert_eq!(
            probe(r#"{"text":true}"#).unwrap().text.as_deref(),
            Some("true")
        );
        assert!(probe(r#"{"text":["x"]}"#).is_err());
        assert!(probe(r#"{"text":{}}"#).is_err());
    }

    #[test]
    fn decimals_keep_their_literal_scale() {
        let text = |json| {
            probe(json)
                .unwrap()
                .amount
                .map(|amount| amount.java_string())
        };
        assert_eq!(text(r#"{"amount":100}"#).as_deref(), Some("100"));
        assert_eq!(text(r#"{"amount":0.10}"#).as_deref(), Some("0.10"));
        assert_eq!(text(r#"{"amount":1E+3}"#).as_deref(), Some("1E+3"));
        assert_eq!(text(r#"{"amount":"12.5"}"#).as_deref(), Some("12.5"));
        assert_eq!(text(r#"{"amount":" 7.50 "}"#).as_deref(), Some("7.50"));
        assert_eq!(text(r#"{"amount":""}"#), None);
        assert!(probe(r#"{"amount":"abc"}"#).is_err());
        assert!(probe(r#"{"amount":true}"#).is_err());
    }

    #[test]
    fn longs_accept_numeric_strings_and_truncate_fractions() {
        assert_eq!(probe(r#"{"id":5}"#).unwrap().id, Some(5));
        assert_eq!(probe(r#"{"id":"2"}"#).unwrap().id, Some(2));
        assert_eq!(probe(r#"{"id":1.0}"#).unwrap().id, Some(1));
        assert_eq!(probe(r#"{"id":2.7}"#).unwrap().id, Some(2));
        assert_eq!(probe(r#"{"id":""}"#).unwrap().id, None);
        assert!(probe(r#"{"id":"1 OR 1=1"}"#).is_err());
        assert!(probe(r#"{"id":99999999999999999999}"#).is_err());
        assert!(probe(r#"{"id":true}"#).is_err());
    }

    #[test]
    fn long_lists_need_an_array_and_keep_null_elements() {
        assert_eq!(
            probe(r#"{"ids":["1",2.0,null]}"#).unwrap().ids,
            Some(vec![Some(1), Some(2), None])
        );
        assert_eq!(probe(r#"{"ids":[]}"#).unwrap().ids, Some(vec![]));
        assert!(probe(r#"{"ids":5}"#).is_err());
    }

    #[test]
    fn booleans_accept_text_and_integers() {
        assert_eq!(probe(r#"{"flag":true}"#).unwrap().flag, Some(true));
        assert_eq!(probe(r#"{"flag":"false"}"#).unwrap().flag, Some(false));
        assert_eq!(probe(r#"{"flag":1}"#).unwrap().flag, Some(true));
        assert_eq!(probe(r#"{"flag":0}"#).unwrap().flag, Some(false));
        assert!(probe(r#"{"flag":"yes"}"#).is_err());
        assert!(probe(r#"{"flag":1.5}"#).is_err());
    }

    #[test]
    fn the_last_duplicate_key_wins_and_unknown_keys_are_ignored() {
        let parsed = probe(r#"{"text":"a","text":"b","extra":1}"#).unwrap();
        assert_eq!(parsed.text.as_deref(), Some("b"));
    }
}
