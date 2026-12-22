use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::domain::decimal::Decimal;
use crate::domain::model::AccountType;
use crate::domain::text::java_trim;
use crate::features::labels::dto::LabelDto;
use crate::http::json::lenient;
use crate::http::validation::{FieldErrors, Validate};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountDto {
    pub id: i64,
    pub name: String,
    #[serde(rename = "type")]
    pub kind: AccountType,
    pub balance: Decimal,
    pub currency: String,
    pub labels: Vec<LabelDto>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountRequest {
    #[serde(default, deserialize_with = "lenient::string")]
    name: Option<String>,
    #[serde(default, rename = "type")]
    kind: Option<AccountType>,
    #[serde(default, deserialize_with = "lenient::decimal")]
    balance: Option<Decimal>,
    #[serde(default, deserialize_with = "lenient::string")]
    currency: Option<String>,
    #[serde(default, deserialize_with = "lenient::long_list")]
    label_ids: Option<Vec<Option<i64>>>,
}

pub struct AccountInput {
    pub name: String,
    pub kind: AccountType,
    pub balance: Decimal,
    pub currency: String,
    pub label_ids: Vec<Option<i64>>,
}

impl Validate for AccountRequest {
    type Output = AccountInput;

    fn validate(self) -> Result<AccountInput, FieldErrors> {
        let mut errors = FieldErrors::default();
        errors.not_blank("name", &self.name);
        errors.size("name", &self.name, 0, 100);
        errors.not_null("type", &self.kind);
        errors.not_null("balance", &self.balance);
        errors.digits("balance", &self.balance, 17, 2);
        errors.not_blank("currency", &self.currency);
        errors.size("currency", &self.currency, 3, 3);
        match (self.name, self.kind, self.balance, self.currency) {
            (Some(name), Some(kind), Some(balance), Some(currency)) if errors.is_empty() => {
                Ok(AccountInput {
                    name: java_trim(&name).to_owned(),
                    kind,
                    balance,
                    currency: currency.to_uppercase(),
                    label_ids: self.label_ids.unwrap_or_default(),
                })
            }
            _ => Err(errors),
        }
    }
}
