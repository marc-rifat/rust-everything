use axum::extract::{FromRequestParts, Path};
use axum::http::request::Parts;

use crate::domain::text::is_java_whitespace;
use crate::error::ApiError;

pub struct PathId(pub i64);

impl<S: Send + Sync> FromRequestParts<S> for PathId {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let Path(raw) = Path::<String>::from_request_parts(parts, state)
            .await
            .map_err(|rejection| ApiError::malformed(rejection.body_text()))?;
        parse_long("id", &raw).map(PathId)
    }
}

pub fn parse_long(parameter: &str, raw: &str) -> Result<i64, ApiError> {
    let text = without_whitespace(raw);
    parse_integer(&text)
        .and_then(|value| i64::try_from(value).ok())
        .ok_or_else(|| conversion_error(parameter, "java.lang.Long", &text))
}

pub fn parse_int(parameter: &str, raw: &str) -> Result<i32, ApiError> {
    let text = without_whitespace(raw);
    parse_integer(&text)
        .and_then(|value| i32::try_from(value).ok())
        .ok_or_else(|| conversion_error(parameter, "int", &text))
}

fn without_whitespace(raw: &str) -> String {
    raw.chars().filter(|c| !is_java_whitespace(*c)).collect()
}

fn parse_integer(text: &str) -> Option<i128> {
    let (negative, unsigned) = match text.strip_prefix('-') {
        Some(rest) => (true, rest),
        None => (false, text.strip_prefix('+').unwrap_or(text)),
    };
    let hex = ["0x", "0X", "#"]
        .iter()
        .find_map(|prefix| unsigned.strip_prefix(prefix));
    let (digits, radix) = match hex {
        Some(digits) => (digits, 16),
        None => (unsigned, 10),
    };
    if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_alphanumeric()) {
        return None;
    }
    let magnitude = i128::from_str_radix(digits, radix).ok()?;
    Some(if negative { -magnitude } else { magnitude })
}

fn conversion_error(parameter: &str, target: &str, text: &str) -> ApiError {
    ApiError::malformed(format!(
        "Method parameter '{parameter}': Failed to convert value of type 'java.lang.String' \
         to required type '{target}'; For input string: \"{text}\""
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_decimal_hex_and_surrounding_whitespace() {
        assert_eq!(parse_long("id", "42").unwrap(), 42);
        assert_eq!(parse_long("id", "+7").unwrap(), 7);
        assert_eq!(parse_long("id", "-7").unwrap(), -7);
        assert_eq!(parse_long("id", " 1").unwrap(), 1);
        assert_eq!(parse_long("id", "0x1F").unwrap(), 31);
        assert_eq!(parse_long("id", "#10").unwrap(), 16);
        assert_eq!(parse_long("id", "9223372036854775807").unwrap(), i64::MAX);
    }

    #[test]
    fn rejects_text_and_out_of_range_values_with_the_spring_message() {
        for raw in [
            "abc",
            "",
            "1.5",
            "99999999999999999999",
            "1' OR '1'='1",
            "--1",
            "0x",
        ] {
            assert!(parse_long("id", raw).is_err(), "{raw}");
        }
        assert_eq!(
            parse_long("id", "abc").unwrap_err().to_string(),
            "Malformed request: Method parameter 'id': Failed to convert value of type \
             'java.lang.String' to required type 'java.lang.Long'; For input string: \"abc\""
        );
        assert_eq!(
            parse_long("id", "1' OR '1'='1").unwrap_err().to_string(),
            "Malformed request: Method parameter 'id': Failed to convert value of type \
             'java.lang.String' to required type 'java.lang.Long'; For input string: \"1'OR'1'='1\""
        );
        assert_eq!(
            parse_int("page", "2147483648").unwrap_err().to_string(),
            "Malformed request: Method parameter 'page': Failed to convert value of type \
             'java.lang.String' to required type 'int'; For input string: \"2147483648\""
        );
    }
}
