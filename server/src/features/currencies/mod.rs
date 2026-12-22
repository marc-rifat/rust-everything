pub mod dto;
mod handlers;
pub mod repo;
pub mod service;

use axum::Router;
use axum::routing::{delete, get};

use crate::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/api/currencies",
            get(handlers::list).post(handlers::create),
        )
        .route("/api/currencies/{id}", delete(handlers::remove))
}
