use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "label")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i64,
    pub user_id: i64,
    pub name: String,
    pub color: String,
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
