use chrono::{DateTime, Utc};
use sea_orm::{
    ActiveModelTrait, ActiveValue::Set, ActiveValue::Unchanged, ColumnTrait, ConnectionTrait,
    DbErr, EntityTrait, JoinType, QueryFilter, QueryOrder, QuerySelect, RelationTrait, Select,
};

use super::dto::TransactionDto;
use crate::domain::decimal::Decimal;
use crate::domain::model::CategoryType;
use crate::entities::{account, category, transaction};

pub struct TransactionValues<'a> {
    pub account_id: i64,
    pub category_id: i64,
    pub kind: CategoryType,
    pub amount: &'a Decimal,
    pub description: Option<&'a str>,
    pub updated_at: DateTime<Utc>,
}

pub async fn list<C: ConnectionTrait>(db: &C, user_id: i64) -> Result<Vec<TransactionDto>, DbErr> {
    with_names()
        .filter(transaction::Column::UserId.eq(user_id))
        .order_by_desc(transaction::Column::Id)
        .into_model()
        .all(db)
        .await
}

pub async fn find<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    id: i64,
) -> Result<Option<TransactionDto>, DbErr> {
    with_names()
        .filter(transaction::Column::Id.eq(id))
        .filter(transaction::Column::UserId.eq(user_id))
        .into_model()
        .one(db)
        .await
}

pub async fn insert<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    values: TransactionValues<'_>,
) -> Result<i64, DbErr> {
    let entry = transaction::ActiveModel {
        user_id: Set(user_id),
        account_id: Set(values.account_id),
        category_id: Set(values.category_id),
        amount: Set(values.amount.clone()),
        kind: Set(values.kind),
        description: Set(values.description.map(str::to_owned)),
        updated_at: Set(values.updated_at),
        ..Default::default()
    };
    let inserted = transaction::Entity::insert(entry).exec(db).await?;
    Ok(inserted.last_insert_id)
}

pub async fn update<C: ConnectionTrait>(
    db: &C,
    id: i64,
    values: TransactionValues<'_>,
) -> Result<(), DbErr> {
    transaction::ActiveModel {
        id: Unchanged(id),
        account_id: Set(values.account_id),
        category_id: Set(values.category_id),
        amount: Set(values.amount.clone()),
        kind: Set(values.kind),
        description: Set(values.description.map(str::to_owned)),
        updated_at: Set(values.updated_at),
        ..Default::default()
    }
    .update(db)
    .await?;
    Ok(())
}

pub async fn delete<C: ConnectionTrait>(db: &C, id: i64) -> Result<(), DbErr> {
    transaction::Entity::delete_by_id(id).exec(db).await?;
    Ok(())
}

fn with_names() -> Select<transaction::Entity> {
    transaction::Entity::find()
        .select_only()
        .columns([
            transaction::Column::Id,
            transaction::Column::AccountId,
            transaction::Column::CategoryId,
            transaction::Column::Amount,
            transaction::Column::Description,
            transaction::Column::UpdatedAt,
        ])
        .column_as(transaction::Column::Kind, "kind")
        .column_as(account::Column::Name, "account_name")
        .column_as(category::Column::Name, "category_name")
        .join(JoinType::InnerJoin, transaction::Relation::Account.def())
        .join(JoinType::InnerJoin, transaction::Relation::Category.def())
}
