use chrono::{DateTime, Utc};
use sea_orm::{
    ActiveValue::Set, ColumnTrait, ConnectionTrait, DbErr, EntityTrait, PaginatorTrait,
    QueryFilter, QueryOrder, QuerySelect,
};

use crate::domain::model::AuditAction;
use crate::entities::audit_log;

pub async fn insert<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    at: DateTime<Utc>,
    action: AuditAction,
    entity_type: &str,
    entity_id: i64,
    details: &str,
) -> Result<(), DbErr> {
    let entry = audit_log::ActiveModel {
        user_id: Set(user_id),
        at: Set(at),
        action: Set(action),
        entity_type: Set(entity_type.to_owned()),
        entity_id: Set(entity_id),
        details: Set(details.to_owned()),
        ..Default::default()
    };
    audit_log::Entity::insert(entry)
        .exec_without_returning(db)
        .await?;
    Ok(())
}

pub async fn page<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    limit: u64,
    offset: u64,
) -> Result<Vec<audit_log::Model>, DbErr> {
    audit_log::Entity::find()
        .filter(audit_log::Column::UserId.eq(user_id))
        .order_by_desc(audit_log::Column::Id)
        .limit(limit)
        .offset(offset)
        .all(db)
        .await
}

pub async fn count<C: ConnectionTrait>(db: &C, user_id: i64) -> Result<u64, DbErr> {
    audit_log::Entity::find()
        .filter(audit_log::Column::UserId.eq(user_id))
        .count(db)
        .await
}
