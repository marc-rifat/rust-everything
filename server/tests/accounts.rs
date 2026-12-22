mod common;

use axum::http::StatusCode;
use common::TestApp;
use sqlx::PgPool;

#[sqlx::test]
async fn create_and_list_accounts(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    app.create_account(&token, "Checking", "CHECKING", "1000.50")
        .await;
    app.create_account(&token, "Savings", "SAVINGS", "5000.00")
        .await;

    let reply = app.get("/api/accounts", &token).await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.items().len(), 2);
    assert_eq!(reply.body[0]["name"], "Checking");
    assert_eq!(common::number(&reply.body[0]["balance"]), 1000.50);
    assert_eq!(reply.body[1]["name"], "Savings");
}

#[sqlx::test]
async fn update_account(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let id = app
        .create_account(&token, "Old Name", "CASH", "50.00")
        .await;

    let reply = app
        .put(
            &format!("/api/accounts/{id}"),
            &token,
            r#"{"name":"New Name","type":"CHECKING","balance":75.25,"currency":"eur"}"#,
        )
        .await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body["name"], "New Name");
    assert_eq!(reply.body["type"], "CHECKING");
    assert_eq!(common::number(&reply.body["balance"]), 75.25);
    assert_eq!(reply.body["currency"], "EUR");
}

#[sqlx::test]
async fn delete_account_without_transactions(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let id = app.create_account(&token, "Temp", "CASH", "0.00").await;

    let deleted = app.delete(&format!("/api/accounts/{id}"), &token).await;

    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let accounts = app.get("/api/accounts", &token).await;
    assert_eq!(accounts.items().len(), 0);
}

#[sqlx::test]
async fn delete_account_with_transactions_is_rejected(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account_id = app
        .create_account(&token, "Busy", "CHECKING", "100.00")
        .await;
    let category_id = app.create_category(&token, "Stuff", "EXPENSE").await;
    app.create_transaction(&token, account_id, category_id, "10.00", "test")
        .await;

    let reply = app
        .delete(&format!("/api/accounts/{account_id}"), &token)
        .await;

    assert_eq!(reply.status, StatusCode::CONFLICT);
}

#[sqlx::test]
async fn validation_errors_return_400(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let reply = app
        .post(
            "/api/accounts",
            &token,
            r#"{"name":"","type":null,"balance":null,"currency":"USDX"}"#,
        )
        .await;

    assert_eq!(reply.status, StatusCode::BAD_REQUEST);
    assert!(common::not_empty(&reply.body["errors"]["name"]));
    assert!(common::not_empty(&reply.body["errors"]["type"]));
    assert!(common::not_empty(&reply.body["errors"]["balance"]));
    assert!(common::not_empty(&reply.body["errors"]["currency"]));
}

#[sqlx::test]
async fn balance_with_an_extreme_exponent_is_rejected(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    for balance in ["1E9223372036854775807", "1E9223372036854775808"] {
        let body = format!(r#"{{"name":"X","type":"CASH","balance":{balance},"currency":"USD"}}"#);
        let reply = app.post("/api/accounts", &token, &body).await;

        assert_eq!(reply.status, StatusCode::BAD_REQUEST, "{balance}");
        assert!(reply.body["errors"]["balance"].is_string(), "{balance}");
    }
}

#[sqlx::test]
async fn unknown_account_type_is_rejected(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let reply = app
        .post(
            "/api/accounts",
            &token,
            r#"{"name":"X","type":"BITCOIN","balance":1,"currency":"USD"}"#,
        )
        .await;

    assert_eq!(reply.status, StatusCode::BAD_REQUEST);
}

#[sqlx::test]
async fn users_cannot_see_or_modify_each_others_accounts(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token_a = app.signup().await;
    let token_b = app.signup().await;
    let account_a = app
        .create_account(&token_a, "Private", "CHECKING", "999.00")
        .await;

    let listed = app.get("/api/accounts", &token_b).await;
    let updated = app
        .put(
            &format!("/api/accounts/{account_a}"),
            &token_b,
            r#"{"name":"Hacked","type":"CASH","balance":0,"currency":"USD"}"#,
        )
        .await;
    let deleted = app
        .delete(&format!("/api/accounts/{account_a}"), &token_b)
        .await;

    assert_eq!(listed.items().len(), 0);
    assert_eq!(updated.status, StatusCode::NOT_FOUND);
    assert_eq!(deleted.status, StatusCode::NOT_FOUND);
}
