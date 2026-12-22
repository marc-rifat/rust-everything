use sea_orm::{ConnectionTrait, DatabaseConnection, TransactionTrait};

use super::dto::{LabelDto, LabelInput};
use super::repo;
use crate::domain::model::AuditAction;
use crate::domain::text::java_compare;
use crate::error::{ApiError, ApiResult};
use crate::features::audit::{self, Changes};

const ENTITY: &str = "LABEL";

pub async fn list(db: &DatabaseConnection, user_id: i64) -> ApiResult<Vec<LabelDto>> {
    let labels = repo::list(db, user_id).await?;
    Ok(labels.into_iter().map(LabelDto::from).collect())
}

pub async fn create(
    db: &DatabaseConnection,
    user_id: i64,
    input: LabelInput,
) -> ApiResult<LabelDto> {
    let tx = db.begin().await?;
    let id = repo::insert(&tx, user_id, &input.name, &input.color).await?;
    audit::record(
        &tx,
        user_id,
        AuditAction::Created,
        ENTITY,
        id,
        &format!("'{}' — {}", input.name, input.color),
    )
    .await?;
    tx.commit().await?;

    Ok(LabelDto {
        id,
        name: input.name,
        color: input.color,
    })
}

pub async fn update(
    db: &DatabaseConnection,
    user_id: i64,
    id: i64,
    input: LabelInput,
) -> ApiResult<LabelDto> {
    let tx = db.begin().await?;
    let label = find_owned(&tx, user_id, id).await?;
    let detail =
        Changes::new()
            .rename(&label.name, &input.name)
            .field("color", &label.color, &input.color);
    repo::update(&tx, id, &input.name, &input.color).await?;
    audit::record(
        &tx,
        user_id,
        AuditAction::Updated,
        ENTITY,
        id,
        &detail.about(&input.name),
    )
    .await?;
    tx.commit().await?;

    Ok(LabelDto {
        id,
        name: input.name,
        color: input.color,
    })
}

pub async fn remove(db: &DatabaseConnection, user_id: i64, id: i64) -> ApiResult<()> {
    let tx = db.begin().await?;
    let label = find_owned(&tx, user_id, id).await?;
    repo::unassign_from_accounts(&tx, id).await?;
    audit::record(
        &tx,
        user_id,
        AuditAction::Deleted,
        ENTITY,
        id,
        &format!("'{}'", label.name),
    )
    .await?;
    repo::delete(&tx, id).await?;
    tx.commit().await?;
    Ok(())
}

pub fn sorted_for_display(mut labels: Vec<LabelDto>) -> Vec<LabelDto> {
    labels.sort_by(|a, b| {
        java_compare(&a.name.to_lowercase(), &b.name.to_lowercase()).then(a.id.cmp(&b.id))
    });
    labels
}

pub fn names_for_audit(labels: &[LabelDto]) -> String {
    if labels.is_empty() {
        return "none".to_owned();
    }
    let mut names: Vec<&str> = labels.iter().map(|label| label.name.as_str()).collect();
    names.sort_by(|a, b| java_compare(a, b));
    names.join(", ")
}

async fn find_owned<C: ConnectionTrait>(db: &C, user_id: i64, id: i64) -> ApiResult<LabelDto> {
    repo::find(db, user_id, id)
        .await?
        .map(LabelDto::from)
        .ok_or_else(|| ApiError::not_found(format!("Label {id} not found")))
}
