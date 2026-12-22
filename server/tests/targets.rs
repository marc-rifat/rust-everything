mod common;

use axum::http::StatusCode;
use common::TestApp;
use serde_json::Value;
use sqlx::PgPool;

#[sqlx::test]
async fn starts_with_no_targets(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let reply = app.get("/api/targets", &token).await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.items().len(), 0);
}

#[sqlx::test]
async fn creates_multiple_targets_of_both_types(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let savings = app
        .post(
            "/api/targets",
            &token,
            r#"{"name":"Emergency fund","type":"SAVINGS","amount":250000}"#,
        )
        .await;
    let loan = app
        .post(
            "/api/targets",
            &token,
            r#"{"name":"Pay off mortgage","type":"LOAN_PAYOFF","amount":420000,"interestRate":5.875,"monthlyPayment":3287.97,"savingsApy":3}"#,
        )
        .await;
    let listed = app.get("/api/targets", &token).await;

    assert_eq!(savings.status, StatusCode::CREATED);
    assert_eq!(savings.body["type"], "SAVINGS");
    assert_eq!(savings.body.get("interestRate"), Some(&Value::Null));
    assert_eq!(loan.status, StatusCode::CREATED);
    assert_eq!(common::number(&loan.body["interestRate"]), 5.875);
    assert_eq!(common::number(&loan.body["monthlyPayment"]), 3287.97);
    assert_eq!(common::number(&loan.body["savingsApy"]), 3.0);
    assert_eq!(listed.items().len(), 2);
    assert_eq!(listed.body[0]["name"], "Emergency fund");
    assert_eq!(listed.body[1]["name"], "Pay off mortgage");
}

#[sqlx::test]
async fn loan_target_requires_rate_and_payment(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let without_either = app
        .post(
            "/api/targets",
            &token,
            r#"{"name":"Car loan","type":"LOAN_PAYOFF","amount":30000}"#,
        )
        .await;
    let without_payment = app
        .post(
            "/api/targets",
            &token,
            r#"{"name":"Car loan","type":"LOAN_PAYOFF","amount":30000,"interestRate":7.1}"#,
        )
        .await;

    assert_eq!(without_either.status, StatusCode::BAD_REQUEST);
    assert_eq!(without_payment.status, StatusCode::BAD_REQUEST);
}

#[sqlx::test]
async fn savings_target_drops_loan_fields(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let reply = app
        .post(
            "/api/targets",
            &token,
            r#"{"name":"Fund","type":"SAVINGS","amount":1000,"interestRate":5,"monthlyPayment":100,"savingsApy":4.35}"#,
        )
        .await;

    assert_eq!(reply.status, StatusCode::CREATED);
    assert_eq!(reply.body.get("interestRate"), Some(&Value::Null));
    assert_eq!(reply.body.get("monthlyPayment"), Some(&Value::Null));
    assert_eq!(common::number(&reply.body["savingsApy"]), 4.35);
}

#[sqlx::test]
async fn updates_and_deletes_a_target(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let id = app
        .post(
            "/api/targets",
            &token,
            r#"{"name":"Fund","type":"SAVINGS","amount":1000}"#,
        )
        .await
        .id();

    let updated = app
        .put(
            &format!("/api/targets/{id}"),
            &token,
            r#"{"name":"Bigger fund","type":"SAVINGS","amount":2000}"#,
        )
        .await;
    let deleted = app.delete(&format!("/api/targets/{id}"), &token).await;
    let listed = app.get("/api/targets", &token).await;

    assert_eq!(updated.status, StatusCode::OK);
    assert_eq!(updated.body["name"], "Bigger fund");
    assert_eq!(common::number(&updated.body["amount"]), 2000.0);
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert_eq!(listed.items().len(), 0);
}

#[sqlx::test]
async fn rejects_invalid_amounts(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;

    let zero_amount = app
        .post(
            "/api/targets",
            &token,
            r#"{"name":"Fund","type":"SAVINGS","amount":0}"#,
        )
        .await;
    let blank_name = app
        .post(
            "/api/targets",
            &token,
            r#"{"name":"","type":"SAVINGS","amount":100}"#,
        )
        .await;

    assert_eq!(zero_amount.status, StatusCode::BAD_REQUEST);
    assert_eq!(blank_name.status, StatusCode::BAD_REQUEST);
}

#[sqlx::test]
async fn audits_loan_rates_without_trailing_zeros(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let id = app
        .post(
            "/api/targets",
            &token,
            r#"{"name":"Car","type":"LOAN_PAYOFF","amount":20000,"interestRate":20,"monthlyPayment":100}"#,
        )
        .await
        .id();
    let updated = app
        .put(
            &format!("/api/targets/{id}"),
            &token,
            r#"{"name":"Car","type":"LOAN_PAYOFF","amount":20000,"interestRate":25,"monthlyPayment":100}"#,
        )
        .await;
    assert_eq!(updated.status, StatusCode::OK);
    let deleted = app.delete(&format!("/api/targets/{id}"), &token).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);

    let reply = app.get("/api/activity", &token).await;

    let items = &reply.body["items"];
    assert!(common::text(&items[0]["details"]).contains("· 25%"));
    assert!(common::text(&items[1]["details"]).contains("rate 20 → 25"));
    assert!(common::text(&items[2]["details"]).contains("· 20%"));
    assert!(common::text(&items[2]["details"]).contains("20000.00"));
    assert!(common::text(&items[2]["details"]).contains("100.00/mo"));
}

#[sqlx::test]
async fn targets_are_scoped_to_user(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token_a = app.signup().await;
    let token_b = app.signup().await;
    let id = app
        .post(
            "/api/targets",
            &token_a,
            r#"{"name":"Private","type":"SAVINGS","amount":100}"#,
        )
        .await
        .id();

    let listed = app.get("/api/targets", &token_b).await;
    let deleted = app.delete(&format!("/api/targets/{id}"), &token_b).await;

    assert_eq!(listed.items().len(), 0);
    assert_eq!(deleted.status, StatusCode::NOT_FOUND);
}
