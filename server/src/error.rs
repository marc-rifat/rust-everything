use axum::Json;
use axum::extract::Request;
use axum::http::header::CONTENT_TYPE;
use axum::http::{HeaderValue, StatusCode};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use chrono::{SecondsFormat, Utc};
use sea_orm::{DbErr, RuntimeErr};
use serde::Serialize;

use crate::http::validation::FieldErrors;

pub type ApiResult<T> = Result<T, ApiError>;

#[derive(Debug, thiserror::Error)]
pub enum ApiError {
    #[error("{0}")]
    BadRequest(String),
    #[error("{0}")]
    Unauthorized(String),
    #[error("{0}")]
    Forbidden(String),
    #[error("{0}")]
    NotFound(String),
    #[error("{0}")]
    Conflict(String),
    #[error("Malformed request: {0}")]
    Malformed(String),
    #[error("Validation failed")]
    Validation(FieldErrors),
    #[error("no handler for this path")]
    NoHandler,
    #[error("method not allowed")]
    MethodNotAllowed,
    #[error("unsupported media type")]
    UnsupportedMediaType,
    #[error(transparent)]
    Database(#[from] DbErr),
    #[error("{0}")]
    Internal(String),
}

impl ApiError {
    pub fn bad_request(detail: impl Into<String>) -> Self {
        Self::BadRequest(detail.into())
    }

    pub fn unauthorized(detail: impl Into<String>) -> Self {
        Self::Unauthorized(detail.into())
    }

    pub fn forbidden(detail: impl Into<String>) -> Self {
        Self::Forbidden(detail.into())
    }

    pub fn not_found(detail: impl Into<String>) -> Self {
        Self::NotFound(detail.into())
    }

    pub fn conflict(detail: impl Into<String>) -> Self {
        Self::Conflict(detail.into())
    }

    pub fn malformed(detail: impl Into<String>) -> Self {
        Self::Malformed(detail.into())
    }

    fn violates_integrity(&self) -> bool {
        let Self::Database(
            DbErr::Exec(RuntimeErr::SqlxError(error)) | DbErr::Query(RuntimeErr::SqlxError(error)),
        ) = self
        else {
            return false;
        };
        error
            .as_database_error()
            .and_then(|error| error.code())
            .is_some_and(|code| code.starts_with("22") || code.starts_with("23"))
    }

    fn status(&self) -> StatusCode {
        match self {
            Self::BadRequest(_) | Self::Malformed(_) | Self::Validation(_) => {
                StatusCode::BAD_REQUEST
            }
            Self::Unauthorized(_) => StatusCode::UNAUTHORIZED,
            Self::Forbidden(_) => StatusCode::FORBIDDEN,
            Self::NotFound(_) | Self::NoHandler => StatusCode::NOT_FOUND,
            Self::Conflict(_) => StatusCode::CONFLICT,
            Self::MethodNotAllowed => StatusCode::METHOD_NOT_ALLOWED,
            Self::UnsupportedMediaType => StatusCode::UNSUPPORTED_MEDIA_TYPE,
            Self::Database(_) if self.violates_integrity() => StatusCode::CONFLICT,
            Self::Database(_) | Self::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    fn body(self) -> ErrorBody {
        match self {
            Self::NoHandler | Self::MethodNotAllowed | Self::UnsupportedMediaType => {
                ErrorBody::Status
            }
            Self::Database(_) if self.violates_integrity() => ErrorBody::Problem {
                detail: "The request conflicts with existing data".to_owned(),
                errors: None,
            },
            Self::Database(_) | Self::Internal(_) => ErrorBody::Status,
            Self::Validation(errors) => ErrorBody::Problem {
                detail: "Validation failed".to_owned(),
                errors: Some(errors),
            },
            other => ErrorBody::Problem {
                detail: other.to_string(),
                errors: None,
            },
        }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let status = self.status();
        if status.is_server_error() {
            tracing::error!(error = %self, "request failed");
        }
        let mut response = status.into_response();
        response.extensions_mut().insert(self.body());
        response
    }
}

#[derive(Clone)]
enum ErrorBody {
    Problem {
        detail: String,
        errors: Option<FieldErrors>,
    },
    Status,
}

#[derive(Serialize)]
struct Problem<'a> {
    detail: &'a str,
    instance: &'a str,
    status: u16,
    title: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    errors: Option<&'a FieldErrors>,
}

#[derive(Serialize)]
struct StatusError<'a> {
    timestamp: String,
    status: u16,
    error: &'a str,
    path: &'a str,
}

pub async fn render(request: Request, next: Next) -> Response {
    let path = request.uri().path().to_owned();
    let mut response = next.run(request).await;
    let Some(body) = response.extensions_mut().remove::<ErrorBody>() else {
        return response;
    };
    let status = response.status();
    let reason = status.canonical_reason().unwrap_or_default();
    match body {
        ErrorBody::Problem { detail, errors } => {
            let problem = Problem {
                detail: &detail,
                instance: &path,
                status: status.as_u16(),
                title: reason,
                errors: errors.as_ref(),
            };
            let mut rendered = (status, Json(problem)).into_response();
            rendered.headers_mut().insert(
                CONTENT_TYPE,
                HeaderValue::from_static("application/problem+json"),
            );
            rendered
        }
        ErrorBody::Status => {
            let error = StatusError {
                timestamp: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
                status: status.as_u16(),
                error: reason,
                path: &path,
            };
            (status, Json(error)).into_response()
        }
    }
}
