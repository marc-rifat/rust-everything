use chrono::Utc;
use sea_orm::{ConnectionTrait, DatabaseConnection, TransactionTrait};

use super::dto::{TransactionDto, TransactionInput};
use super::repo::{self, TransactionValues};
use crate::domain::model::AuditAction;
use crate::domain::text::is_java_blank;
use crate::error::{ApiError, ApiResult};
use crate::features::audit::{self, Changes};
use crate::features::{accounts, categories};

const ENTITY: &str = "ENTRY";

pub async fn list(db: &DatabaseConnection, user_id: i64) -> ApiResult<Vec<TransactionDto>> {
    Ok(repo::list(db, user_id).await?)
}

pub async fn create(
    db: &DatabaseConnection,
    user_id: i64,
    input: TransactionInput,
) -> ApiResult<TransactionDto> {
    let tx = db.begin().await?;
    let account = accounts::service::find_owned(&tx, user_id, input.account_id).await?;
    let category = categories::service::find_owned(&tx, user_id, input.category_id).await?;
    let updated_at = Utc::now();
    let id = repo::insert(
        &tx,
        user_id,
        TransactionValues {
            account_id: account.id,
            category_id: category.id,
            kind: category.kind,
            amount: &input.amount,
            description: input.description.as_deref(),
            updated_at,
        },
    )
    .await?;

    let transaction = TransactionDto {
        id,
        account_id: account.id,
        account_name: account.name,
        category_id: category.id,
        category_name: category.name,
        kind: category.kind,
        amount: input.amount,
        description: input.description,
        updated_at,
    };
    audit::record(
        &tx,
        user_id,
        AuditAction::Created,
        ENTITY,
        id,
        &summary(&transaction),
    )
    .await?;
    tx.commit().await?;
    Ok(transaction)
}

pub async fn update(
    db: &DatabaseConnection,
    user_id: i64,
    id: i64,
    input: TransactionInput,
) -> ApiResult<TransactionDto> {
    let tx = db.begin().await?;
    let existing = find_owned(&tx, user_id, id).await?;
    let category = categories::service::find_owned(&tx, user_id, input.category_id).await?;
    let account = accounts::service::find_owned(&tx, user_id, input.account_id).await?;

    let old_name = display_name(existing.description.as_deref(), &existing.category_name);
    let new_name = display_name(input.description.as_deref(), &category.name);
    let detail = Changes::new()
        .rename(old_name, new_name)
        .amount("amount", Some(&existing.amount), Some(&input.amount))
        .field("category", &existing.category_name, &category.name)
        .field("account", &existing.account_name, &account.name);

    let changed = existing.account_id != account.id
        || existing.category_id != category.id
        || existing.kind != category.kind
        || existing.amount != input.amount
        || existing.description != input.description;
    if changed {
        repo::update(
            &tx,
            id,
            TransactionValues {
                account_id: account.id,
                category_id: category.id,
                kind: category.kind,
                amount: &input.amount,
                description: input.description.as_deref(),
                updated_at: Utc::now(),
            },
        )
        .await?;
    }
    audit::record(
        &tx,
        user_id,
        AuditAction::Updated,
        ENTITY,
        id,
        &detail.about(new_name),
    )
    .await?;
    tx.commit().await?;

    Ok(TransactionDto {
        id,
        account_id: account.id,
        account_name: account.name,
        category_id: category.id,
        category_name: category.name,
        kind: category.kind,
        amount: input.amount,
        description: input.description,
        updated_at: existing.updated_at,
    })
}

pub async fn remove(db: &DatabaseConnection, user_id: i64, id: i64) -> ApiResult<()> {
    let tx = db.begin().await?;
    let existing = find_owned(&tx, user_id, id).await?;
    audit::record(
        &tx,
        user_id,
        AuditAction::Deleted,
        ENTITY,
        id,
        &summary(&existing),
    )
    .await?;
    repo::delete(&tx, id).await?;
    tx.commit().await?;
    Ok(())
}

async fn find_owned<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    id: i64,
) -> ApiResult<TransactionDto> {
    repo::find(db, user_id, id)
        .await?
        .ok_or_else(|| ApiError::not_found(format!("Transaction {id} not found")))
}

fn display_name<'a>(description: Option<&'a str>, category_name: &'a str) -> &'a str {
    match description {
        Some(description) if !is_java_blank(description) => description,
        _ => category_name,
    }
}

fn summary(transaction: &TransactionDto) -> String {
    format!(
        "'{}' — {} {} ({} · {})",
        display_name(
            transaction.description.as_deref(),
            &transaction.category_name
        ),
        transaction.kind.lower(),
        transaction.amount.money(),
        transaction.category_name,
        transaction.account_name
    )
}
