use chrono::{DateTime, Utc};
use sea_orm::FromQueryResult;
use serde::Serialize;

use crate::domain::decimal::Decimal;
use crate::entities::savings_snapshot;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardSummary {
    pub total_income: Decimal,
    pub total_expenses: Decimal,
    pub net_savings: Decimal,
    pub total_savings: Decimal,
    pub expense_by_category: Vec<CategoryTotal>,
    pub income_by_category: Vec<CategoryTotal>,
    pub label_totals: Vec<LabelTotal>,
}

#[derive(Serialize, FromQueryResult)]
pub struct CategoryTotal {
    pub category: String,
    pub total: Decimal,
}

#[derive(Serialize, FromQueryResult)]
#[serde(rename_all = "camelCase")]
pub struct LabelTotal {
    pub label: String,
    pub color: String,
    pub total: Decimal,
    pub account_count: i64,
}

#[derive(Serialize)]
pub struct SavingsPointDto {
    pub at: DateTime<Utc>,
    pub total: Decimal,
}

impl From<savings_snapshot::Model> for SavingsPointDto {
    fn from(snapshot: savings_snapshot::Model) -> Self {
        Self {
            at: snapshot.at,
            total: snapshot.total,
        }
    }
}
