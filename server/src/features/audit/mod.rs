mod changes;
pub mod dto;
mod handlers;
pub mod repo;
pub mod service;

use axum::Router;
use axum::routing::get;

pub use changes::Changes;
pub use service::record;

use crate::AppState;

pub fn router() -> Router<AppState> {
    Router::new().route("/api/activity", get(handlers::list))
}
