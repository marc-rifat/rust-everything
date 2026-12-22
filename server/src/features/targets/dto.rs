use serde::{Deserialize, Serialize};

use crate::domain::decimal::Decimal;
use crate::domain::model::TargetType;
use crate::domain::text::java_trim;
use crate::entities::savings_target;
use crate::http::json::lenient;
use crate::http::validation::{FieldErrors, Validate};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TargetDto {
    pub id: i64,
    pub name: String,
    #[serde(rename = "type")]
    pub kind: TargetType,
    pub amount: Decimal,
    pub interest_rate: Option<Decimal>,
    pub monthly_payment: Option<Decimal>,
    pub savings_apy: Option<Decimal>,
}

impl From<savings_target::Model> for TargetDto {
    fn from(target: savings_target::Model) -> Self {
        Self {
            id: target.id,
            name: target.name,
            kind: target.kind,
            amount: target.amount,
            interest_rate: target.interest_rate,
            monthly_payment: target.monthly_payment,
            savings_apy: target.savings_apy,
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TargetRequest {
    #[serde(default, deserialize_with = "lenient::string")]
    name: Option<String>,
    #[serde(default, rename = "type")]
    kind: Option<TargetType>,
    #[serde(default, deserialize_with = "lenient::decimal")]
    amount: Option<Decimal>,
    #[serde(default, deserialize_with = "lenient::decimal")]
    interest_rate: Option<Decimal>,
    #[serde(default, deserialize_with = "lenient::decimal")]
    monthly_payment: Option<Decimal>,
    #[serde(default, deserialize_with = "lenient::decimal")]
    savings_apy: Option<Decimal>,
}

pub struct TargetInput {
    pub name: String,
    pub kind: TargetType,
    pub amount: Decimal,
    pub interest_rate: Option<Decimal>,
    pub monthly_payment: Option<Decimal>,
    pub savings_apy: Option<Decimal>,
}

impl Validate for TargetRequest {
    type Output = TargetInput;

    fn validate(self) -> Result<TargetInput, FieldErrors> {
        let mut errors = FieldErrors::default();
        errors.not_blank("name", &self.name);
        errors.size("name", &self.name, 0, 100);
        errors.not_null("type", &self.kind);
        errors.not_null("amount", &self.amount);
        errors.positive("amount", &self.amount);
        errors.digits("amount", &self.amount, 17, 2);
        errors.positive_or_zero("interestRate", &self.interest_rate);
        errors.digits("interestRate", &self.interest_rate, 3, 4);
        errors.positive("monthlyPayment", &self.monthly_payment);
        errors.digits("monthlyPayment", &self.monthly_payment, 17, 2);
        errors.positive_or_zero("savingsApy", &self.savings_apy);
        errors.digits("savingsApy", &self.savings_apy, 3, 4);
        match (self.name, self.kind, self.amount) {
            (Some(name), Some(kind), Some(amount)) if errors.is_empty() => Ok(TargetInput {
                name: java_trim(&name).to_owned(),
                kind,
                amount,
                interest_rate: self.interest_rate,
                monthly_payment: self.monthly_payment,
                savings_apy: self.savings_apy,
            }),
            _ => Err(errors),
        }
    }
}
