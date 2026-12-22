#![allow(dead_code)]

use std::sync::atomic::{AtomicU32, Ordering};

use axum::Router;
use axum::body::Body;
use axum::http::header::{AUTHORIZATION, CONTENT_TYPE};
use axum::http::{HeaderValue, Method, Request, StatusCode};
use http_body_util::BodyExt;
use ledgerline_server::features::flags;
use ledgerline_server::{AppState, app};
use serde_json::Value;
use sqlx::PgPool;
use tower::ServiceExt;

pub struct TestApp {
    pub pool: PgPool,
    router: Router,
    users: AtomicU32,
}

pub struct Reply {
    pub status: StatusCode,
    pub body: Value,
}

impl Reply {
    pub fn id(&self) -> i64 {
        self.body["id"].as_i64().expect("reply has a numeric id")
    }

    pub fn items(&self) -> &[Value] {
        self.body.as_array().expect("reply is a JSON array")
    }
}

impl TestApp {
    pub async fn new(pool: PgPool) -> Self {
        let state = AppState::new(pool.clone());
        flags::seed_defaults(&state.db).await.expect("seed flags");
        let allowed_origins = vec![HeaderValue::from_static("http://localhost:4200")];
        let router = app(state, allowed_origins);
        Self {
            pool,
            router,
            users: AtomicU32::new(0),
        }
    }

    pub async fn send(&self, request: Request<Body>) -> Reply {
        let response = self
            .router
            .clone()
            .oneshot(request)
            .await
            .expect("router is infallible");
        let status = response.status();
        let bytes = response
            .into_body()
            .collect()
            .await
            .expect("readable body")
            .to_bytes();
        let body = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
        Reply { status, body }
    }

    pub async fn request(
        &self,
        method: Method,
        path: &str,
        token: Option<&str>,
        body: Option<&str>,
    ) -> Reply {
        let mut request = Request::builder().method(method).uri(path);
        if let Some(token) = token {
            request = request.header(AUTHORIZATION, format!("Bearer {token}"));
        }
        let body = match body {
            Some(json) => {
                request = request.header(CONTENT_TYPE, "application/json");
                Body::from(json.to_owned())
            }
            None => Body::empty(),
        };
        self.send(request.body(body).expect("valid request")).await
    }

    pub async fn get(&self, path: &str, token: &str) -> Reply {
        self.request(Method::GET, path, Some(token), None).await
    }

    pub async fn post(&self, path: &str, token: &str, body: &str) -> Reply {
        self.request(Method::POST, path, Some(token), Some(body))
            .await
    }

    pub async fn put(&self, path: &str, token: &str, body: &str) -> Reply {
        self.request(Method::PUT, path, Some(token), Some(body))
            .await
    }

    pub async fn delete(&self, path: &str, token: &str) -> Reply {
        self.request(Method::DELETE, path, Some(token), None).await
    }

    pub async fn anonymous(&self, method: Method, path: &str, body: Option<&str>) -> Reply {
        self.request(method, path, None, body).await
    }

    pub async fn signup(&self) -> String {
        let number = self.users.fetch_add(1, Ordering::Relaxed);
        self.signup_as(&format!("user-{number}@test.dev")).await
    }

    pub async fn signup_as(&self, email: &str) -> String {
        let body =
            format!(r#"{{"email":"{email}","password":"password123","displayName":"Test User"}}"#);
        let reply = self
            .anonymous(Method::POST, "/api/auth/signup", Some(&body))
            .await;
        assert_eq!(reply.status, StatusCode::CREATED);
        reply.body["token"]
            .as_str()
            .expect("signup returns a token")
            .to_owned()
    }

    pub async fn login(&self, email: &str, password: &str) -> Reply {
        let body = format!(r#"{{"email":"{email}","password":"{password}"}}"#);
        self.anonymous(Method::POST, "/api/auth/login", Some(&body))
            .await
    }

    pub async fn logout(&self, token: &str) -> Reply {
        self.request(Method::POST, "/api/auth/logout", Some(token), None)
            .await
    }

    pub async fn create_account(&self, token: &str, name: &str, kind: &str, balance: &str) -> i64 {
        let body =
            format!(r#"{{"name":"{name}","type":"{kind}","balance":{balance},"currency":"USD"}}"#);
        self.created("/api/accounts", token, &body).await
    }

    pub async fn create_label(&self, token: &str, name: &str, color: &str) -> i64 {
        let body = format!(r#"{{"name":"{name}","color":"{color}"}}"#);
        self.created("/api/labels", token, &body).await
    }

    pub async fn create_category(&self, token: &str, name: &str, kind: &str) -> i64 {
        let body = format!(r#"{{"name":"{name}","type":"{kind}"}}"#);
        self.created("/api/categories", token, &body).await
    }

    pub async fn create_transaction(
        &self,
        token: &str,
        account_id: i64,
        category_id: i64,
        amount: &str,
        description: &str,
    ) -> i64 {
        let body = format!(
            r#"{{"accountId":{account_id},"categoryId":{category_id},"amount":{amount},"description":"{description}"}}"#
        );
        self.created("/api/transactions", token, &body).await
    }

    async fn created(&self, path: &str, token: &str, body: &str) -> i64 {
        let reply = self.post(path, token, body).await;
        assert_eq!(reply.status, StatusCode::CREATED);
        reply.id()
    }
}

pub fn number(value: &Value) -> f64 {
    value.as_f64().expect("a JSON number")
}

pub fn text(value: &Value) -> &str {
    value.as_str().expect("a JSON string")
}

pub fn len(value: &Value) -> usize {
    value.as_array().expect("a JSON array").len()
}

pub fn not_empty(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::String(text) => !text.is_empty(),
        Value::Array(items) => !items.is_empty(),
        Value::Object(fields) => !fields.is_empty(),
        Value::Bool(_) | Value::Number(_) => true,
    }
}
