use axum::extract::FromRequestParts;
use axum::http::HeaderMap;
use axum::http::header::AUTHORIZATION;
use axum::http::request::Parts;
use sea_orm::DatabaseConnection;

use super::repo;
use crate::AppState;
use crate::error::{ApiError, ApiResult};

const PUBLIC_PATHS: [&str; 4] = [
    "/api/auth/signup",
    "/api/auth/login",
    "/api/auth/logout",
    "/api/config",
];

pub struct AuthUser(pub i64);

impl FromRequestParts<AppState> for AuthUser {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        authenticate(&state.db, &parts.headers).await.map(AuthUser)
    }
}

pub async fn authenticate(db: &DatabaseConnection, headers: &HeaderMap) -> ApiResult<i64> {
    let user_id = match bearer_token(headers) {
        Some(token) => repo::user_id_for_token(db, token).await?,
        None => None,
    };
    user_id.ok_or_else(|| ApiError::unauthorized("Missing or invalid authentication token"))
}

pub fn bearer_token(headers: &HeaderMap) -> Option<&str> {
    headers
        .get(AUTHORIZATION)?
        .to_str()
        .ok()?
        .strip_prefix("Bearer ")
}

pub fn requires_token(path: &str) -> bool {
    (path == "/api" || path.starts_with("/api/"))
        && !PUBLIC_PATHS.contains(&path)
        && !path.starts_with("/api/config/")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bearer_prefix_is_exact() {
        let mut headers = HeaderMap::new();
        assert_eq!(bearer_token(&headers), None);
        headers.insert(AUTHORIZATION, "Bearer abc".parse().unwrap());
        assert_eq!(bearer_token(&headers), Some("abc"));
        headers.insert(AUTHORIZATION, "bearer abc".parse().unwrap());
        assert_eq!(bearer_token(&headers), None);
        headers.insert(AUTHORIZATION, "abc".parse().unwrap());
        assert_eq!(bearer_token(&headers), None);
    }

    #[test]
    fn only_signup_login_logout_and_config_are_public() {
        for path in [
            "/api",
            "/api/",
            "/api/accounts",
            "/api/auth/me",
            "/api/nope",
            "/api/configx",
        ] {
            assert!(requires_token(path), "{path}");
        }
        for path in [
            "/api/auth/signup",
            "/api/auth/login",
            "/api/auth/logout",
            "/api/config",
            "/api/config/flags",
            "/",
            "/nope",
        ] {
            assert!(!requires_token(path), "{path}");
        }
    }
}
