mod common;

use axum::http::StatusCode;
use common::TestApp;
use serde_json::Value;
use sqlx::PgPool;

#[sqlx::test]
async fn create_and_list_categories(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    app.create_category(&token, "Bonus", "INCOME").await;

    let reply = app.get("/api/categories", &token).await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.items().len(), 12);
    let bonus_types: Vec<&Value> = reply
        .items()
        .iter()
        .filter(|category| category["name"] == "Bonus")
        .map(|category| &category["type"])
        .collect();
    assert_eq!(bonus_types, ["INCOME"]);
}

#[sqlx::test]
async fn duplicate_name_and_type_is_rejected(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let duplicate = app
        .post(
            "/api/categories",
            &token,
            r#"{"name":"groceries","type":"EXPENSE"}"#,
        )
        .await;
    let other_type = app
        .post(
            "/api/categories",
            &token,
            r#"{"name":"Groceries","type":"INCOME"}"#,
        )
        .await;

    assert_eq!(duplicate.status, StatusCode::CONFLICT);
    assert_eq!(other_type.status, StatusCode::CREATED);
}

#[sqlx::test]
async fn renaming_onto_an_existing_name_is_rejected_but_self_rename_is_not(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let id = app.create_category(&token, "Side Projects", "INCOME").await;

    let taken = app
        .put(
            &format!("/api/categories/{id}"),
            &token,
            r#"{"name":"Salary","type":"INCOME"}"#,
        )
        .await;
    let own_name = app
        .put(
            &format!("/api/categories/{id}"),
            &token,
            r#"{"name":"side projects","type":"INCOME"}"#,
        )
        .await;

    assert_eq!(taken.status, StatusCode::CONFLICT);
    assert_eq!(own_name.status, StatusCode::OK);
}

#[sqlx::test]
async fn update_category_name(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let id = app.create_category(&token, "Misc", "EXPENSE").await;

    let reply = app
        .put(
            &format!("/api/categories/{id}"),
            &token,
            r#"{"name":"Miscellaneous","type":"EXPENSE"}"#,
        )
        .await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body["name"], "Miscellaneous");
}

#[sqlx::test]
async fn changing_type_with_transactions_is_rejected(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account_id = app
        .create_account(&token, "Main", "CHECKING", "100.00")
        .await;
    let category_id = app.create_category(&token, "Side Gig", "INCOME").await;
    app.create_transaction(&token, account_id, category_id, "50.00", "gig")
        .await;

    let reply = app
        .put(
            &format!("/api/categories/{category_id}"),
            &token,
            r#"{"name":"Side Gig","type":"EXPENSE"}"#,
        )
        .await;

    assert_eq!(reply.status, StatusCode::CONFLICT);
}

#[sqlx::test]
async fn delete_category_with_transactions_is_rejected(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account_id = app
        .create_account(&token, "Main", "CHECKING", "100.00")
        .await;
    let category_id = app.create_category(&token, "Used", "EXPENSE").await;
    app.create_transaction(&token, account_id, category_id, "5.00", "x")
        .await;

    let reply = app
        .delete(&format!("/api/categories/{category_id}"), &token)
        .await;

    assert_eq!(reply.status, StatusCode::CONFLICT);
}

#[sqlx::test]
async fn delete_unused_category(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let id = app.create_category(&token, "Unused", "EXPENSE").await;

    let reply = app.delete(&format!("/api/categories/{id}"), &token).await;

    assert_eq!(reply.status, StatusCode::NO_CONTENT);
}

#[sqlx::test]
async fn validation_errors_return_400(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let reply = app
        .post("/api/categories", &token, r#"{"name":"","type":null}"#)
        .await;

    assert_eq!(reply.status, StatusCode::BAD_REQUEST);
    assert!(common::not_empty(&reply.body["errors"]["name"]));
    assert!(common::not_empty(&reply.body["errors"]["type"]));
}

#[sqlx::test]
async fn users_cannot_touch_each_others_categories(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token_a = app.signup().await;
    let token_b = app.signup().await;
    let category_a = app.create_category(&token_a, "Mine", "EXPENSE").await;

    let updated = app
        .put(
            &format!("/api/categories/{category_a}"),
            &token_b,
            r#"{"name":"Stolen","type":"EXPENSE"}"#,
        )
        .await;
    let deleted = app
        .delete(&format!("/api/categories/{category_a}"), &token_b)
        .await;

    assert_eq!(updated.status, StatusCode::NOT_FOUND);
    assert_eq!(deleted.status, StatusCode::NOT_FOUND);
}
