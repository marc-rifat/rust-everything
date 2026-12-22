pub mod api;
pub mod config;
pub mod domain;
pub mod entities;
pub mod error;
pub mod features;
pub mod http;

use std::sync::Arc;

use axum::Router;
use axum::http::HeaderValue;
use axum::middleware;
use sea_orm::DatabaseConnection;
use sqlx::PgPool;
use tower_http::trace::TraceLayer;

#[derive(Clone)]
pub struct AppState {
    pub db: DatabaseConnection,
}

impl AppState {
    pub fn new(pool: PgPool) -> Self {
        Self { db: pool.into() }
    }
}

pub fn app(state: AppState, cors_allowed_origins: Vec<HeaderValue>) -> Router {
    let allowed_origins: Arc<[HeaderValue]> = cors_allowed_origins.into();
    api::router()
        .layer(middleware::from_fn_with_state(
            allowed_origins,
            http::cors::apply,
        ))
        .layer(middleware::from_fn(error::render))
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}
