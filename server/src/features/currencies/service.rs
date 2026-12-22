use sea_orm::{DatabaseConnection, TransactionTrait};

use super::dto::CurrencyDto;
use super::repo;
use crate::domain::model::AuditAction;
use crate::error::{ApiError, ApiResult};
use crate::features::audit;

const ENTITY: &str = "CURRENCY";

pub async fn list(db: &DatabaseConnection, user_id: i64) -> ApiResult<Vec<CurrencyDto>> {
    let currencies = repo::list(db, user_id).await?;
    Ok(currencies.into_iter().map(CurrencyDto::from).collect())
}

pub async fn create(db: &DatabaseConnection, user_id: i64, code: String) -> ApiResult<CurrencyDto> {
    let tx = db.begin().await?;
    if repo::exists(&tx, user_id, &code).await? {
        return Err(ApiError::conflict("This currency is already in the list"));
    }
    let id = repo::insert(&tx, user_id, &code).await?;
    audit::record(&tx, user_id, AuditAction::Created, ENTITY, id, &code).await?;
    tx.commit().await?;
    Ok(CurrencyDto { id, code })
}

pub async fn remove(db: &DatabaseConnection, user_id: i64, id: i64) -> ApiResult<()> {
    let tx = db.begin().await?;
    let currency = repo::find(&tx, user_id, id)
        .await?
        .ok_or_else(|| ApiError::not_found(format!("Currency {id} not found")))?;
    if repo::is_used_by_an_account(&tx, user_id, &currency.code).await? {
        return Err(ApiError::conflict("An account still uses this currency"));
    }
    audit::record(
        &tx,
        user_id,
        AuditAction::Deleted,
        ENTITY,
        id,
        &currency.code,
    )
    .await?;
    repo::delete(&tx, id).await?;
    tx.commit().await?;
    Ok(())
}
