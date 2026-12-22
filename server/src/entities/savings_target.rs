use sea_orm::entity::prelude::*;

use crate::domain::decimal::Decimal;
use crate::domain::model::TargetType;

#[derive(Clone, Debug, PartialEq, DeriveEntityModel)]
#[sea_orm(table_name = "savings_target")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i64,
    pub user_id: i64,
    pub name: String,
    #[sea_orm(column_name = "type")]
    pub kind: TargetType,
    pub amount: Decimal,
    pub interest_rate: Option<Decimal>,
    pub monthly_payment: Option<Decimal>,
    pub savings_apy: Option<Decimal>,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
