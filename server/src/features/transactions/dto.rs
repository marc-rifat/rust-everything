use chrono::{DateTime, Utc};
use sea_orm::FromQueryResult;
use serde::{Deserialize, Serialize};

use crate::domain::decimal::Decimal;
use crate::domain::model::CategoryType;
use crate::http::json::lenient;
use crate::http::validation::{FieldErrors, Validate};

#[derive(Serialize, FromQueryResult)]
#[serde(rename_all = "camelCase")]
pub struct TransactionDto {
    pub id: i64,
    pub account_id: i64,
    pub account_name: String,
    pub category_id: i64,
    pub category_name: String,
    #[serde(rename = "type")]
    pub kind: CategoryType,
    pub amount: Decimal,
    pub description: Option<String>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransactionRequest {
    #[serde(default, deserialize_with = "lenient::long")]
    account_id: Option<i64>,
    #[serde(default, deserialize_with = "lenient::long")]
    category_id: Option<i64>,
    #[serde(default, deserialize_with = "lenient::decimal")]
    amount: Option<Decimal>,
    #[serde(default, deserialize_with = "lenient::string")]
    description: Option<String>,
}

pub struct TransactionInput {
    pub account_id: i64,
    pub category_id: i64,
    pub amount: Decimal,
    pub description: Option<String>,
}

impl Validate for TransactionRequest {
    type Output = TransactionInput;

    fn validate(self) -> Result<TransactionInput, FieldErrors> {
        let mut errors = FieldErrors::default();
        errors.not_null("accountId", &self.account_id);
        errors.not_null("categoryId", &self.category_id);
        errors.not_null("amount", &self.amount);
        errors.positive("amount", &self.amount);
        errors.digits("amount", &self.amount, 17, 2);
        errors.size("description", &self.description, 0, 255);
        match (self.account_id, self.category_id, self.amount) {
            (Some(account_id), Some(category_id), Some(amount)) if errors.is_empty() => {
                Ok(TransactionInput {
                    account_id,
                    category_id,
                    amount,
                    description: self.description,
                })
            }
            _ => Err(errors),
        }
    }
}
