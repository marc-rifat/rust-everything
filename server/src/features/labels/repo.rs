use sea_orm::{
    ActiveModelTrait, ActiveValue::Set, ActiveValue::Unchanged, ColumnTrait, ConnectionTrait,
    DbErr, EntityTrait, QueryFilter, QueryOrder,
};

use crate::entities::{account_label, label};

pub async fn list<C: ConnectionTrait>(db: &C, user_id: i64) -> Result<Vec<label::Model>, DbErr> {
    label::Entity::find()
        .filter(label::Column::UserId.eq(user_id))
        .order_by_asc(label::Column::Name)
        .all(db)
        .await
}

pub async fn find<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    id: i64,
) -> Result<Option<label::Model>, DbErr> {
    label::Entity::find_by_id(id)
        .filter(label::Column::UserId.eq(user_id))
        .one(db)
        .await
}

pub async fn find_many<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    ids: &[i64],
) -> Result<Vec<label::Model>, DbErr> {
    label::Entity::find()
        .filter(label::Column::UserId.eq(user_id))
        .filter(label::Column::Id.is_in(ids.iter().copied()))
        .all(db)
        .await
}

pub async fn insert<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    name: &str,
    color: &str,
) -> Result<i64, DbErr> {
    let label = label::ActiveModel {
        user_id: Set(user_id),
        name: Set(name.to_owned()),
        color: Set(color.to_owned()),
        ..Default::default()
    };
    let inserted = label::Entity::insert(label).exec(db).await?;
    Ok(inserted.last_insert_id)
}

pub async fn update<C: ConnectionTrait>(
    db: &C,
    id: i64,
    name: &str,
    color: &str,
) -> Result<(), DbErr> {
    label::ActiveModel {
        id: Unchanged(id),
        name: Set(name.to_owned()),
        color: Set(color.to_owned()),
        ..Default::default()
    }
    .update(db)
    .await?;
    Ok(())
}

pub async fn unassign_from_accounts<C: ConnectionTrait>(db: &C, id: i64) -> Result<(), DbErr> {
    account_label::Entity::delete_many()
        .filter(account_label::Column::LabelId.eq(id))
        .exec(db)
        .await?;
    Ok(())
}

pub async fn delete<C: ConnectionTrait>(db: &C, id: i64) -> Result<(), DbErr> {
    label::Entity::delete_by_id(id).exec(db).await?;
    Ok(())
}
