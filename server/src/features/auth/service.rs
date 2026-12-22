use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use chrono::Utc;
use sea_orm::{ConnectionTrait, DatabaseConnection, TransactionTrait};

use super::dto::{AuthResponse, ChangePasswordInput, LoginInput, SignupInput, UserDto};
use super::purge::{GRACE_PERIOD, purge_user};
use super::{password, repo};
use crate::domain::decimal::Decimal;
use crate::domain::model::{AuditAction, CategoryType};
use crate::entities::app_user;
use crate::error::{ApiError, ApiResult};
use crate::features::{accounts, audit, categories, currencies, flags};

const DEFAULT_CATEGORIES: [(&str, CategoryType); 11] = [
    ("Salary", CategoryType::Income),
    ("Freelance", CategoryType::Income),
    ("Investments", CategoryType::Income),
    ("Rent", CategoryType::Expense),
    ("Groceries", CategoryType::Expense),
    ("Dining Out", CategoryType::Expense),
    ("Transport", CategoryType::Expense),
    ("Utilities", CategoryType::Expense),
    ("Entertainment", CategoryType::Expense),
    ("Health", CategoryType::Expense),
    ("Subscriptions", CategoryType::Expense),
];
const DEFAULT_CURRENCY: &str = "USD";
const INVALID_CREDENTIALS: &str = "Invalid email or password";
const USER: &str = "USER";
const SESSION: &str = "SESSION";

pub async fn signup(db: &DatabaseConnection, input: SignupInput) -> ApiResult<AuthResponse> {
    flags::require(
        db,
        flags::ACCOUNT_SIGNUP,
        "Account sign-up is currently disabled.",
    )
    .await?;

    if let Some(existing) = repo::find_user_by_email(db, &input.email).await? {
        match existing.deleted_at {
            None => {
                return Err(ApiError::conflict(
                    "An account with this email already exists",
                ));
            }
            Some(deleted_at) if Utc::now() < deleted_at + GRACE_PERIOD => {
                return Err(ApiError::conflict(
                    "An account with this email is pending deletion — sign in to restore it.",
                ));
            }
            Some(_) => purge_user(db, existing.id).await?,
        }
    }

    let password_hash = password::hash(input.password).await?;
    let tx = db.begin().await?;
    let id = repo::insert_user(&tx, &input.email, &input.display_name, &password_hash).await?;
    categories::repo::insert_many(&tx, id, &DEFAULT_CATEGORIES).await?;
    currencies::repo::insert(&tx, id, DEFAULT_CURRENCY).await?;
    accounts::repo::insert_snapshot(&tx, id, Utc::now(), &Decimal::zero()).await?;
    let token = issue_token(&tx, id).await?;
    tx.commit().await?;

    Ok(AuthResponse {
        token,
        user: UserDto {
            id,
            email: input.email,
            display_name: input.display_name,
        },
        restored: false,
    })
}

pub async fn login(db: &DatabaseConnection, input: LoginInput) -> ApiResult<AuthResponse> {
    let invalid_credentials = || ApiError::unauthorized(INVALID_CREDENTIALS);
    let user = repo::find_user_by_email(db, &input.email)
        .await?
        .ok_or_else(invalid_credentials)?;

    if user
        .deleted_at
        .is_some_and(|deleted_at| Utc::now() > deleted_at + GRACE_PERIOD)
    {
        purge_user(db, user.id).await?;
        return Err(invalid_credentials());
    }
    if !password::matches(input.password, user.password_hash.clone()).await? {
        return Err(invalid_credentials());
    }

    let tx = db.begin().await?;
    let restored = user.deleted_at.is_some();
    if restored {
        repo::set_deleted_at(&tx, user.id, None).await?;
        audit::record(
            &tx,
            user.id,
            AuditAction::Updated,
            USER,
            user.id,
            "Account restored",
        )
        .await?;
    }
    audit::record(
        &tx,
        user.id,
        AuditAction::Login,
        SESSION,
        user.id,
        "Signed in",
    )
    .await?;
    let token = issue_token(&tx, user.id).await?;
    tx.commit().await?;

    Ok(AuthResponse {
        token,
        user: user.into(),
        restored,
    })
}

pub async fn logout(db: &DatabaseConnection, token: Option<&str>) -> ApiResult<()> {
    let Some(token) = token else {
        return Ok(());
    };
    let tx = db.begin().await?;
    if let Some(user_id) = repo::delete_token(&tx, token).await? {
        audit::record(
            &tx,
            user_id,
            AuditAction::Logout,
            SESSION,
            user_id,
            "Signed out",
        )
        .await?;
    }
    tx.commit().await?;
    Ok(())
}

pub async fn me(db: &DatabaseConnection, user_id: i64) -> ApiResult<UserDto> {
    known_user(db, user_id).await.map(UserDto::from)
}

pub async fn change_password(
    db: &DatabaseConnection,
    user_id: i64,
    input: ChangePasswordInput,
) -> ApiResult<()> {
    flags::require(
        db,
        flags::PASSWORD_CHANGE,
        "Password change is currently disabled.",
    )
    .await?;
    let user = known_user(db, user_id).await?;
    if !password::matches(input.current_password, user.password_hash).await? {
        return Err(ApiError::bad_request("Current password is incorrect"));
    }
    let password_hash = password::hash(input.new_password).await?;

    let tx = db.begin().await?;
    repo::set_password_hash(&tx, user_id, &password_hash).await?;
    audit::record(
        &tx,
        user_id,
        AuditAction::Updated,
        USER,
        user_id,
        "Changed password",
    )
    .await?;
    tx.commit().await?;
    Ok(())
}

pub async fn delete_account(
    db: &DatabaseConnection,
    user_id: i64,
    password: String,
) -> ApiResult<()> {
    flags::require(
        db,
        flags::ACCOUNT_DELETION,
        "Account deletion is currently disabled.",
    )
    .await?;
    let user = known_user(db, user_id).await?;
    if !password::matches(password, user.password_hash).await? {
        return Err(ApiError::bad_request("Password is incorrect"));
    }

    let tx = db.begin().await?;
    audit::record(
        &tx,
        user_id,
        AuditAction::Updated,
        USER,
        user_id,
        "Scheduled account for deletion",
    )
    .await?;
    repo::set_deleted_at(&tx, user_id, Some(Utc::now())).await?;
    repo::delete_tokens_of(&tx, user_id).await?;
    tx.commit().await?;
    Ok(())
}

async fn known_user(db: &DatabaseConnection, user_id: i64) -> ApiResult<app_user::Model> {
    repo::find_user(db, user_id)
        .await?
        .ok_or_else(|| ApiError::unauthorized("Unknown user"))
}

async fn issue_token<C: ConnectionTrait>(db: &C, user_id: i64) -> ApiResult<String> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes)
        .map_err(|error| ApiError::Internal(format!("random source failed: {error}")))?;
    let token = URL_SAFE_NO_PAD.encode(bytes);
    repo::insert_token(db, &token, user_id, Utc::now()).await?;
    Ok(token)
}
