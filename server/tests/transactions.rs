mod common;

use std::time::Duration;

use axum::http::StatusCode;
use chrono::{DateTime, Utc};
use common::TestApp;
use ledgerline_server::domain::decimal::Decimal;
use serde_json::Value;
use sqlx::PgPool;

fn instant(value: &Value) -> DateTime<Utc> {
    common::text(value).parse().expect("an ISO-8601 instant")
}

async fn category_id(app: &TestApp, token: &str, name: &str) -> i64 {
    let reply = app.get("/api/categories", token).await;
    reply
        .items()
        .iter()
        .find(|category| category["name"] == name)
        .and_then(|category| category["id"].as_i64())
        .expect("category exists")
}

async fn balance(app: &TestApp, token: &str, account_id: i64) -> f64 {
    let reply = app.get("/api/accounts", token).await;
    let account = reply
        .items()
        .iter()
        .find(|account| account["id"] == account_id)
        .expect("account exists");
    common::number(&account["balance"])
}

async fn seed_entries(app: &TestApp) -> String {
    let marc = app.signup_as("marc@test.dev").await;
    let checking = app
        .create_account(&marc, "Checking", "CHECKING", "100")
        .await;
    let salary = category_id(app, &marc, "Salary").await;
    let groceries = category_id(app, &marc, "Groceries").await;
    let dining = app.create_category(&marc, "Dining", "EXPENSE").await;
    app.create_transaction(&marc, checking, salary, "1000.00", "")
        .await;
    app.create_transaction(&marc, checking, groceries, "200.00", "")
        .await;
    app.create_transaction(&marc, checking, groceries, "150.00", "")
        .await;
    app.create_transaction(&marc, checking, dining, "80.00", "")
        .await;

    let other = app.signup_as("other@test.dev").await;
    let other_account = app
        .create_account(&other, "Other Checking", "CHECKING", "100")
        .await;
    let other_groceries = category_id(app, &other, "Groceries").await;
    app.create_transaction(
        &other,
        other_account,
        other_groceries,
        "7777.00",
        "other user",
    )
    .await;
    marc
}

#[sqlx::test]
async fn updated_at_is_set_on_create_and_refreshed_on_update(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account = app
        .create_account(&token, "Main", "CHECKING", "100.00")
        .await;
    let category = app.create_category(&token, "Pay", "INCOME").await;
    let id = app
        .create_transaction(&token, account, category, "50.00", "first")
        .await;
    let created = app.get("/api/transactions", &token).await;
    let created_stamp = instant(&created.body[0]["updatedAt"]);
    tokio::time::sleep(Duration::from_millis(10)).await;

    let body = format!(
        r#"{{"accountId":{account},"categoryId":{category},"amount":75.00,"description":"edited"}}"#
    );
    let reply = app
        .put(&format!("/api/transactions/{id}"), &token, &body)
        .await;

    assert_eq!(reply.status, StatusCode::OK);
    let updated = app.get("/api/transactions", &token).await;
    let updated_stamp = instant(&updated.body[0]["updatedAt"]);
    assert!(updated_stamp > created_stamp);
}

#[sqlx::test]
async fn entries_never_touch_account_balances(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account_id = app
        .create_account(&token, "Main", "CHECKING", "100.00")
        .await;
    let salary = app.create_category(&token, "Pay", "INCOME").await;
    let food = app.create_category(&token, "Food", "EXPENSE").await;
    let tx_id = app
        .create_transaction(&token, account_id, salary, "250.00", "payday")
        .await;
    app.create_transaction(&token, account_id, food, "30.00", "lunch")
        .await;

    let body = format!(
        r#"{{"accountId":{account_id},"categoryId":{salary},"amount":999.00,"description":"edited"}}"#
    );
    let updated = app
        .put(&format!("/api/transactions/{tx_id}"), &token, &body)
        .await;
    let deleted = app
        .delete(&format!("/api/transactions/{tx_id}"), &token)
        .await;

    assert_eq!(updated.status, StatusCode::OK);
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let accounts = app.get("/api/accounts", &token).await;
    assert_eq!(common::number(&accounts.body[0]["balance"]), 100.00);
}

#[sqlx::test]
async fn transaction_type_is_derived_from_category(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account_id = app.create_account(&token, "Main", "CHECKING", "0.00").await;
    let income = app.create_category(&token, "Gift", "INCOME").await;

    let body = format!(
        r#"{{"accountId":{account_id},"categoryId":{income},"amount":10,"description":"bday"}}"#
    );
    let reply = app.post("/api/transactions", &token, &body).await;

    assert_eq!(reply.status, StatusCode::CREATED);
    assert_eq!(reply.body["type"], "INCOME");
    assert_eq!(reply.body["accountName"], "Main");
    assert_eq!(reply.body["categoryName"], "Gift");
}

