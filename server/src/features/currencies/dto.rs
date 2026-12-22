use std::sync::LazyLock;

use regex::Regex;
use serde::{Deserialize, Serialize};

use crate::domain::text::java_trim;
use crate::entities::currency;
use crate::http::json::lenient;
use crate::http::validation::{FieldErrors, Validate};

static CURRENCY_CODE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new("^[A-Za-z]{3}$").expect("valid currency code pattern"));

#[derive(Serialize)]
pub struct CurrencyDto {
    pub id: i64,
    pub code: String,
}

impl From<currency::Model> for CurrencyDto {
    fn from(currency: currency::Model) -> Self {
        Self {
            id: currency.id,
            code: currency.code,
        }
    }
}

#[derive(Deserialize)]
pub struct CurrencyRequest {
    #[serde(default, deserialize_with = "lenient::string")]
    code: Option<String>,
}

impl Validate for CurrencyRequest {
    type Output = String;

    fn validate(self) -> Result<String, FieldErrors> {
        let mut errors = FieldErrors::default();
        errors.not_blank("code", &self.code);
        errors.pattern(
            "code",
            &self.code,
            &CURRENCY_CODE,
            "must be a 3-letter code like USD",
        );
        match self.code {
            Some(code) if errors.is_empty() => Ok(java_trim(&code).to_uppercase()),
            _ => Err(errors),
        }
    }
}
