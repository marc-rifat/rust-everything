mod common;

use axum::http::StatusCode;
use common::TestApp;
use sqlx::PgPool;

async fn create_account_with_labels(
    app: &TestApp,
    token: &str,
    name: &str,
    kind: &str,
    balance: &str,
    label_ids: &[i64],
) -> i64 {
    let ids = label_ids
        .iter()
        .map(i64::to_string)
        .collect::<Vec<_>>()
        .join(",");
    let body = format!(
        r#"{{"name":"{name}","type":"{kind}","balance":{balance},"currency":"USD","labelIds":[{ids}]}}"#
    );
    let reply = app.post("/api/accounts", token, &body).await;
    assert_eq!(reply.status, StatusCode::CREATED);
    reply.id()
}

#[sqlx::test]
async fn create_and_list_labels(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    app.create_label(&token, "Liquid", "#0E7259").await;
    app.create_label(&token, "Debt", "#b0432d").await;

    let reply = app.get("/api/labels", &token).await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.items().len(), 2);
    assert_eq!(reply.body[0]["name"], "Debt");
    assert_eq!(reply.body[1]["color"], "#0e7259");
}

#[sqlx::test]
async fn update_label(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let id = app.create_label(&token, "Old", "#0e7259").await;

    let reply = app
        .put(
            &format!("/api/labels/{id}"),
            &token,
            r##"{"name":"Renamed","color":"#3d7ba3"}"##,
        )
        .await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body["name"], "Renamed");
    assert_eq!(reply.body["color"], "#3d7ba3");
}

#[sqlx::test]
async fn validation_rejects_blank_name_and_bad_color(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let reply = app
        .post("/api/labels", &token, r#"{"name":"","color":"green"}"#)
        .await;

    assert_eq!(reply.status, StatusCode::BAD_REQUEST);
    assert!(common::not_empty(&reply.body["errors"]["name"]));
    assert!(common::not_empty(&reply.body["errors"]["color"]));
}

#[sqlx::test]
async fn accounts_can_be_labeled(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let liquid = app.create_label(&token, "Liquid", "#0e7259").await;
    let shared = app.create_label(&token, "Shared", "#3d7ba3").await;

    let body = format!(
        r#"{{"name":"Checking","type":"CHECKING","balance":100,"currency":"USD","labelIds":[{liquid},{shared}]}}"#
    );
    let reply = app.post("/api/accounts", &token, &body).await;

    assert_eq!(reply.status, StatusCode::CREATED);
    assert_eq!(common::len(&reply.body["labels"]), 2);
    assert_eq!(reply.body["labels"][0]["name"], "Liquid");
    assert_eq!(reply.body["labels"][1]["name"], "Shared");
}

#[sqlx::test]
async fn update_replaces_account_labels(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let liquid = app.create_label(&token, "Liquid", "#0e7259").await;
    let debt = app.create_label(&token, "Debt", "#b0432d").await;
    let account_id =
        create_account_with_labels(&app, &token, "Card", "CREDIT", "0.00", &[liquid]).await;

    let body = format!(
        r#"{{"name":"Card","type":"CREDIT","balance":0,"currency":"USD","labelIds":[{debt}]}}"#
    );
    let reply = app
        .put(&format!("/api/accounts/{account_id}"), &token, &body)
        .await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(common::len(&reply.body["labels"]), 1);
    assert_eq!(reply.body["labels"][0]["name"], "Debt");
}

#[sqlx::test]
async fn unknown_or_foreign_label_ids_are_rejected(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token_a = app.signup().await;
    let token_b = app.signup().await;
    let label_b = app.create_label(&token_b, "B-only", "#0e7259").await;

    let foreign = format!(
        r#"{{"name":"X","type":"CASH","balance":0,"currency":"USD","labelIds":[{label_b}]}}"#
    );
    let foreign_reply = app.post("/api/accounts", &token_a, &foreign).await;
    let unknown_reply = app
        .post(
            "/api/accounts",
            &token_a,
            r#"{"name":"X","type":"CASH","balance":0,"currency":"USD","labelIds":[999999]}"#,
        )
        .await;

    assert_eq!(foreign_reply.status, StatusCode::NOT_FOUND);
    assert_eq!(unknown_reply.status, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn deleting_a_label_unassigns_it_from_accounts(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let label = app.create_label(&token, "Temp", "#0e7259").await;
    let account_id =
        create_account_with_labels(&app, &token, "Checking", "CHECKING", "0.00", &[label]).await;

    let deleted = app.delete(&format!("/api/labels/{label}"), &token).await;

    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let accounts = app.get("/api/accounts", &token).await;
    let label_counts: Vec<usize> = accounts
        .items()
        .iter()
        .filter(|account| account["id"] == account_id)
        .map(|account| common::len(&account["labels"]))
        .collect();
    assert_eq!(label_counts, [0]);
    let labels = app.get("/api/labels", &token).await;
    assert_eq!(labels.items().len(), 0);
}

#[sqlx::test]
async fn users_cannot_touch_each_others_labels(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token_a = app.signup().await;
    let token_b = app.signup().await;
    let label_a = app.create_label(&token_a, "Mine", "#0e7259").await;

    let listed = app.get("/api/labels", &token_b).await;
    let updated = app
        .put(
            &format!("/api/labels/{label_a}"),
            &token_b,
            r##"{"name":"Stolen","color":"#000000"}"##,
        )
        .await;
    let deleted = app
        .delete(&format!("/api/labels/{label_a}"), &token_b)
        .await;

    assert_eq!(listed.items().len(), 0);
    assert_eq!(updated.status, StatusCode::NOT_FOUND);
    assert_eq!(deleted.status, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn dashboard_sums_account_balances_per_label(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let liquid = app.create_label(&token, "Liquid", "#0e7259").await;
    let debt = app.create_label(&token, "Debt", "#b0432d").await;
    app.create_label(&token, "Unused", "#8b8bab").await;
    create_account_with_labels(&app, &token, "Checking", "CHECKING", "1000.00", &[liquid]).await;
    create_account_with_labels(&app, &token, "Savings", "SAVINGS", "2500.00", &[liquid]).await;
    create_account_with_labels(&app, &token, "Card", "CREDIT", "-400.00", &[debt]).await;

    let reply = app.get("/api/dashboard", &token).await;

    assert_eq!(reply.status, StatusCode::OK);
    let totals = &reply.body["labelTotals"];
    assert_eq!(common::len(totals), 2);
    assert_eq!(totals[0]["label"], "Liquid");
    assert_eq!(common::number(&totals[0]["total"]), 3500.00);
    assert_eq!(totals[0]["accountCount"], 2);
    assert_eq!(totals[0]["color"], "#0e7259");
    assert_eq!(totals[1]["label"], "Debt");
    assert_eq!(common::number(&totals[1]["total"]), -400.00);
}