#[sqlx::test]
async fn update_moves_an_entry_between_accounts_and_retypes_by_category(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let first = app
        .create_account(&token, "First", "CHECKING", "100.00")
        .await;
    let second = app
        .create_account(&token, "Second", "SAVINGS", "100.00")
        .await;
    let food = app.create_category(&token, "Food", "EXPENSE").await;
    let salary = app.create_category(&token, "Pay", "INCOME").await;
    let tx_id = app
        .create_transaction(&token, first, food, "40.00", "dinner")
        .await;

    let body = format!(
        r#"{{"accountId":{second},"categoryId":{salary},"amount":25.00,"description":"corrected"}}"#
    );
    let reply = app
        .put(&format!("/api/transactions/{tx_id}"), &token, &body)
        .await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(common::number(&reply.body["amount"]), 25.00);
    assert_eq!(reply.body["accountName"], "Second");
    assert_eq!(reply.body["type"], "INCOME");
}

#[sqlx::test]
async fn lists_all_entries(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account_id = app.create_account(&token, "Main", "CHECKING", "0.00").await;
    let food = app.create_category(&token, "Food", "EXPENSE").await;
    app.create_transaction(&token, account_id, food, "10.00", "groceries")
        .await;
    app.create_transaction(&token, account_id, food, "20.00", "daycare")
        .await;

    let reply = app.get("/api/transactions", &token).await;

    assert_eq!(reply.items().len(), 2);
}

