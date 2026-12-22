use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;

use super::dto::{DashboardSummary, SavingsPointDto};
use super::service;
use crate::AppState;
use crate::error::ApiResult;
use crate::features::auth::AuthUser;

pub async fn summary(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
) -> ApiResult<Json<DashboardSummary>> {
    service::summary(&state.db, user_id).await.map(Json)
}

pub async fn savings_history(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
) -> ApiResult<Json<Vec<SavingsPointDto>>> {
    service::savings_history(&state.db, user_id).await.map(Json)
}

pub async fn reset_savings_history(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
) -> ApiResult<StatusCode> {
    service::reset_savings_history(&state.db, user_id).await?;
    Ok(StatusCode::NO_CONTENT)
}
