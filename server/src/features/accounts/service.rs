use std::collections::{HashMap, HashSet};

use chrono::Utc;
use sea_orm::{ConnectionTrait, DatabaseConnection, DbErr, TransactionTrait};

use super::dto::{AccountDto, AccountInput};
use super::repo::{self, AccountValues};
use crate::domain::decimal::Decimal;
use crate::domain::model::{AccountType, AuditAction};
use crate::entities::account;
use crate::error::{ApiError, ApiResult};
use crate::features::audit::{self, Changes};
use crate::features::labels;
use crate::features::labels::dto::LabelDto;

const ENTITY: &str = "ACCOUNT";

pub async fn list(db: &DatabaseConnection, user_id: i64) -> ApiResult<Vec<AccountDto>> {
    let accounts = repo::list(db, user_id).await?;
    let account_ids: Vec<i64> = accounts.iter().map(|account| account.id).collect();

    let mut labels_by_account: HashMap<i64, Vec<LabelDto>> = HashMap::new();
    for (account_id, label) in repo::labels_of(db, &account_ids).await? {
        labels_by_account
            .entry(account_id)
            .or_default()
            .push(label.into());
    }

    Ok(accounts
        .into_iter()
        .map(|account| {
            let labels = labels_by_account.remove(&account.id).unwrap_or_default();
            AccountDto {
                id: account.id,
                name: account.name,
                kind: account.kind,
                balance: account.balance,
                currency: account.currency,
                labels: labels::service::sorted_for_display(labels),
                updated_at: account.updated_at,
            }
        })
        .collect())
}

pub async fn create(
    db: &DatabaseConnection,
    user_id: i64,
    input: AccountInput,
) -> ApiResult<AccountDto> {
    let tx = db.begin().await?;
    let labels = resolve_labels(&tx, user_id, &input.label_ids).await?;
    let updated_at = Utc::now();
    let id = repo::insert(
        &tx,
        user_id,
        AccountValues {
            name: &input.name,
            kind: input.kind,
            balance: &input.balance,
            currency: &input.currency,
            updated_at,
        },
    )
    .await?;
    repo::assign_labels(&tx, id, &ids_of(&labels)).await?;
    audit::record(
        &tx,
        user_id,
        AuditAction::Created,
        ENTITY,
        id,
        &summary(&input.name, input.kind, &input.currency, &input.balance),
    )
    .await?;
    snapshot_savings(&tx, user_id).await?;
    tx.commit().await?;

    Ok(AccountDto {
        id,
        name: input.name,
        kind: input.kind,
        balance: input.balance,
        currency: input.currency,
        labels: labels::service::sorted_for_display(labels),
        updated_at,
    })
}

pub async fn update(
    db: &DatabaseConnection,
    user_id: i64,
    id: i64,
    input: AccountInput,
) -> ApiResult<AccountDto> {
    let tx = db.begin().await?;
    let account = find_owned(&tx, user_id, id).await?;
    let old_labels: Vec<LabelDto> = repo::labels_of(&tx, &[id])
        .await?
        .into_iter()
        .map(|(_, label)| label.into())
        .collect();
    let labels = resolve_labels(&tx, user_id, &input.label_ids).await?;

    let detail = Changes::new()
        .rename(&account.name, &input.name)
        .field("type", &account.kind.lower(), &input.kind.lower())
        .amount("balance", Some(&account.balance), Some(&input.balance))
        .field("currency", &account.currency, &input.currency)
        .field(
            "labels",
            &labels::service::names_for_audit(&old_labels),
            &labels::service::names_for_audit(&labels),
        );

    let changed = account.name != input.name
        || account.kind != input.kind
        || account.balance != input.balance
        || account.currency != input.currency;
    let updated_at = if changed {
        Utc::now()
    } else {
        account.updated_at
    };
    if changed {
        repo::update(
            &tx,
            id,
            AccountValues {
                name: &input.name,
                kind: input.kind,
                balance: &input.balance,
                currency: &input.currency,
                updated_at,
            },
        )
        .await?;
    }
    repo::unassign_labels(&tx, id).await?;
    repo::assign_labels(&tx, id, &ids_of(&labels)).await?;
    audit::record(
        &tx,
        user_id,
        AuditAction::Updated,
        ENTITY,
        id,
        &detail.about(&input.name),
    )
    .await?;
    snapshot_savings(&tx, user_id).await?;
    tx.commit().await?;

    Ok(AccountDto {
        id,
        name: input.name,
        kind: input.kind,
        balance: input.balance,
        currency: input.currency,
        labels: labels::service::sorted_for_display(labels),
        updated_at,
    })
}

pub async fn remove(db: &DatabaseConnection, user_id: i64, id: i64) -> ApiResult<()> {
    let tx = db.begin().await?;
    let account = find_owned(&tx, user_id, id).await?;
    if repo::has_transactions(&tx, id).await? {
        return Err(ApiError::conflict(
            "Account has transactions; delete them first",
        ));
    }
    audit::record(
        &tx,
        user_id,
        AuditAction::Deleted,
        ENTITY,
        id,
        &summary(
            &account.name,
            account.kind,
            &account.currency,
            &account.balance,
        ),
    )
    .await?;
    repo::unassign_labels(&tx, id).await?;
    repo::delete(&tx, id).await?;
    snapshot_savings(&tx, user_id).await?;
    tx.commit().await?;
    Ok(())
}

pub async fn find_owned<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    id: i64,
) -> ApiResult<account::Model> {
    repo::find(db, user_id, id)
        .await?
        .ok_or_else(|| ApiError::not_found(format!("Account {id} not found")))
}

pub async fn total_balance<C: ConnectionTrait>(db: &C, user_id: i64) -> Result<Decimal, DbErr> {
    let total = repo::total_balance(db, user_id).await?;
    Ok(total.unwrap_or_else(Decimal::zero))
}

async fn resolve_labels<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    label_ids: &[Option<i64>],
) -> ApiResult<Vec<LabelDto>> {
    let distinct: HashSet<Option<i64>> = label_ids.iter().copied().collect();
    if distinct.is_empty() {
        return Ok(Vec::new());
    }
    let known_ids: Vec<i64> = distinct.iter().flatten().copied().collect();
    let labels = labels::repo::find_many(db, user_id, &known_ids).await?;
    if labels.len() != distinct.len() {
        return Err(ApiError::not_found("One or more labels not found"));
    }
    Ok(labels.into_iter().map(LabelDto::from).collect())
}

async fn snapshot_savings<C: ConnectionTrait>(db: &C, user_id: i64) -> Result<(), DbErr> {
    let total = total_balance(db, user_id).await?;
    let latest = repo::latest_snapshots(db, user_id, 2).await?;
    let now = Utc::now();

    if let [today, _earlier] = latest.as_slice()
        && today.at.date_naive() == now.date_naive()
    {
        return repo::update_snapshot(db, today.id, now, &total).await;
    }
    repo::insert_snapshot(db, user_id, now, &total).await
}

fn ids_of(labels: &[LabelDto]) -> Vec<i64> {
    labels.iter().map(|label| label.id).collect()
}

fn summary(name: &str, kind: AccountType, currency: &str, balance: &Decimal) -> String {
    format!(
        "'{name}' — {} · {currency} · balance {}",
        kind.lower(),
        balance.money()
    )
}
