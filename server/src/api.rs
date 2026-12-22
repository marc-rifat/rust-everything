use axum::Router;
use axum::extract::State;
use axum::http::{HeaderMap, Method, Uri};

use crate::AppState;
use crate::error::ApiError;
use crate::features::auth::session::{authenticate, requires_token};
use crate::features::{
    accounts, audit, auth, categories, currencies, dashboard, flags, labels, targets, transactions,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .merge(auth::router())
        .merge(accounts::router())
        .merge(categories::router())
        .merge(labels::router())
        .merge(currencies::router())
        .merge(transactions::router())
        .merge(targets::router())
        .merge(audit::router())
        .merge(dashboard::router())
        .merge(flags::router())
        .fallback(no_handler)
        .method_not_allowed_fallback(method_not_allowed)
}

async fn no_handler(
    State(state): State<AppState>,
    method: Method,
    uri: Uri,
    headers: HeaderMap,
) -> ApiError {
    if method != Method::OPTIONS
        && requires_token(uri.path())
        && let Err(error) = authenticate(&state.db, &headers).await
    {
        return error;
    }
    ApiError::NoHandler
}

async fn method_not_allowed(method: Method) -> Result<(), ApiError> {
    if method == Method::OPTIONS {
        Ok(())
    } else {
        Err(ApiError::MethodNotAllowed)
    }
}
