use sea_orm::{DatabaseConnection, DbErr};

use super::dto::{AppConfigResponse, FeatureFlagDto};
use super::repo;
use crate::error::{ApiError, ApiResult};

pub const ACCOUNT_DELETION: &str = "account-deletion";
pub const SAVINGS_HISTORY_RESET: &str = "savings-history-reset";
pub const ACCOUNT_SIGNUP: &str = "account-signup";
pub const ACTIVITY_LOG: &str = "activity-log";
pub const PASSWORD_CHANGE: &str = "password-change";

const DEFAULTS: [&str; 5] = [
    ACCOUNT_DELETION,
    SAVINGS_HISTORY_RESET,
    ACCOUNT_SIGNUP,
    ACTIVITY_LOG,
    PASSWORD_CHANGE,
];

pub async fn seed_defaults(db: &DatabaseConnection) -> Result<(), DbErr> {
    let existing = repo::list(db).await?;
    for name in DEFAULTS {
        if !existing.iter().any(|flag| flag.name == name) {
            repo::insert(db, name, true).await?;
        }
    }
    Ok(())
}

pub async fn is_enabled(db: &DatabaseConnection, name: &str) -> Result<bool, DbErr> {
    let flag = repo::find(db, name).await?;
    Ok(flag.is_none_or(|flag| flag.enabled))
}

pub async fn require(db: &DatabaseConnection, name: &str, message: &str) -> ApiResult<()> {
    if is_enabled(db, name).await? {
        Ok(())
    } else {
        Err(ApiError::forbidden(message))
    }
}

pub async fn config(db: &DatabaseConnection) -> ApiResult<AppConfigResponse> {
    let disabled = repo::disabled_names(db).await?;
    let is_enabled = |name: &str| !disabled.iter().any(|flag| flag == name);
    Ok(AppConfigResponse {
        account_deletion: is_enabled(ACCOUNT_DELETION),
        savings_history_reset: is_enabled(SAVINGS_HISTORY_RESET),
        account_signup: is_enabled(ACCOUNT_SIGNUP),
        activity_log: is_enabled(ACTIVITY_LOG),
        password_change: is_enabled(PASSWORD_CHANGE),
    })
}

pub async fn list(db: &DatabaseConnection) -> ApiResult<Vec<FeatureFlagDto>> {
    let flags = repo::list(db).await?;
    Ok(flags.into_iter().map(FeatureFlagDto::from).collect())
}

pub async fn update(
    db: &DatabaseConnection,
    name: &str,
    enabled: bool,
) -> ApiResult<FeatureFlagDto> {
    repo::set_enabled(db, name, enabled)
        .await?
        .map(FeatureFlagDto::from)
        .ok_or_else(|| ApiError::not_found(format!("Unknown feature flag: {name}")))
}
