use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;

use super::dto::{CurrencyDto, CurrencyRequest};
use super::service;
use crate::AppState;
use crate::error::ApiResult;
use crate::features::auth::AuthUser;
use crate::http::json::Valid;
use crate::http::params::PathId;

pub async fn list(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
) -> ApiResult<Json<Vec<CurrencyDto>>> {
    service::list(&state.db, user_id).await.map(Json)
}

pub async fn create(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Valid(code): Valid<CurrencyRequest>,
) -> ApiResult<(StatusCode, Json<CurrencyDto>)> {
    let created = service::create(&state.db, user_id, code).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

pub async fn remove(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    PathId(id): PathId,
) -> ApiResult<StatusCode> {
    service::remove(&state.db, user_id, id).await?;
    Ok(StatusCode::NO_CONTENT)
}
