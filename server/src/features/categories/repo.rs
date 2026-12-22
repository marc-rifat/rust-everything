use sea_orm::sea_query::{Expr, ExprTrait, Func};
use sea_orm::{
    ActiveModelTrait, ActiveValue::Set, ActiveValue::Unchanged, ColumnTrait, ConnectionTrait,
    DbErr, EntityTrait, QueryFilter, QueryOrder, QuerySelect, SelectExt,
};

use crate::domain::model::CategoryType;
use crate::entities::{category, transaction};

pub async fn list<C: ConnectionTrait>(db: &C, user_id: i64) -> Result<Vec<category::Model>, DbErr> {
    category::Entity::find()
        .filter(category::Column::UserId.eq(user_id))
        .order_by_asc(category::Column::Name)
        .all(db)
        .await
}

pub async fn find<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    id: i64,
) -> Result<Option<category::Model>, DbErr> {
    category::Entity::find_by_id(id)
        .filter(category::Column::UserId.eq(user_id))
        .one(db)
        .await
}

pub async fn ids_named<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    kind: CategoryType,
    name: &str,
) -> Result<Vec<i64>, DbErr> {
    category::Entity::find()
        .select_only()
        .column(category::Column::Id)
        .filter(category::Column::UserId.eq(user_id))
        .filter(category::Column::Kind.eq(kind))
        .filter(
            Expr::from(Func::upper(Expr::col(category::Column::Name)))
                .eq(Func::upper(Expr::value(name))),
        )
        .into_tuple()
        .all(db)
        .await
}

pub async fn has_transactions<C: ConnectionTrait>(db: &C, id: i64) -> Result<bool, DbErr> {
    transaction::Entity::find()
        .filter(transaction::Column::CategoryId.eq(id))
        .exists(db)
        .await
}

pub async fn insert<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    name: &str,
    kind: CategoryType,
) -> Result<i64, DbErr> {
    let inserted = category::Entity::insert(new_category(user_id, name, kind))
        .exec(db)
        .await?;
    Ok(inserted.last_insert_id)
}

pub async fn insert_many<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    categories: &[(&str, CategoryType)],
) -> Result<(), DbErr> {
    let categories = categories
        .iter()
        .map(|(name, kind)| new_category(user_id, name, *kind));
    category::Entity::insert_many(categories)
        .exec_without_returning(db)
        .await?;
    Ok(())
}

pub async fn update<C: ConnectionTrait>(
    db: &C,
    id: i64,
    name: &str,
    kind: CategoryType,
) -> Result<(), DbErr> {
    category::ActiveModel {
        id: Unchanged(id),
        name: Set(name.to_owned()),
        kind: Set(kind),
        ..Default::default()
    }
    .update(db)
    .await?;
    Ok(())
}

pub async fn delete<C: ConnectionTrait>(db: &C, id: i64) -> Result<(), DbErr> {
    category::Entity::delete_by_id(id).exec(db).await?;
    Ok(())
}

fn new_category(user_id: i64, name: &str, kind: CategoryType) -> category::ActiveModel {
    category::ActiveModel {
        user_id: Set(user_id),
        name: Set(name.to_owned()),
        kind: Set(kind),
        ..Default::default()
    }
}
