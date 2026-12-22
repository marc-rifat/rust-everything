mod common;

use axum::http::{Method, StatusCode};
use common::{Reply, TestApp};
use ledgerline_server::features::flags;
use sqlx::PgPool;

async fn set_flag(app: &TestApp, name: &str, enabled: bool) {
    let body = format!(r#"{{"enabled":{enabled}}}"#);
    let reply = app
        .anonymous(
            Method::PUT,
            &format!("/api/config/flags/{name}"),
            Some(&body),
        )
        .await;
    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body["name"], name);
    assert_eq!(reply.body["enabled"], enabled);
}

fn lists_flag(reply: &Reply, name: &str, enabled: bool) -> bool {
    reply
        .items()
        .iter()
        .any(|flag| flag["name"] == name && flag["enabled"] == enabled)
}

#[sqlx::test]
async fn flags_endpoint_is_public_and_lists_every_flag_enabled_by_default(pool: PgPool) {
    let app = TestApp::new(pool).await;

    let reply = app.anonymous(Method::GET, "/api/config/flags", None).await;

    assert_eq!(reply.status, StatusCode::OK);
    assert!(lists_flag(&reply, "account-deletion", true));
    assert!(lists_flag(&reply, "savings-history-reset", true));
    assert!(lists_flag(&reply, "account-signup", true));
    assert!(lists_flag(&reply, "activity-log", true));
    assert!(lists_flag(&reply, "password-change", true));
}

#[sqlx::test]
async fn disabling_password_change_forbids_it_and_keeps_the_old_password_working(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "flag@test.dev";
    let token = app.signup_as(email).await;
    set_flag(&app, flags::PASSWORD_CHANGE, false).await;

    let change = app
        .post(
            "/api/auth/change-password",
            &token,
            r#"{"currentPassword":"password123","newPassword":"newpassword456"}"#,
        )
        .await;

    assert_eq!(change.status, StatusCode::FORBIDDEN);
    let login = app.login(email, "password123").await;
    assert_eq!(login.status, StatusCode::OK);
}

#[sqlx::test]
async fn disabling_account_signup_forbids_new_registrations_but_not_login(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup_as("flag@test.dev").await;
    set_flag(&app, flags::ACCOUNT_SIGNUP, false).await;

    let body = r#"{"email":"blocked@test.dev","password":"password123","displayName":"Blocked"}"#;
    let signup = app
        .anonymous(Method::POST, "/api/auth/signup", Some(body))
        .await;

    assert_eq!(signup.status, StatusCode::FORBIDDEN);
    let me = app.get("/api/auth/me", &token).await;
    assert_eq!(me.status, StatusCode::OK);
}

#[sqlx::test]
async fn disabling_activity_log_forbids_the_feed(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    set_flag(&app, flags::ACTIVITY_LOG, false).await;
    let disabled = app.get("/api/activity", &token).await;
    set_flag(&app, flags::ACTIVITY_LOG, true).await;
    let enabled = app.get("/api/activity", &token).await;

    assert_eq!(disabled.status, StatusCode::FORBIDDEN);
    assert_eq!(enabled.status, StatusCode::OK);
}

#[sqlx::test]
async fn toggle_round_trip_is_public_and_reflects_in_config_and_flag_list(pool: PgPool) {
    let app = TestApp::new(pool).await;

    set_flag(&app, flags::ACCOUNT_DELETION, false).await;
    let flags_when_off = app.anonymous(Method::GET, "/api/config/flags", None).await;
    let config_when_off = app.anonymous(Method::GET, "/api/config", None).await;
    set_flag(&app, flags::ACCOUNT_DELETION, true).await;
    let config_when_on = app.anonymous(Method::GET, "/api/config", None).await;

    assert_eq!(flags_when_off.status, StatusCode::OK);
    assert!(lists_flag(&flags_when_off, "account-deletion", false));
    assert_eq!(config_when_off.status, StatusCode::OK);
    assert_eq!(config_when_off.body["accountDeletion"], false);
    assert_eq!(config_when_on.status, StatusCode::OK);
    assert_eq!(config_when_on.body["accountDeletion"], true);
}

#[sqlx::test]
async fn disabling_account_deletion_forbids_delete_and_leaves_the_user_intact(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup_as("flag@test.dev").await;
    set_flag(&app, flags::ACCOUNT_DELETION, false).await;

    let delete = app
        .post(
            "/api/auth/delete-account",
            &token,
            r#"{"password":"password123"}"#,
        )
        .await;

    assert_eq!(delete.status, StatusCode::FORBIDDEN);
    let me = app.get("/api/auth/me", &token).await;
    assert_eq!(me.status, StatusCode::OK);
}

#[sqlx::test]
async fn disabling_savings_history_reset_forbids_reset_and_leaves_history_intact(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    app.create_account(&token, "Savings", "SAVINGS", "1500.00")
        .await;
    set_flag(&app, flags::SAVINGS_HISTORY_RESET, false).await;

    let reset = app
        .post("/api/dashboard/savings-history/reset", &token, "{}")
        .await;

    assert_eq!(reset.status, StatusCode::FORBIDDEN);
    let history = app.get("/api/dashboard/savings-history", &token).await;
    assert_eq!(history.status, StatusCode::OK);
    assert_eq!(history.items().len(), 2);
}

#[sqlx::test]
async fn updating_unknown_flag_returns_not_found(pool: PgPool) {
    let app = TestApp::new(pool).await;

    let reply = app
        .anonymous(
            Method::PUT,
            "/api/config/flags/no-such-flag",
            Some(r#"{"enabled":false}"#),
        )
        .await;

    assert_eq!(reply.status, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn updating_with_missing_enabled_returns_bad_request(pool: PgPool) {
    let app = TestApp::new(pool).await;

    let reply = app
        .anonymous(
            Method::PUT,
            "/api/config/flags/account-deletion",
            Some("{}"),
        )
        .await;

    assert_eq!(reply.status, StatusCode::BAD_REQUEST);
}
