mod common;

use axum::http::{Method, StatusCode};
use chrono::{DateTime, TimeDelta, Utc};
use common::TestApp;
use ledgerline_server::AppState;
use ledgerline_server::features::auth::purge::purge_expired;
use sqlx::PgPool;

async fn soft_delete(app: &TestApp, token: &str) {
    let reply = app
        .post(
            "/api/auth/delete-account",
            token,
            r#"{"password":"password123"}"#,
        )
        .await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
}

async fn expire_deletion(app: &TestApp, email: &str) {
    sqlx::query("update app_user set deleted_at = $1 where email = $2")
        .bind(Utc::now() - TimeDelta::days(31))
        .bind(email)
        .execute(&app.pool)
        .await
        .expect("backdate the deletion");
}

async fn user_id(app: &TestApp, email: &str) -> i64 {
    sqlx::query_scalar("select id from app_user where email = $1")
        .bind(email)
        .fetch_one(&app.pool)
        .await
        .expect("user exists")
}

async fn user_exists(app: &TestApp, email: &str) -> bool {
    sqlx::query_scalar("select exists (select 1 from app_user where email = $1)")
        .bind(email)
        .fetch_one(&app.pool)
        .await
        .expect("look up the user")
}

async fn deleted_at(app: &TestApp, email: &str) -> Option<DateTime<Utc>> {
    sqlx::query_scalar("select deleted_at from app_user where email = $1")
        .bind(email)
        .fetch_one(&app.pool)
        .await
        .expect("user exists")
}

async fn account_count(app: &TestApp, user_id: i64) -> i64 {
    sqlx::query_scalar("select count(*) from account where user_id = $1")
        .bind(user_id)
        .fetch_one(&app.pool)
        .await
        .expect("count accounts")
}

async fn category_count(app: &TestApp, user_id: i64) -> i64 {
    sqlx::query_scalar("select count(*) from category where user_id = $1")
        .bind(user_id)
        .fetch_one(&app.pool)
        .await
        .expect("count categories")
}

#[sqlx::test]
async fn soft_delete_marks_deleted_revokes_sessions_and_keeps_data(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "soft@test.dev";
    let token = app.signup_as(email).await;
    app.create_account(&token, "Checking", "CHECKING", "1500.00")
        .await;
    let owner_id = user_id(&app, email).await;

    soft_delete(&app, &token).await;

    assert!(deleted_at(&app, email).await.is_some());
    let me = app.get("/api/auth/me", &token).await;
    assert_eq!(me.status, StatusCode::UNAUTHORIZED);
    assert_eq!(account_count(&app, owner_id).await, 1);
    assert_eq!(category_count(&app, owner_id).await, 11);
}

#[sqlx::test]
async fn login_within_grace_restores_the_account(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "restore@test.dev";
    let token = app.signup_as(email).await;
    soft_delete(&app, &token).await;

    let reply = app.login(email, "password123").await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body["restored"], true);
    assert!(common::not_empty(&reply.body["token"]));
    assert!(deleted_at(&app, email).await.is_none());
    let fresh_token = common::text(&reply.body["token"]);
    let me = app.get("/api/auth/me", fresh_token).await;
    assert_eq!(me.status, StatusCode::OK);
}

#[sqlx::test]
async fn normal_login_is_not_flagged_as_restored(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "normal@test.dev";
    app.signup_as(email).await;

    let reply = app.login(email, "password123").await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body["restored"], false);
}

#[sqlx::test]
async fn signup_during_grace_is_blocked_with_pending_deletion_conflict(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "pending@test.dev";
    let token = app.signup_as(email).await;
    soft_delete(&app, &token).await;

    let body = format!(r#"{{"email":"{email}","password":"password123","displayName":"Again"}}"#);
    let reply = app
        .anonymous(Method::POST, "/api/auth/signup", Some(&body))
        .await;

    assert_eq!(reply.status, StatusCode::CONFLICT);
    assert_eq!(
        reply.body["detail"],
        "An account with this email is pending deletion — sign in to restore it."
    );
}

#[sqlx::test]
async fn login_past_grace_purges_the_account_and_denies(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "expired@test.dev";
    let token = app.signup_as(email).await;
    app.create_account(&token, "Checking", "CHECKING", "1500.00")
        .await;
    let owner_id = user_id(&app, email).await;
    soft_delete(&app, &token).await;
    expire_deletion(&app, email).await;

    let reply = app.login(email, "password123").await;

    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    assert!(!user_exists(&app, email).await);
    assert_eq!(account_count(&app, owner_id).await, 0);
    assert_eq!(category_count(&app, owner_id).await, 0);
}

#[sqlx::test]
async fn signup_past_grace_purges_the_old_account_and_creates_afresh(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "reclaim@test.dev";
    let token = app.signup_as(email).await;
    app.create_account(&token, "Old", "CHECKING", "1500.00")
        .await;
    let old_user_id = user_id(&app, email).await;
    soft_delete(&app, &token).await;
    expire_deletion(&app, email).await;

    let fresh_token = app.signup_as(email).await;

    let new_user_id = user_id(&app, email).await;
    assert_ne!(new_user_id, old_user_id);
    assert_eq!(account_count(&app, old_user_id).await, 0);
    assert_eq!(account_count(&app, new_user_id).await, 0);
    let categories = app.get("/api/categories", &fresh_token).await;
    assert_eq!(categories.status, StatusCode::OK);
    assert_eq!(categories.items().len(), 11);
}

#[sqlx::test]
async fn purge_expired_removes_only_users_past_their_grace_period(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let active_email = "active@test.dev";
    app.signup_as(active_email).await;
    let grace_email = "grace@test.dev";
    soft_delete(&app, &app.signup_as(grace_email).await).await;
    let expired_email = "sweep@test.dev";
    soft_delete(&app, &app.signup_as(expired_email).await).await;
    expire_deletion(&app, expired_email).await;

    purge_expired(&AppState::new(app.pool.clone()).db)
        .await
        .expect("purge runs");

    assert!(user_exists(&app, active_email).await);
    assert!(user_exists(&app, grace_email).await);
    assert!(!user_exists(&app, expired_email).await);
}
