mod common;

use axum::http::StatusCode;
use common::TestApp;
use sqlx::PgPool;

#[sqlx::test]
async fn signup_seeds_usd(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let reply = app.get("/api/currencies", &token).await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.items().len(), 1);
    assert_eq!(reply.body[0]["code"], "USD");
}

#[sqlx::test]
async fn creates_uppercased_and_lists_sorted(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let euro = app
        .post("/api/currencies", &token, r#"{"code":"eur"}"#)
        .await;
    let canadian = app
        .post("/api/currencies", &token, r#"{"code":"CAD"}"#)
        .await;
    let listed = app.get("/api/currencies", &token).await;

    assert_eq!(euro.status, StatusCode::CREATED);
    assert_eq!(euro.body["code"], "EUR");
    assert_eq!(canadian.status, StatusCode::CREATED);
    assert_eq!(listed.items().len(), 3);
    assert_eq!(listed.body[0]["code"], "CAD");
    assert_eq!(listed.body[1]["code"], "EUR");
    assert_eq!(listed.body[2]["code"], "USD");
}

#[sqlx::test]
async fn duplicate_code_is_rejected_case_insensitively(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let reply = app
        .post("/api/currencies", &token, r#"{"code":"usd"}"#)
        .await;

    assert_eq!(reply.status, StatusCode::CONFLICT);
}

#[sqlx::test]
async fn invalid_code_returns_400(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let too_long = app
        .post("/api/currencies", &token, r#"{"code":"DOLLARS"}"#)
        .await;
    let not_letters = app
        .post("/api/currencies", &token, r#"{"code":"U1"}"#)
        .await;

    assert_eq!(too_long.status, StatusCode::BAD_REQUEST);
    assert_eq!(not_letters.status, StatusCode::BAD_REQUEST);
}

#[sqlx::test]
async fn delete_removes_unused_currency(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let created = app
        .post("/api/currencies", &token, r#"{"code":"EUR"}"#)
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    let id = created.id();

    let deleted = app.delete(&format!("/api/currencies/{id}"), &token).await;

    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let listed = app.get("/api/currencies", &token).await;
    assert_eq!(listed.items().len(), 1);
}

#[sqlx::test]
async fn delete_is_rejected_while_an_account_uses_the_currency(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    app.create_account(&token, "Checking", "CHECKING", "100.00")
        .await;
    let listed = app.get("/api/currencies", &token).await;
    let usd_id = listed.body[0]["id"].as_i64().expect("currency has an id");

    let reply = app
        .delete(&format!("/api/currencies/{usd_id}"), &token)
        .await;

    assert_eq!(reply.status, StatusCode::CONFLICT);
}

#[sqlx::test]
async fn currencies_are_scoped_to_user(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token_a = app.signup().await;
    let token_b = app.signup().await;
    let created = app
        .post("/api/currencies", &token_a, r#"{"code":"GBP"}"#)
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    let id = created.id();

    let listed = app.get("/api/currencies", &token_b).await;
    let deleted = app.delete(&format!("/api/currencies/{id}"), &token_b).await;

    assert_eq!(listed.items().len(), 1);
    assert_eq!(deleted.status, StatusCode::NOT_FOUND);
}
