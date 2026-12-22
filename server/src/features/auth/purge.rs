use std::time::Duration;

use chrono::{TimeDelta, Utc};
use sea_orm::{DatabaseConnection, DbErr, TransactionTrait};

use super::repo;

pub const GRACE_PERIOD: TimeDelta = TimeDelta::days(30);
const SWEEP_INTERVAL: Duration = Duration::from_secs(3600);

pub async fn purge_user(db: &DatabaseConnection, user_id: i64) -> Result<(), DbErr> {
    let tx = db.begin().await?;
    repo::delete_user_and_data(&tx, user_id).await?;
    tx.commit().await
}

pub async fn purge_expired(db: &DatabaseConnection) -> Result<usize, DbErr> {
    let tx = db.begin().await?;
    let expired = repo::expired_user_ids(&tx, Utc::now() - GRACE_PERIOD).await?;
    for user_id in &expired {
        repo::delete_user_and_data(&tx, *user_id).await?;
    }
    tx.commit().await?;
    Ok(expired.len())
}

pub fn spawn_hourly(db: DatabaseConnection) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(SWEEP_INTERVAL);
        loop {
            interval.tick().await;
            match purge_expired(&db).await {
                Ok(0) => {}
                Ok(purged) => tracing::info!(purged, "purged accounts past their grace period"),
                Err(error) => tracing::error!(%error, "purging expired accounts failed"),
            }
        }
    });
}