#[sqlx::test]
async fn unknown_account_or_category_returns_404(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account_id = app.create_account(&token, "Main", "CHECKING", "0.00").await;
    let food = app.create_category(&token, "Food", "EXPENSE").await;

    let unknown_account =
        format!(r#"{{"accountId":999999,"categoryId":{food},"amount":5,"description":""}}"#);
    let unknown_category =
        format!(r#"{{"accountId":{account_id},"categoryId":999999,"amount":5,"description":""}}"#);
    let account_reply = app
        .post("/api/transactions", &token, &unknown_account)
        .await;
    let category_reply = app
        .post("/api/transactions", &token, &unknown_category)
        .await;

    assert_eq!(account_reply.status, StatusCode::NOT_FOUND);
    assert_eq!(category_reply.status, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn negative_or_zero_amount_is_rejected(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account_id = app.create_account(&token, "Main", "CHECKING", "0.00").await;
    let food = app.create_category(&token, "Food", "EXPENSE").await;

    let negative =
        format!(r#"{{"accountId":{account_id},"categoryId":{food},"amount":-5,"description":""}}"#);
    let zero =
        format!(r#"{{"accountId":{account_id},"categoryId":{food},"amount":0,"description":""}}"#);
    let negative_reply = app.post("/api/transactions", &token, &negative).await;
    let zero_reply = app.post("/api/transactions", &token, &zero).await;

    assert_eq!(negative_reply.status, StatusCode::BAD_REQUEST);
    assert!(common::not_empty(&negative_reply.body["errors"]["amount"]));
    assert_eq!(zero_reply.status, StatusCode::BAD_REQUEST);
}

#[sqlx::test]
async fn out_of_bounds_amounts_get_a_friendly_message(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account_id = app.create_account(&token, "Main", "CHECKING", "0.00").await;
    let food = app.create_category(&token, "Food", "EXPENSE").await;

    let too_precise = format!(
        r#"{{"accountId":{account_id},"categoryId":{food},"amount":100.999,"description":""}}"#
    );
    let too_large = format!(
        r#"{{"accountId":{account_id},"categoryId":{food},"amount":999999999999999999,"description":""}}"#
    );
    let precise_reply = app.post("/api/transactions", &token, &too_precise).await;
    let large_reply = app.post("/api/transactions", &token, &too_large).await;

    assert_eq!(precise_reply.status, StatusCode::BAD_REQUEST);
    assert_eq!(
        precise_reply.body["errors"]["amount"],
        "must be at most 17 digits with up to 2 decimal places"
    );
    assert_eq!(large_reply.status, StatusCode::BAD_REQUEST);
    assert_eq!(
        large_reply.body["errors"]["amount"],
        "must be at most 17 digits with up to 2 decimal places"
    );
}

#[sqlx::test]
async fn users_cannot_use_each_others_accounts_or_transactions(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token_a = app.signup().await;
    let token_b = app.signup().await;
    let account_a = app.create_account(&token_a, "A", "CHECKING", "0.00").await;
    let category_a = app.create_category(&token_a, "ACat", "EXPENSE").await;
    let tx_a = app
        .create_transaction(&token_a, account_a, category_a, "5.00", "private")
        .await;
    let account_b = app.create_account(&token_b, "B", "CHECKING", "0.00").await;

    let create_body = format!(
        r#"{{"accountId":{account_a},"categoryId":{category_a},"amount":5,"description":""}}"#
    );
    let update_body = format!(
        r#"{{"accountId":{account_b},"categoryId":{category_a},"amount":1,"description":""}}"#
    );
    let created = app.post("/api/transactions", &token_b, &create_body).await;
    let listed = app.get("/api/transactions", &token_b).await;
    let updated = app
        .put(&format!("/api/transactions/{tx_a}"), &token_b, &update_body)
        .await;
    let deleted = app
        .delete(&format!("/api/transactions/{tx_a}"), &token_b)
        .await;

    assert_eq!(created.status, StatusCode::NOT_FOUND);
    assert_eq!(listed.items().len(), 0);
    assert_eq!(updated.status, StatusCode::NOT_FOUND);
    assert_eq!(deleted.status, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn sum_amount_respects_type_and_owner(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let marc = seed_entries(&app).await;

    let reply = app.get("/api/dashboard", &marc).await;

    assert_eq!(common::number(&reply.body["totalExpenses"]), 430.00);
    assert_eq!(common::number(&reply.body["totalIncome"]), 1000.00);
}

#[sqlx::test]
async fn sum_amount_returns_null_when_there_are_no_entries(pool: PgPool) {
    let app = TestApp::new(pool).await;
    seed_entries(&app).await;
    let empty: i64 = sqlx::query_scalar(
        "insert into app_user (email, display_name, password_hash) \
         values ('empty@test.dev', 'Empty', 'hash') returning id",
    )
    .fetch_one(&app.pool)
    .await
    .expect("insert the user");

    let total: Option<Decimal> =
        sqlx::query_scalar("select sum(amount) from tx where user_id = $1 and type = 'EXPENSE'")
            .bind(empty)
            .fetch_one(&app.pool)
            .await
            .expect("sum the entries");

    assert_eq!(total, None);
}

#[sqlx::test]
async fn totals_by_category_groups_and_sorts_descending(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let marc = seed_entries(&app).await;

    let reply = app.get("/api/dashboard", &marc).await;

    let totals = &reply.body["expenseByCategory"];
    assert_eq!(common::len(totals), 2);
    assert_eq!(totals[0]["category"], "Groceries");
    assert_eq!(totals[1]["category"], "Dining");
    assert_eq!(common::number(&totals[0]["total"]), 350.00);
    assert_eq!(common::number(&totals[1]["total"]), 80.00);
}

#[sqlx::test]
async fn list_is_sorted_newest_first_and_scoped_to_owner(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let marc = seed_entries(&app).await;

    let reply = app.get("/api/transactions", &marc).await;

    let entries = reply.items();
    assert_eq!(entries.len(), 4);
    assert_eq!(entries[0]["categoryName"], "Dining");
    assert_eq!(entries[entries.len() - 1]["categoryName"], "Salary");
}

#[sqlx::test]
async fn create_derives_type_from_category_and_leaves_balance_alone(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account = app
        .create_account(&token, "Main", "CHECKING", "100.00")
        .await;
    let income = category_id(&app, &token, "Salary").await;

    let body = format!(
        r#"{{"accountId":{account},"categoryId":{income},"amount":50.00,"description":"note"}}"#
    );
    let reply = app.post("/api/transactions", &token, &body).await;

    assert_eq!(reply.status, StatusCode::CREATED);
    assert_eq!(reply.body["type"], "INCOME");
    assert_eq!(balance(&app, &token, account).await, 100.00);
}

#[sqlx::test]
async fn create_with_unknown_account_throws_not_found(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let category = category_id(&app, &token, "Salary").await;

    let body = format!(
        r#"{{"accountId":999999,"categoryId":{category},"amount":1,"description":"note"}}"#
    );
    let reply = app.post("/api/transactions", &token, &body).await;

    assert_eq!(reply.status, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn delete_leaves_balance_alone(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account = app
        .create_account(&token, "Main", "CHECKING", "100.00")
        .await;
    let expense = app.create_category(&token, "Food", "EXPENSE").await;
    let tx = app
        .create_transaction(&token, account, expense, "25.00", "x")
        .await;

    let reply = app.delete(&format!("/api/transactions/{tx}"), &token).await;

    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    assert_eq!(balance(&app, &token, account).await, 100.00);
}

#[sqlx::test]
async fn update_moves_the_entry_and_retypes_by_category_without_touching_balances(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account = app
        .create_account(&token, "Main", "CHECKING", "100.00")
        .await;
    let other = app
        .create_account(&token, "Other", "SAVINGS", "200.00")
        .await;
    let expense = app.create_category(&token, "Food", "EXPENSE").await;
    let income = category_id(&app, &token, "Salary").await;
    let tx = app
        .create_transaction(&token, account, expense, "40.00", "x")
        .await;

    let body = format!(
        r#"{{"accountId":{other},"categoryId":{income},"amount":15.00,"description":"note"}}"#
    );
    let reply = app
        .put(&format!("/api/transactions/{tx}"), &token, &body)
        .await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body["type"], "INCOME");
    assert_eq!(common::number(&reply.body["amount"]), 15.00);
    assert_eq!(balance(&app, &token, account).await, 100.00);
    assert_eq!(balance(&app, &token, other).await, 200.00);
}
