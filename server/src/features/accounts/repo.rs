use chrono::{DateTime, Utc};
use sea_orm::{
    ActiveModelTrait, ActiveValue::Set, ActiveValue::Unchanged, ColumnTrait, ConnectionTrait,
    DbErr, EntityTrait, QueryFilter, QueryOrder, QuerySelect, SelectExt,
};

use crate::domain::decimal::Decimal;
use crate::domain::model::AccountType;
use crate::entities::{account, account_label, label, savings_snapshot, transaction};

pub struct AccountValues<'a> {
    pub name: &'a str,
    pub kind: AccountType,
    pub balance: &'a Decimal,
    pub currency: &'a str,
    pub updated_at: DateTime<Utc>,
}

pub async fn list<C: ConnectionTrait>(db: &C, user_id: i64) -> Result<Vec<account::Model>, DbErr> {
    account::Entity::find()
        .filter(account::Column::UserId.eq(user_id))
        .order_by_asc(account::Column::Name)
        .all(db)
        .await
}

pub async fn find<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    id: i64,
) -> Result<Option<account::Model>, DbErr> {
    account::Entity::find_by_id(id)
        .filter(account::Column::UserId.eq(user_id))
        .one(db)
        .await
}

pub async fn labels_of<C: ConnectionTrait>(
    db: &C,
    account_ids: &[i64],
) -> Result<Vec<(i64, label::Model)>, DbErr> {
    let assigned = account_label::Entity::find()
        .filter(account_label::Column::AccountId.is_in(account_ids.iter().copied()))
        .find_also_related(label::Entity)
        .all(db)
        .await?;
    Ok(assigned
        .into_iter()
        .filter_map(|(link, label)| Some((link.account_id, label?)))
        .collect())
}

pub async fn has_transactions<C: ConnectionTrait>(db: &C, id: i64) -> Result<bool, DbErr> {
    transaction::Entity::find()
        .filter(transaction::Column::AccountId.eq(id))
        .exists(db)
        .await
}

pub async fn total_balance<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
) -> Result<Option<Decimal>, DbErr> {
    let total: Option<Option<Decimal>> = account::Entity::find()
        .select_only()
        .column_as(account::Column::Balance.sum(), "total")
        .filter(account::Column::UserId.eq(user_id))
        .into_tuple()
        .one(db)
        .await?;
    Ok(total.flatten())
}

pub async fn insert<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    values: AccountValues<'_>,
) -> Result<i64, DbErr> {
    let account = account::ActiveModel {
        user_id: Set(user_id),
        name: Set(values.name.to_owned()),
        kind: Set(values.kind),
        balance: Set(values.balance.clone()),
        currency: Set(values.currency.to_owned()),
        updated_at: Set(values.updated_at),
        ..Default::default()
    };
    let inserted = account::Entity::insert(account).exec(db).await?;
    Ok(inserted.last_insert_id)
}

pub async fn update<C: ConnectionTrait>(
    db: &C,
    id: i64,
    values: AccountValues<'_>,
) -> Result<(), DbErr> {
    account::ActiveModel {
        id: Unchanged(id),
        name: Set(values.name.to_owned()),
        kind: Set(values.kind),
        balance: Set(values.balance.clone()),
        currency: Set(values.currency.to_owned()),
        updated_at: Set(values.updated_at),
        ..Default::default()
    }
    .update(db)
    .await?;
    Ok(())
}

pub async fn delete<C: ConnectionTrait>(db: &C, id: i64) -> Result<(), DbErr> {
    account::Entity::delete_by_id(id).exec(db).await?;
    Ok(())
}

pub async fn assign_labels<C: ConnectionTrait>(
    db: &C,
    id: i64,
    label_ids: &[i64],
) -> Result<(), DbErr> {
    if label_ids.is_empty() {
        return Ok(());
    }
    let links = label_ids.iter().map(|label_id| account_label::ActiveModel {
        account_id: Set(id),
        label_id: Set(*label_id),
    });
    account_label::Entity::insert_many(links)
        .exec_without_returning(db)
        .await?;
    Ok(())
}

pub async fn unassign_labels<C: ConnectionTrait>(db: &C, id: i64) -> Result<(), DbErr> {
    account_label::Entity::delete_many()
        .filter(account_label::Column::AccountId.eq(id))
        .exec(db)
        .await?;
    Ok(())
}

pub async fn latest_snapshots<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    limit: u64,
) -> Result<Vec<savings_snapshot::Model>, DbErr> {
    savings_snapshot::Entity::find()
        .filter(savings_snapshot::Column::UserId.eq(user_id))
        .order_by_desc(savings_snapshot::Column::At)
        .limit(limit)
        .all(db)
        .await
}

pub async fn insert_snapshot<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    at: DateTime<Utc>,
    total: &Decimal,
) -> Result<(), DbErr> {
    let snapshot = savings_snapshot::ActiveModel {
        user_id: Set(user_id),
        at: Set(at),
        total: Set(total.clone()),
        ..Default::default()
    };
    savings_snapshot::Entity::insert(snapshot)
        .exec_without_returning(db)
        .await?;
    Ok(())
}

pub async fn update_snapshot<C: ConnectionTrait>(
    db: &C,
    id: i64,
    at: DateTime<Utc>,
    total: &Decimal,
) -> Result<(), DbErr> {
    savings_snapshot::ActiveModel {
        id: Unchanged(id),
        at: Set(at),
        total: Set(total.clone()),
        ..Default::default()
    }
    .update(db)
    .await?;
    Ok(())
}
