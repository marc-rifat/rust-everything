use chrono::Utc;
use sea_orm::{DatabaseConnection, TransactionTrait};

use super::dto::{DashboardSummary, SavingsPointDto};
use super::repo;
use crate::domain::decimal::Decimal;
use crate::domain::model::CategoryType;
use crate::error::ApiResult;
use crate::features::{accounts, flags};

pub async fn summary(db: &DatabaseConnection, user_id: i64) -> ApiResult<DashboardSummary> {
    let total_income = repo::total_amount(db, user_id, CategoryType::Income)
        .await?
        .unwrap_or_else(Decimal::zero);
    let total_expenses = repo::total_amount(db, user_id, CategoryType::Expense)
        .await?
        .unwrap_or_else(Decimal::zero);
    let total_savings = accounts::service::total_balance(db, user_id).await?;
    let label_totals = repo::totals_by_label(db, user_id).await?;

    Ok(DashboardSummary {
        net_savings: &total_income - &total_expenses,
        total_income,
        total_expenses,
        total_savings,
        expense_by_category: repo::totals_by_category(db, user_id, CategoryType::Expense).await?,
        income_by_category: repo::totals_by_category(db, user_id, CategoryType::Income).await?,
        label_totals,
    })
}

pub async fn savings_history(
    db: &DatabaseConnection,
    user_id: i64,
) -> ApiResult<Vec<SavingsPointDto>> {
    let points = repo::savings_history(db, user_id).await?;
    Ok(points.into_iter().map(SavingsPointDto::from).collect())
}

pub async fn reset_savings_history(db: &DatabaseConnection, user_id: i64) -> ApiResult<()> {
    flags::require(
        db,
        flags::SAVINGS_HISTORY_RESET,
        "Savings history reset is currently disabled.",
    )
    .await?;
    let tx = db.begin().await?;
    repo::delete_savings_history(&tx, user_id).await?;
    let total = accounts::service::total_balance(&tx, user_id).await?;
    accounts::repo::insert_snapshot(&tx, user_id, Utc::now(), &total).await?;
    tx.commit().await?;
    Ok(())
}
