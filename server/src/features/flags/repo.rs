use sea_orm::sea_query::Expr;
use sea_orm::{
    ActiveValue::Set, ColumnTrait, ConnectionTrait, DbErr, EntityTrait, QueryFilter, QuerySelect,
};

use crate::entities::feature_flag;

pub async fn list<C: ConnectionTrait>(db: &C) -> Result<Vec<feature_flag::Model>, DbErr> {
    feature_flag::Entity::find().all(db).await
}

pub async fn find<C: ConnectionTrait>(
    db: &C,
    name: &str,
) -> Result<Option<feature_flag::Model>, DbErr> {
    feature_flag::Entity::find()
        .filter(feature_flag::Column::Name.eq(name))
        .one(db)
        .await
}

pub async fn disabled_names<C: ConnectionTrait>(db: &C) -> Result<Vec<String>, DbErr> {
    feature_flag::Entity::find()
        .select_only()
        .column(feature_flag::Column::Name)
        .filter(feature_flag::Column::Enabled.eq(false))
        .into_tuple()
        .all(db)
        .await
}

pub async fn insert<C: ConnectionTrait>(db: &C, name: &str, enabled: bool) -> Result<(), DbErr> {
    let flag = feature_flag::ActiveModel {
        name: Set(name.to_owned()),
        enabled: Set(enabled),
        ..Default::default()
    };
    feature_flag::Entity::insert(flag)
        .exec_without_returning(db)
        .await?;
    Ok(())
}

pub async fn set_enabled<C: ConnectionTrait>(
    db: &C,
    name: &str,
    enabled: bool,
) -> Result<Option<feature_flag::Model>, DbErr> {
    let updated = feature_flag::Entity::update_many()
        .col_expr(feature_flag::Column::Enabled, Expr::value(enabled))
        .filter(feature_flag::Column::Name.eq(name))
        .exec_with_returning(db)
        .await?;
    Ok(updated.into_iter().next())
}
