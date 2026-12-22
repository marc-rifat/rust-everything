use axum::Json;
use axum::extract::{Path, State};

use super::dto::{AppConfigResponse, FeatureFlagDto, FeatureFlagUpdateRequest};
use super::service;
use crate::AppState;
use crate::error::ApiResult;
use crate::http::json::Valid;

pub async fn config(State(state): State<AppState>) -> ApiResult<Json<AppConfigResponse>> {
    service::config(&state.db).await.map(Json)
}

pub async fn list(State(state): State<AppState>) -> ApiResult<Json<Vec<FeatureFlagDto>>> {
    service::list(&state.db).await.map(Json)
}

pub async fn update(
    State(state): State<AppState>,
    Path(name): Path<String>,
    Valid(enabled): Valid<FeatureFlagUpdateRequest>,
) -> ApiResult<Json<FeatureFlagDto>> {
    service::update(&state.db, &name, enabled).await.map(Json)
}
