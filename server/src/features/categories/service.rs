use sea_orm::{ConnectionTrait, DatabaseConnection, TransactionTrait};

use super::dto::{CategoryDto, CategoryInput};
use super::repo;
use crate::domain::model::{AuditAction, CategoryType};
use crate::entities::category;
use crate::error::{ApiError, ApiResult};
use crate::features::audit::{self, Changes};

const ENTITY: &str = "CATEGORY";

pub async fn list(db: &DatabaseConnection, user_id: i64) -> ApiResult<Vec<CategoryDto>> {
    let categories = repo::list(db, user_id).await?;
    Ok(categories.into_iter().map(CategoryDto::from).collect())
}

pub async fn create(
    db: &DatabaseConnection,
    user_id: i64,
    input: CategoryInput,
) -> ApiResult<CategoryDto> {
    let tx = db.begin().await?;
    reject_duplicate(&tx, user_id, &input, None).await?;
    let id = repo::insert(&tx, user_id, &input.name, input.kind).await?;
    audit::record(
        &tx,
        user_id,
        AuditAction::Created,
        ENTITY,
        id,
        &summary(&input.name, input.kind),
    )
    .await?;
    tx.commit().await?;

    Ok(CategoryDto {
        id,
        name: input.name,
        kind: input.kind,
    })
}

pub async fn update(
    db: &DatabaseConnection,
    user_id: i64,
    id: i64,
    input: CategoryInput,
) -> ApiResult<CategoryDto> {
    let tx = db.begin().await?;
    let category = find_owned(&tx, user_id, id).await?;
    if category.kind != input.kind && repo::has_transactions(&tx, id).await? {
        return Err(ApiError::conflict(
            "Cannot change the type of a category that has transactions",
        ));
    }
    reject_duplicate(&tx, user_id, &input, Some(id)).await?;
    let detail = Changes::new().rename(&category.name, &input.name).field(
        "type",
        &category.kind.lower(),
        &input.kind.lower(),
    );
    repo::update(&tx, id, &input.name, input.kind).await?;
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

    Ok(CategoryDto {
        id,
        name: input.name,
        kind: input.kind,
    })
}

pub async fn remove(db: &DatabaseConnection, user_id: i64, id: i64) -> ApiResult<()> {
    let tx = db.begin().await?;
    let category = find_owned(&tx, user_id, id).await?;
    if repo::has_transactions(&tx, id).await? {
        return Err(ApiError::conflict(
            "Category has transactions; delete them first",
        ));
    }
    audit::record(
        &tx,
        user_id,
        AuditAction::Deleted,
        ENTITY,
        id,
        &summary(&category.name, category.kind),
    )
    .await?;
    repo::delete(&tx, id).await?;
    tx.commit().await?;
    Ok(())
}

pub async fn find_owned<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    id: i64,
) -> ApiResult<category::Model> {
    repo::find(db, user_id, id)
        .await?
        .ok_or_else(|| ApiError::not_found(format!("Category {id} not found")))
}

async fn reject_duplicate<C: ConnectionTrait>(
    db: &C,
    user_id: i64,
    input: &CategoryInput,
    own_id: Option<i64>,
) -> ApiResult<()> {
    let same_name = repo::ids_named(db, user_id, input.kind, &input.name).await?;
    if same_name.iter().any(|id| Some(*id) != own_id) {
        return Err(ApiError::conflict(
            "A category with this name already exists",
        ));
    }
    Ok(())
}

fn summary(name: &str, kind: CategoryType) -> String {
    format!("'{name}' — {}", kind.lower())
}
