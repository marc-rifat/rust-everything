use sea_orm::{
    ActiveModelTrait, ActiveValue::Set, ActiveValue::Unchanged, ColumnTrait, ConnectionTrait,
    DbErr, EntityTrait, QueryFilter, QueryOrder,
};

use super::dto::TargetDto;
use crate::entities::savings_target;

pub async fn list<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
) -> Result<Vec<savings_target::Model>, DbErr> {
    savings_target::Entity::find()
        .filter(savings_target::Column::UserId.eq(user_id))
        .order_by_asc(savings_target::Column::Id)
        .all(db)
        .await
}

pub async fn find<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    id: i64,
) -> Result<Option<savings_target::Model>, DbErr> {
    savings_target::Entity::find_by_id(id)
        .filter(savings_target::Column::UserId.eq(user_id))
        .one(db)
        .await
}

pub async fn insert<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    target: &TargetDto,
) -> Result<i64, DbErr> {
    let target = savings_target::ActiveModel {
        user_id: Set(user_id),
        name: Set(target.name.clone()),
        kind: Set(target.kind),
        amount: Set(target.amount.clone()),
        interest_rate: Set(target.interest_rate.clone()),
        monthly_payment: Set(target.monthly_payment.clone()),
        savings_apy: Set(target.savings_apy.clone()),
        ..Default::default()
    };
    let inserted = savings_target::Entity::insert(target).exec(db).await?;
    Ok(inserted.last_insert_id)
}

pub async fn update<C: ConnectionTrait>(db: &C, target: &TargetDto) -> Result<(), DbErr> {
    savings_target::ActiveModel {
        id: Unchanged(target.id),
        name: Set(target.name.clone()),
        kind: Set(target.kind),
        amount: Set(target.amount.clone()),
        interest_rate: Set(target.interest_rate.clone()),
        monthly_payment: Set(target.monthly_payment.clone()),
        savings_apy: Set(target.savings_apy.clone()),
        ..Default::default()
    }
    .update(db)
    .await?;
    Ok(())
}

pub async fn delete<C: ConnectionTrait>(db: &C, id: i64) -> Result<(), DbErr> {
    savings_target::Entity::delete_by_id(id).exec(db).await?;
    Ok(())
}
