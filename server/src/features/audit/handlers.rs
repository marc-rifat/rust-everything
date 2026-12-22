use axum::Json;
use axum::extract::{Query, State};

use super::dto::ActivityPageDto;
use super::service;
use crate::AppState;
use crate::error::ApiResult;
use crate::features::auth::AuthUser;
use crate::http::params::parse_int;

const DEFAULT_PAGE: i32 = 0;
const DEFAULT_SIZE: i32 = 10;
const MAX_SIZE: i32 = 100;

pub async fn list(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Query(query): Query<Vec<(String, String)>>,
) -> ApiResult<Json<ActivityPageDto>> {
    let parameter = |name: &str, default: i32| {
        query
            .iter()
            .find(|(key, value)| key == name && !value.is_empty())
            .map_or(Ok(default), |(_, value)| parse_int(name, value))
    };
    let page = parameter("page", DEFAULT_PAGE)?.max(0);
    let size = parameter("size", DEFAULT_SIZE)?.clamp(1, MAX_SIZE);
    service::page(&state.db, user_id, page, size)
        .await
        .map(Json)
}
