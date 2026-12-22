use axum::Json;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};

use super::dto::{
    AuthResponse, ChangePasswordRequest, DeleteAccountRequest, LoginRequest, SignupRequest, UserDto,
};
use super::service;
use super::session::{AuthUser, bearer_token};
use crate::AppState;
use crate::error::ApiResult;
use crate::http::json::Valid;

pub async fn signup(
    State(state): State<AppState>,
    Valid(input): Valid<SignupRequest>,
) -> ApiResult<(StatusCode, Json<AuthResponse>)> {
    let created = service::signup(&state.db, input).await?;
    Ok((StatusCode::CREATED, Json(created)))
}

pub async fn login(
    State(state): State<AppState>,
    Valid(input): Valid<LoginRequest>,
) -> ApiResult<Json<AuthResponse>> {
    service::login(&state.db, input).await.map(Json)
}

pub async fn logout(State(state): State<AppState>, headers: HeaderMap) -> ApiResult<StatusCode> {
    service::logout(&state.db, bearer_token(&headers)).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn me(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
) -> ApiResult<Json<UserDto>> {
    service::me(&state.db, user_id).await.map(Json)
}

pub async fn change_password(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Valid(input): Valid<ChangePasswordRequest>,
) -> ApiResult<StatusCode> {
    service::change_password(&state.db, user_id, input).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn delete_account(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Valid(password): Valid<DeleteAccountRequest>,
) -> ApiResult<StatusCode> {
    service::delete_account(&state.db, user_id, password).await?;
    Ok(StatusCode::NO_CONTENT)
}
