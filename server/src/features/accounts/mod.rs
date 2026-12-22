pub mod dto;
mod handlers;
pub mod repo;
pub mod service;

use axum::Router;
use axum::routing::{get, put};

use crate::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/accounts", get(handlers::list).post(handlers::create))
        .route(
            "/api/accounts/{id}",
            put(handlers::update).delete(handlers::remove),
        )
}
