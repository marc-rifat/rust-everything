mod common;

use axum::http::{Method, StatusCode};
use common::TestApp;
use sqlx::PgPool;

#[sqlx::test]
async fn changes_password_and_old_one_stops_working(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "pw@test.dev";
    let token = app.signup_as(email).await;

    let wrong_current = app
        .post(
            "/api/auth/change-password",
            &token,
            r#"{"currentPassword":"wrong-pass","newPassword":"newpass123"}"#,
        )
        .await;
    let changed = app
        .post(
            "/api/auth/change-password",
            &token,
            r#"{"currentPassword":"password123","newPassword":"newpass123"}"#,
        )
        .await;

    assert_eq!(wrong_current.status, StatusCode::BAD_REQUEST);
    assert_eq!(changed.status, StatusCode::NO_CONTENT);
    let old_login = app.login(email, "password123").await;
    assert_eq!(old_login.status, StatusCode::UNAUTHORIZED);
    let new_login = app.login(email, "newpass123").await;
    assert_eq!(new_login.status, StatusCode::OK);
    let me = app.get("/api/auth/me", &token).await;
    assert_eq!(me.status, StatusCode::OK);
}

#[sqlx::test]
async fn delete_account_requires_correct_password_and_soft_deletes_the_account(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "del@test.dev";
    let token = app.signup_as(email).await;
    let other_token = app.signup().await;
    app.create_account(&token, "Checking", "CHECKING", "1500.00")
        .await;
    app.create_account(&other_token, "Untouched", "SAVINGS", "900.00")
        .await;

    let wrong_password = app
        .post(
            "/api/auth/delete-account",
            &token,
            r#"{"password":"nope-nope"}"#,
        )
        .await;
    let deleted = app
        .post(
            "/api/auth/delete-account",
            &token,
            r#"{"password":"password123"}"#,
        )
        .await;

    assert_eq!(wrong_password.status, StatusCode::BAD_REQUEST);
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let me = app.get("/api/auth/me", &token).await;
    assert_eq!(me.status, StatusCode::UNAUTHORIZED);
    let login = app.login(email, "password123").await;
    assert_eq!(login.status, StatusCode::OK);
    assert_eq!(login.body["restored"], true);
    let other_accounts = app.get("/api/accounts", &other_token).await;
    assert_eq!(other_accounts.status, StatusCode::OK);
    assert_eq!(other_accounts.items().len(), 1);
}

#[sqlx::test]
async fn config_endpoint_is_public_and_reports_feature_flags_enabled(pool: PgPool) {
    let app = TestApp::new(pool).await;

    let reply = app.anonymous(Method::GET, "/api/config", None).await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body["accountDeletion"], true);
    assert_eq!(reply.body["savingsHistoryReset"], true);
    assert_eq!(reply.body["accountSignup"], true);
    assert_eq!(reply.body["activityLog"], true);
    assert_eq!(reply.body["passwordChange"], true);
}

#[sqlx::test]
async fn savings_history_keeps_the_signup_baseline_and_one_point_per_day(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let id = app
        .create_account(&token, "Savings", "SAVINGS", "1500.00")
        .await;

    let after_create = app.get("/api/dashboard/savings-history", &token).await;
    assert_eq!(after_create.status, StatusCode::OK);
    assert_eq!(after_create.items().len(), 2);
    assert_eq!(common::number(&after_create.body[0]["total"]), 0.00);
    assert_eq!(common::number(&after_create.body[1]["total"]), 1500.00);

    let updated = app
        .put(
            &format!("/api/accounts/{id}"),
            &token,
            r#"{"name":"Savings","type":"SAVINGS","balance":2000.00,"currency":"USD"}"#,
        )
        .await;
    assert_eq!(updated.status, StatusCode::OK);
    let deleted = app.delete(&format!("/api/accounts/{id}"), &token).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);

    let after_delete = app.get("/api/dashboard/savings-history", &token).await;
    assert_eq!(after_delete.status, StatusCode::OK);
    assert_eq!(after_delete.items().len(), 2);
    assert_eq!(common::number(&after_delete.body[0]["total"]), 0.00);
    assert_eq!(common::number(&after_delete.body[1]["total"]), 0.00);
}

#[sqlx::test]
async fn savings_history_is_scoped_to_the_user(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let other_token = app.signup().await;
    app.create_account(&other_token, "Other", "CHECKING", "5000.00")
        .await;

    let reply = app.get("/api/dashboard/savings-history", &token).await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.items().len(), 1);
    assert_eq!(common::number(&reply.body[0]["total"]), 0.00);
}
