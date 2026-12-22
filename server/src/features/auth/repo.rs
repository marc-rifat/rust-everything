use chrono::{DateTime, Utc};
use sea_orm::sea_query::{Expr, ExprTrait, Func};
use sea_orm::{
    ActiveModelTrait, ActiveValue::Set, ActiveValue::Unchanged, ColumnTrait, ConnectionTrait,
    DbErr, EntityTrait, QueryFilter, QuerySelect, QueryTrait,
};

use crate::entities::{
    account, account_label, app_user, audit_log, auth_token, category, currency, label,
    savings_snapshot, savings_target, transaction,
};

pub async fn find_user<C: ConnectionTrait>(
    db: &C,
    id: i64,
) -> Result<Option<app_user::Model>, DbErr> {
    app_user::Entity::find_by_id(id).one(db).await
}

pub async fn find_user_by_email<C: ConnectionTrait>(
    db: &C,
    email: &str,
) -> Result<Option<app_user::Model>, DbErr> {
    app_user::Entity::find()
        .filter(
            Expr::from(Func::upper(Expr::col(app_user::Column::Email)))
                .eq(Func::upper(Expr::value(email))),
        )
        .one(db)
        .await
}

pub async fn insert_user<C: ConnectionTrait>(
    db: &C,
    email: &str,
    display_name: &str,
    password_hash: &str,
) -> Result<i64, DbErr> {
    let user = app_user::ActiveModel {
        email: Set(email.to_owned()),
        display_name: Set(display_name.to_owned()),
        password_hash: Set(password_hash.to_owned()),
        ..Default::default()
    };
    let inserted = app_user::Entity::insert(user).exec(db).await?;
    Ok(inserted.last_insert_id)
}

pub async fn set_password_hash<C: ConnectionTrait>(
    db: &C,
    id: i64,
    password_hash: &str,
) -> Result<(), DbErr> {
    app_user::ActiveModel {
        id: Unchanged(id),
        password_hash: Set(password_hash.to_owned()),
        ..Default::default()
    }
    .update(db)
    .await?;
    Ok(())
}

pub async fn set_deleted_at<C: ConnectionTrait>(
    db: &C,
    id: i64,
    deleted_at: Option<DateTime<Utc>>,
) -> Result<(), DbErr> {
    app_user::ActiveModel {
        id: Unchanged(id),
        deleted_at: Set(deleted_at),
        ..Default::default()
    }
    .update(db)
    .await?;
    Ok(())
}

pub async fn expired_user_ids<C: ConnectionTrait>(
    db: &C,
    deleted_before: DateTime<Utc>,
) -> Result<Vec<i64>, DbErr> {
    app_user::Entity::find()
        .select_only()
        .column(app_user::Column::Id)
        .filter(app_user::Column::DeletedAt.lt(deleted_before))
        .into_tuple()
        .all(db)
        .await
}

pub async fn insert_token<C: ConnectionTrait>(
    db: &C,
    token: &str,
    user_id: i64,
    created_at: DateTime<Utc>,
) -> Result<(), DbErr> {
    let token = auth_token::ActiveModel {
        token: Set(token.to_owned()),
        user_id: Set(user_id),
        created_at: Set(created_at),
    };
    auth_token::Entity::insert(token)
        .exec_without_returning(db)
        .await?;
    Ok(())
}

pub async fn user_id_for_token<C: ConnectionTrait>(
    db: &C,
    token: &str,
) -> Result<Option<i64>, DbErr> {
    auth_token::Entity::find_by_id(token)
        .select_only()
        .column(auth_token::Column::UserId)
        .into_tuple()
        .one(db)
        .await
}

pub async fn delete_token<C: ConnectionTrait>(db: &C, token: &str) -> Result<Option<i64>, DbErr> {
    let deleted = auth_token::Entity::delete_by_id(token)
        .exec_with_returning(db)
        .await?;
    Ok(deleted.map(|token| token.user_id))
}

pub async fn delete_tokens_of<C: ConnectionTrait>(db: &C, user_id: i64) -> Result<(), DbErr> {
    auth_token::Entity::delete_many()
        .filter(auth_token::Column::UserId.eq(user_id))
        .exec(db)
        .await?;
    Ok(())
}

pub async fn delete_user_and_data<C: ConnectionTrait>(db: &C, user_id: i64) -> Result<(), DbErr> {
    let accounts_of_user = account::Entity::find()
        .select_only()
        .column(account::Column::Id)
        .filter(account::Column::UserId.eq(user_id))
        .into_query();

    transaction::Entity::delete_many()
        .filter(transaction::Column::UserId.eq(user_id))
        .exec(db)
        .await?;
    account_label::Entity::delete_many()
        .filter(account_label::Column::AccountId.in_subquery(accounts_of_user))
        .exec(db)
        .await?;
    account::Entity::delete_many()
        .filter(account::Column::UserId.eq(user_id))
        .exec(db)
        .await?;
    label::Entity::delete_many()
        .filter(label::Column::UserId.eq(user_id))
        .exec(db)
        .await?;
    category::Entity::delete_many()
        .filter(category::Column::UserId.eq(user_id))
        .exec(db)
        .await?;
    currency::Entity::delete_many()
        .filter(currency::Column::UserId.eq(user_id))
        .exec(db)
        .await?;
    savings_target::Entity::delete_many()
        .filter(savings_target::Column::UserId.eq(user_id))
        .exec(db)
        .await?;
    savings_snapshot::Entity::delete_many()
        .filter(savings_snapshot::Column::UserId.eq(user_id))
        .exec(db)
        .await?;
    audit_log::Entity::delete_many()
        .filter(audit_log::Column::UserId.eq(user_id))
        .exec(db)
        .await?;
    delete_tokens_of(db, user_id).await?;
    app_user::Entity::delete_by_id(user_id).exec(db).await?;
    Ok(())
}
