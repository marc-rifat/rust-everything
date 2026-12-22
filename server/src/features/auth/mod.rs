pub mod dto;
mod handlers;
pub mod password;
pub mod purge;
pub mod repo;
pub mod service;
pub mod session;

use axum::Router;
use axum::routing::{get, post};

pub use session::AuthUser;

use crate::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/auth/signup", post(handlers::signup))
        .route("/api/auth/login", post(handlers::login))
        .route("/api/auth/logout", post(handlers::logout))
        .route("/api/auth/me", get(handlers::me))
        .route("/api/auth/change-password", post(handlers::change_password))
        .route("/api/auth/delete-account", post(handlers::delete_account))
}
