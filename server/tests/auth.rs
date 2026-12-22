mod common;

use axum::http::{Method, StatusCode};
use common::TestApp;
use sqlx::PgPool;

async fn session_count(app: &TestApp) -> i64 {
    sqlx::query_scalar("select count(*) from auth_token")
        .fetch_one(&app.pool)
        .await
        .expect("count sessions")
}

async fn session_exists(app: &TestApp, token: &str) -> bool {
    sqlx::query_scalar("select exists (select 1 from auth_token where token = $1)")
        .bind(token)
        .fetch_one(&app.pool)
        .await
        .expect("look up the session")
}

#[sqlx::test]
async fn signup_returns_token_and_user(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "signup@test.dev";

    let body = format!(r#"{{"email":"{email}","password":"password123","displayName":"Marc"}}"#);
    let reply = app
        .anonymous(Method::POST, "/api/auth/signup", Some(&body))
        .await;

    assert_eq!(reply.status, StatusCode::CREATED);
    assert!(common::not_empty(&reply.body["token"]));
    assert_eq!(reply.body["user"]["email"], email);
    assert_eq!(reply.body["user"]["displayName"], "Marc");
}

#[sqlx::test]
async fn signup_seeds_default_categories(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let reply = app.get("/api/categories", &token).await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.items().len(), 11);
}

#[sqlx::test]
async fn signup_rejects_duplicate_email(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "dup@test.dev";
    app.signup_as(email).await;

    let body = format!(r#"{{"email":"{email}","password":"password123","displayName":"Other"}}"#);
    let reply = app
        .anonymous(Method::POST, "/api/auth/signup", Some(&body))
        .await;

    assert_eq!(reply.status, StatusCode::CONFLICT);
}

#[sqlx::test]
async fn signup_validates_input(pool: PgPool) {
    let app = TestApp::new(pool).await;

    let reply = app
        .anonymous(
            Method::POST,
            "/api/auth/signup",
            Some(r#"{"email":"not-an-email","password":"short","displayName":""}"#),
        )
        .await;

    assert_eq!(reply.status, StatusCode::BAD_REQUEST);
    assert!(common::not_empty(&reply.body["errors"]["email"]));
    assert!(common::not_empty(&reply.body["errors"]["password"]));
    assert!(common::not_empty(&reply.body["errors"]["displayName"]));
}

#[sqlx::test]
async fn login_succeeds_with_correct_credentials(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "login@test.dev";
    app.signup_as(email).await;

    let reply = app.login(email, "password123").await;

    assert_eq!(reply.status, StatusCode::OK);
    assert!(common::not_empty(&reply.body["token"]));
}

#[sqlx::test]
async fn login_rejects_wrong_password(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "wrongpw@test.dev";
    app.signup_as(email).await;

    let reply = app.login(email, "wrong-password").await;

    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
}

#[sqlx::test]
async fn login_rejects_unknown_user(pool: PgPool) {
    let app = TestApp::new(pool).await;

    let reply = app.login("nobody@test.dev", "password123").await;

    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
}

#[sqlx::test]
async fn me_returns_current_user(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "me@test.dev";
    let token = app.signup_as(email).await;

    let reply = app.get("/api/auth/me", &token).await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body["email"], email);
}

#[sqlx::test]
async fn protected_endpoints_require_token(pool: PgPool) {
    let app = TestApp::new(pool).await;

    let accounts = app.anonymous(Method::GET, "/api/accounts", None).await;
    let dashboard = app.anonymous(Method::GET, "/api/dashboard", None).await;
    let bogus = app.get("/api/accounts", "bogus-token").await;

    assert_eq!(accounts.status, StatusCode::UNAUTHORIZED);
    assert_eq!(dashboard.status, StatusCode::UNAUTHORIZED);
    assert_eq!(bogus.status, StatusCode::UNAUTHORIZED);
}

#[sqlx::test]
async fn sessions_are_persisted_in_the_database_until_logout(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let before = session_count(&app).await;

    let token = app.signup().await;

    assert_eq!(session_count(&app).await, before + 1);
    assert!(session_exists(&app, &token).await);
    for _ in 0..3 {
        let me = app.get("/api/auth/me", &token).await;
        assert_eq!(me.status, StatusCode::OK);
    }
    let logout = app.logout(&token).await;
    assert_eq!(logout.status, StatusCode::NO_CONTENT);
    assert!(!session_exists(&app, &token).await);
}

#[sqlx::test]
async fn logout_invalidates_token(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let before = app.get("/api/accounts", &token).await;
    assert_eq!(before.status, StatusCode::OK);

    let logout = app.logout(&token).await;

    assert_eq!(logout.status, StatusCode::NO_CONTENT);
    let after = app.get("/api/accounts", &token).await;
    assert_eq!(after.status, StatusCode::UNAUTHORIZED);
}
