pub mod dto;
mod handlers;
pub mod repo;
pub mod service;

use axum::Router;
use axum::routing::{get, put};

pub use service::{
    ACCOUNT_DELETION, ACCOUNT_SIGNUP, ACTIVITY_LOG, PASSWORD_CHANGE, SAVINGS_HISTORY_RESET,
    is_enabled, require, seed_defaults,
};

use crate::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/config", get(handlers::config))
        .route("/api/config/flags", get(handlers::list))
        .route("/api/config/flags/{name}", put(handlers::update))
}
