use sea_orm::entity::prelude::*;

use crate::domain::decimal::Decimal;
use crate::domain::model::AccountType;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "account")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i64,
    pub user_id: i64,
    pub name: String,
    #[sea_orm(column_name = "type")]
    pub kind: AccountType,
    pub balance: Decimal,
    pub currency: String,
    pub updated_at: DateTimeUtc,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(has_many = "super::account_label::Entity")]
    AccountLabel,
}

impl Related<super::account_label::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::AccountLabel.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}
