use sea_orm::sea_query::{Expr, ExprTrait, Func};
use sea_orm::{
    ActiveValue::Set, ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, QueryOrder,
    SelectExt,
};

use crate::entities::{account, currency};

pub async fn list<C: ConnectionTrait>(db: &C, user_id: i64) -> Result<Vec<currency::Model>, DbErr> {
    currency::Entity::find()
        .filter(currency::Column::UserId.eq(user_id))
        .order_by_asc(currency::Column::Code)
        .all(db)
        .await
}

pub async fn find<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    id: i64,
) -> Result<Option<currency::Model>, DbErr> {
    currency::Entity::find_by_id(id)
        .filter(currency::Column::UserId.eq(user_id))
        .one(db)
        .await
}

pub async fn exists<C: ConnectionTrait>(db: &C, user_id: i64, code: &str) -> Result<bool, DbErr> {
    currency::Entity::find()
        .filter(currency::Column::UserId.eq(user_id))
        .filter(
            Expr::from(Func::upper(Expr::col(currency::Column::Code)))
                .eq(Func::upper(Expr::value(code))),
        )
        .exists(db)
        .await
}

pub async fn is_used_by_an_account<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    code: &str,
) -> Result<bool, DbErr> {
    account::Entity::find()
        .filter(account::Column::UserId.eq(user_id))
        .filter(
            Expr::from(Func::upper(Expr::col(account::Column::Currency)))
                .eq(Func::upper(Expr::value(code))),
        )
        .exists(db)
        .await
}

pub async fn insert<C: ConnectionTrait>(db: &C, user_id: i64, code: &str) -> Result<i64, DbErr> {
    let currency = currency::ActiveModel {
        user_id: Set(user_id),
        code: Set(code.to_owned()),
        ..Default::default()
    };
    let inserted = currency::Entity::insert(currency).exec(db).await?;
    Ok(inserted.last_insert_id)
}

pub async fn delete<C: ConnectionTrait>(db: &C, id: i64) -> Result<(), DbErr> {
    currency::Entity::delete_by_id(id).exec(db).await?;
    Ok(())
}
