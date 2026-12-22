mod common;

use axum::http::StatusCode;
use common::TestApp;
use sqlx::PgPool;

#[sqlx::test]
async fn summarizes_fixed_entries_and_balances(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let checking = app
        .create_account(&token, "Checking", "CHECKING", "1000.00")
        .await;
    app.create_account(&token, "Savings", "SAVINGS", "2000.00")
        .await;
    let salary = app.create_category(&token, "Pay", "INCOME").await;
    let rent = app.create_category(&token, "Housing", "EXPENSE").await;
    let food = app.create_category(&token, "Food", "EXPENSE").await;
    app.create_transaction(&token, checking, salary, "3000.00", "salary")
        .await;
    app.create_transaction(&token, checking, rent, "1200.00", "rent")
        .await;
    app.create_transaction(&token, checking, food, "300.00", "groceries")
        .await;
    app.create_transaction(&token, checking, food, "100.00", "more food")
        .await;

    let reply = app.get("/api/dashboard", &token).await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(common::number(&reply.body["totalIncome"]), 3000.00);
    assert_eq!(common::number(&reply.body["totalExpenses"]), 1600.00);
    assert_eq!(common::number(&reply.body["netSavings"]), 1400.00);
    assert_eq!(common::number(&reply.body["totalSavings"]), 3000.00);
    let expenses = &reply.body["expenseByCategory"];
    assert_eq!(common::len(expenses), 2);
    assert_eq!(expenses[0]["category"], "Housing");
    assert_eq!(common::number(&expenses[0]["total"]), 1200.00);
    assert_eq!(expenses[1]["category"], "Food");
    assert_eq!(common::number(&expenses[1]["total"]), 400.00);
    let income = &reply.body["incomeByCategory"];
    assert_eq!(common::len(income), 1);
    assert_eq!(income[0]["category"], "Pay");
}

#[sqlx::test]
async fn new_user_gets_zeros(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let reply = app.get("/api/dashboard", &token).await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(common::number(&reply.body["totalIncome"]), 0.0);
    assert_eq!(common::number(&reply.body["totalExpenses"]), 0.0);
    assert_eq!(common::number(&reply.body["netSavings"]), 0.0);
    assert_eq!(common::number(&reply.body["totalSavings"]), 0.0);
    assert_eq!(common::len(&reply.body["expenseByCategory"]), 0);
    assert_eq!(common::len(&reply.body["incomeByCategory"]), 0);
}

#[sqlx::test]
async fn dashboard_is_scoped_to_user(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token_a = app.signup().await;
    let token_b = app.signup().await;
    let account_a = app
        .create_account(&token_a, "A", "CHECKING", "500.00")
        .await;
    let salary_a = app.create_category(&token_a, "PayA", "INCOME").await;
    app.create_transaction(&token_a, account_a, salary_a, "100.00", "a-only")
        .await;

    let reply = app.get("/api/dashboard", &token_b).await;

    assert_eq!(common::number(&reply.body["totalIncome"]), 0.0);
    assert_eq!(common::number(&reply.body["totalSavings"]), 0.0);
}

#[sqlx::test]
async fn computes_net_savings_from_fixed_totals(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account = app
        .create_account(&token, "Main", "CHECKING", "999.99")
        .await;
    let income = app.create_category(&token, "Pay", "INCOME").await;
    let expense = app.create_category(&token, "Food", "EXPENSE").await;
    app.create_transaction(&token, account, income, "500.00", "income")
        .await;
    app.create_transaction(&token, account, expense, "120.00", "expense")
        .await;

    let reply = app.get("/api/dashboard", &token).await;

    assert_eq!(common::number(&reply.body["netSavings"]), 380.00);
    assert_eq!(common::number(&reply.body["totalSavings"]), 999.99);
}

#[sqlx::test]
async fn null_sums_become_zero(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let reply = app.get("/api/dashboard", &token).await;

    assert_eq!(common::number(&reply.body["totalIncome"]), 0.0);
    assert_eq!(common::number(&reply.body["totalExpenses"]), 0.0);
    assert_eq!(common::number(&reply.body["netSavings"]), 0.0);
    assert_eq!(common::number(&reply.body["totalSavings"]), 0.0);
}

#[sqlx::test]
async fn reset_clears_history_and_reseeds_with_current_total(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    app.create_account(&token, "Savings", "SAVINGS", "207216.67")
        .await;

    let reset = app
        .post("/api/dashboard/savings-history/reset", &token, "{}")
        .await;

    assert_eq!(reset.status, StatusCode::NO_CONTENT);
    let history = app.get("/api/dashboard/savings-history", &token).await;
    assert_eq!(history.items().len(), 1);
    assert_eq!(common::number(&history.body[0]["total"]), 207216.67);
}

#[sqlx::test]
async fn reset_seeds_zero_when_no_balances(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let reset = app
        .post("/api/dashboard/savings-history/reset", &token, "{}")
        .await;

    assert_eq!(reset.status, StatusCode::NO_CONTENT);
    let history = app.get("/api/dashboard/savings-history", &token).await;
    assert_eq!(history.items().len(), 1);
    assert_eq!(common::number(&history.body[0]["total"]), 0.0);
}
