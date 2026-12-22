use sea_orm::{
    ColumnTrait, ConnectionTrait, DbErr, EntityTrait, JoinType, Order, QueryFilter, QueryOrder,
    QuerySelect, RelationTrait,
};

use super::dto::{CategoryTotal, LabelTotal};
use crate::domain::decimal::Decimal;
use crate::domain::model::CategoryType;
use crate::entities::{account, account_label, category, label, savings_snapshot, transaction};

pub async fn total_amount<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    kind: CategoryType,
) -> Result<Option<Decimal>, DbErr> {
    let total: Option<Option<Decimal>> = transaction::Entity::find()
        .select_only()
        .column_as(transaction::Column::Amount.sum(), "total")
        .filter(transaction::Column::UserId.eq(user_id))
        .filter(transaction::Column::Kind.eq(kind))
        .into_tuple()
        .one(db)
        .await?;
    Ok(total.flatten())
}

pub async fn totals_by_category<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    kind: CategoryType,
) -> Result<Vec<CategoryTotal>, DbErr> {
    transaction::Entity::find()
        .select_only()
        .column_as(category::Column::Name, "category")
        .column_as(transaction::Column::Amount.sum(), "total")
        .join(JoinType::InnerJoin, transaction::Relation::Category.def())
        .filter(transaction::Column::UserId.eq(user_id))
        .filter(transaction::Column::Kind.eq(kind))
        .group_by(category::Column::Name)
        .order_by(transaction::Column::Amount.sum(), Order::Desc)
        .into_model()
        .all(db)
        .await
}

pub async fn totals_by_label<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
) -> Result<Vec<LabelTotal>, DbErr> {
    account::Entity::find()
        .select_only()
        .column_as(label::Column::Name, "label")
        .column(label::Column::Color)
        .column_as(account::Column::Balance.sum(), "total")
        .column_as(account::Column::Id.count(), "account_count")
        .join(JoinType::InnerJoin, account::Relation::AccountLabel.def())
        .join(JoinType::InnerJoin, account_label::Relation::Label.def())
        .filter(account::Column::UserId.eq(user_id))
        .group_by(label::Column::Id)
        .group_by(label::Column::Name)
        .group_by(label::Column::Color)
        .order_by(account::Column::Balance.sum(), Order::Desc)
        .into_model()
        .all(db)
        .await
}

pub async fn savings_history<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
) -> Result<Vec<savings_snapshot::Model>, DbErr> {
    savings_snapshot::Entity::find()
        .filter(savings_snapshot::Column::UserId.eq(user_id))
        .order_by_asc(savings_snapshot::Column::At)
        .all(db)
        .await
}

pub async fn delete_savings_history<C: ConnectionTrait>(db: &C, user_id: i64) -> Result<(), DbErr> {
    savings_snapshot::Entity::delete_many()
        .filter(savings_snapshot::Column::UserId.eq(user_id))
        .exec(db)
        .await?;
    Ok(())
}
