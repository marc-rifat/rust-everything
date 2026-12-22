pub mod dto;
mod handlers;
pub mod repo;
pub mod service;

use axum::Router;
use axum::routing::{get, post};

use crate::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/dashboard", get(handlers::summary))
        .route(
            "/api/dashboard/savings-history",
            get(handlers::savings_history),
        )
        .route(
            "/api/dashboard/savings-history/reset",
            post(handlers::reset_savings_history),
        )
}
