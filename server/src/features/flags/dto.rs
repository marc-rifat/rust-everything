use serde::{Deserialize, Serialize};

use crate::entities::feature_flag;
use crate::http::json::lenient;
use crate::http::validation::{FieldErrors, Validate};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfigResponse {
    pub account_deletion: bool,
    pub savings_history_reset: bool,
    pub account_signup: bool,
    pub activity_log: bool,
    pub password_change: bool,
}

#[derive(Serialize)]
pub struct FeatureFlagDto {
    pub name: String,
    pub enabled: bool,
}

impl From<feature_flag::Model> for FeatureFlagDto {
    fn from(flag: feature_flag::Model) -> Self {
        Self {
            name: flag.name,
            enabled: flag.enabled,
        }
    }
}

#[derive(Deserialize)]
pub struct FeatureFlagUpdateRequest {
    #[serde(default, deserialize_with = "lenient::boolean")]
    enabled: Option<bool>,
}

impl Validate for FeatureFlagUpdateRequest {
    type Output = bool;

    fn validate(self) -> Result<bool, FieldErrors> {
        let mut errors = FieldErrors::default();
        errors.not_null("enabled", &self.enabled);
        self.enabled.ok_or(errors)
    }
}
