use chrono::Utc;
use sea_orm::{ConnectionTrait, DatabaseConnection, DbErr};

use super::dto::{ActivityPageDto, AuditLogDto};
use super::repo;
use crate::domain::model::AuditAction;
use crate::domain::text::truncate_utf16;
use crate::error::ApiResult;
use crate::features::flags;

const MAX_DETAILS_LENGTH: usize = 500;

pub async fn record<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    action: AuditAction,
    entity_type: &str,
    entity_id: i64,
    details: &str,
) -> Result<(), DbErr> {
    repo::insert(
        db,
        user_id,
        Utc::now(),
        action,
        entity_type,
        entity_id,
        truncate_utf16(details, MAX_DETAILS_LENGTH),
    )
    .await
}

pub async fn page(
    db: &DatabaseConnection,
    user_id: i64,
    page: i32,
    size: i32,
) -> ApiResult<ActivityPageDto> {
    flags::require(
        db,
        flags::ACTIVITY_LOG,
        "The activity log is currently disabled.",
    )
    .await?;

    let size = i64::from(size);
    let offset = i64::from(page) * size;
    let entries = repo::page(db, user_id, size.unsigned_abs(), offset.unsigned_abs()).await?;

    let fetched = i64::try_from(entries.len()).unwrap_or(i64::MAX);
    let is_last_page = fetched < size && (offset == 0 || fetched > 0);
    let total_items = if is_last_page {
        offset + fetched
    } else {
        i64::try_from(repo::count(db, user_id).await?).unwrap_or(i64::MAX)
    };

    Ok(ActivityPageDto {
        items: entries.into_iter().map(AuditLogDto::from).collect(),
        page,
        total_pages: (total_items + size - 1) / size,
        total_items,
    })
}
