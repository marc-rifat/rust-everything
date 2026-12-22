mod common;

use axum::http::StatusCode;
use common::TestApp;
use sqlx::PgPool;

#[sqlx::test]
async fn records_every_mutation_newest_first(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account = app
        .create_account(&token, "Checking", "CHECKING", "100.00")
        .await;
    let category = app.create_category(&token, "Food", "EXPENSE").await;
    let tx = app
        .create_transaction(&token, account, category, "50.00", "groceries")
        .await;
    let body = format!(
        r#"{{"accountId":{account},"categoryId":{category},"amount":75.00,"description":"groceries"}}"#
    );
    let updated = app
        .put(&format!("/api/transactions/{tx}"), &token, &body)
        .await;
    assert_eq!(updated.status, StatusCode::OK);
    let deleted = app.delete(&format!("/api/transactions/{tx}"), &token).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);

    let reply = app.get("/api/activity", &token).await;

    assert_eq!(reply.status, StatusCode::OK);
    let items = &reply.body["items"];
    assert_eq!(common::len(items), 5);
    assert_eq!(reply.body["totalItems"], 5);
    assert_eq!(reply.body["totalPages"], 1);
    assert_eq!(items[0]["action"], "DELETED");
    assert_eq!(items[0]["entityType"], "ENTRY");
    assert_eq!(items[1]["action"], "UPDATED");
    assert!(common::text(&items[1]["details"]).contains("50.00"));
    assert!(common::text(&items[1]["details"]).contains("75.00"));
    assert_eq!(items[2]["action"], "CREATED");
    assert_eq!(items[4]["entityType"], "ACCOUNT");
    assert!(common::text(&items[4]["details"]).contains("Checking"));
}

#[sqlx::test]
async fn paginates_newest_first(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account = app
        .create_account(&token, "Checking", "CHECKING", "100.00")
        .await;
    for i in 1..=3 {
        let body = format!(
            r#"{{"name":"Checking","type":"CHECKING","balance":{},"currency":"USD","labelIds":[]}}"#,
            100 + i
        );
        let updated = app
            .put(&format!("/api/accounts/{account}"), &token, &body)
            .await;
        assert_eq!(updated.status, StatusCode::OK);
    }

    let first = app.get("/api/activity?page=0&size=3", &token).await;
    let second = app.get("/api/activity?page=1&size=3", &token).await;

    assert_eq!(first.status, StatusCode::OK);
    assert_eq!(common::len(&first.body["items"]), 3);
    assert_eq!(first.body["page"], 0);
    assert_eq!(first.body["totalPages"], 2);
    assert_eq!(first.body["totalItems"], 4);
    assert!(common::text(&first.body["items"][0]["details"]).contains("103"));
    assert_eq!(common::len(&second.body["items"]), 1);
    assert_eq!(second.body["items"][0]["action"], "CREATED");
}

#[sqlx::test]
async fn records_account_balance_changes(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token = app.signup().await;
    let account = app
        .create_account(&token, "Robin", "SAVINGS", "1000.00")
        .await;
    let updated = app
        .put(
            &format!("/api/accounts/{account}"),
            &token,
            r#"{"name":"Robin","type":"SAVINGS","balance":1500.00,"currency":"USD","labelIds":[]}"#,
        )
        .await;
    assert_eq!(updated.status, StatusCode::OK);

    let reply = app.get("/api/activity", &token).await;

    let latest = &reply.body["items"][0];
    assert_eq!(latest["action"], "UPDATED");
    assert!(common::text(&latest["details"]).contains("1000.00"));
    assert!(common::text(&latest["details"]).contains("1500.00"));
}

#[sqlx::test]
async fn records_login_and_logout(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let email = "session@test.dev";
    let signup_token = app.signup_as(email).await;

    let after_signup = app.get("/api/activity", &signup_token).await;
    assert_eq!(after_signup.status, StatusCode::OK);
    assert_eq!(common::len(&after_signup.body["items"]), 0);

    let login = app.login(email, "password123").await;
    assert_eq!(login.status, StatusCode::OK);
    let login_token = common::text(&login.body["token"]);
    let after_login = app.get("/api/activity", login_token).await;
    assert_eq!(common::len(&after_login.body["items"]), 1);
    assert_eq!(after_login.body["items"][0]["action"], "LOGIN");
    assert_eq!(after_login.body["items"][0]["entityType"], "SESSION");
    assert_eq!(after_login.body["items"][0]["details"], "Signed in");

    let logout = app.logout(login_token).await;
    assert_eq!(logout.status, StatusCode::NO_CONTENT);
    let after_logout = app.get("/api/activity", &signup_token).await;
    assert_eq!(common::len(&after_logout.body["items"]), 2);
    assert_eq!(after_logout.body["items"][0]["action"], "LOGOUT");
    assert_eq!(after_logout.body["items"][0]["entityType"], "SESSION");
    assert_eq!(after_logout.body["items"][0]["details"], "Signed out");
    assert_eq!(after_logout.body["items"][1]["action"], "LOGIN");
}

#[sqlx::test]
async fn activity_is_scoped_to_user(pool: PgPool) {
    let app = TestApp::new(pool).await;
    let token_a = app.signup().await;
    let token_b = app.signup().await;
    app.create_account(&token_a, "A", "CHECKING", "0.00").await;

    let reply = app.get("/api/activity", &token_b).await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(common::len(&reply.body["items"]), 0);
    assert_eq!(reply.body["totalItems"], 0);
}
