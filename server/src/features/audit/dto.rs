use chrono::{DateTime, Utc};
use serde::Serialize;

use crate::domain::model::AuditAction;
use crate::entities::audit_log;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditLogDto {
    pub id: i64,
    pub at: DateTime<Utc>,
    pub action: AuditAction,
    pub entity_type: String,
    pub entity_id: i64,
    pub details: String,
}

impl From<audit_log::Model> for AuditLogDto {
    fn from(entry: audit_log::Model) -> Self {
        Self {
            id: entry.id,
            at: entry.at,
            action: entry.action,
            entity_type: entry.entity_type,
            entity_id: entry.entity_id,
            details: entry.details,
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityPageDto {
    pub items: Vec<AuditLogDto>,
    pub page: i32,
    pub total_pages: i64,
    pub total_items: i64,
}
