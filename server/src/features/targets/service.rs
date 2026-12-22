use sea_orm::{ConnectionTrait, DatabaseConnection, TransactionTrait};

use super::dto::{TargetDto, TargetInput};
use super::repo;
use crate::domain::model::{AuditAction, TargetType};
use crate::error::{ApiError, ApiResult};
use crate::features::audit::{self, Changes};

const ENTITY: &str = "TARGET";

pub async fn list(db: &DatabaseConnection, user_id: i64) -> ApiResult<Vec<TargetDto>> {
    let targets = repo::list(db, user_id).await?;
    Ok(targets.into_iter().map(TargetDto::from).collect())
}

pub async fn create(
    db: &DatabaseConnection,
    user_id: i64,
    input: TargetInput,
) -> ApiResult<TargetDto> {
    let mut target = into_target(input, 0)?;
    let tx = db.begin().await?;
    target.id = repo::insert(&tx, user_id, &target).await?;
    audit::record(
        &tx,
        user_id,
        AuditAction::Created,
        ENTITY,
        target.id,
        &summary(&target),
    )
    .await?;
    tx.commit().await?;
    Ok(target)
}

pub async fn update(
    db: &DatabaseConnection,
    user_id: i64,
    id: i64,
    input: TargetInput,
) -> ApiResult<TargetDto> {
    let target = into_target(input, id)?;
    let tx = db.begin().await?;
    let existing = find_owned(&tx, user_id, id).await?;
    let detail = Changes::new()
        .rename(&existing.name, &target.name)
        .field("type", &existing.kind.lower(), &target.kind.lower())
        .amount("amount", Some(&existing.amount), Some(&target.amount))
        .rate(
            "rate",
            existing.interest_rate.as_ref(),
            target.interest_rate.as_ref(),
        )
        .amount(
            "payment",
            existing.monthly_payment.as_ref(),
            target.monthly_payment.as_ref(),
        )
        .rate(
            "APY",
            existing.savings_apy.as_ref(),
            target.savings_apy.as_ref(),
        );
    repo::update(&tx, &target).await?;
    audit::record(
        &tx,
        user_id,
        AuditAction::Updated,
        ENTITY,
        id,
        &detail.about(&target.name),
    )
    .await?;
    tx.commit().await?;
    Ok(target)
}

pub async fn remove(db: &DatabaseConnection, user_id: i64, id: i64) -> ApiResult<()> {
    let tx = db.begin().await?;
    let existing = find_owned(&tx, user_id, id).await?;
    audit::record(
        &tx,
        user_id,
        AuditAction::Deleted,
        ENTITY,
        id,
        &summary(&existing),
    )
    .await?;
    repo::delete(&tx, id).await?;
    tx.commit().await?;
    Ok(())
}

async fn find_owned<C: ConnectionTrait>(db: &C, user_id: i64, id: i64) -> ApiResult<TargetDto> {
    repo::find(db, user_id, id)
        .await?
        .map(TargetDto::from)
        .ok_or_else(|| ApiError::not_found(format!("Target {id} not found")))
}

fn into_target(input: TargetInput, id: i64) -> ApiResult<TargetDto> {
    let is_loan = input.kind == TargetType::LoanPayoff;
    if is_loan && (input.interest_rate.is_none() || input.monthly_payment.is_none()) {
        return Err(ApiError::bad_request(
            "A loan payoff target needs an interest rate and a monthly payment",
        ));
    }
    Ok(TargetDto {
        id,
        name: input.name,
        kind: input.kind,
        amount: input.amount,
        interest_rate: input.interest_rate.filter(|_| is_loan),
        monthly_payment: input.monthly_payment.filter(|_| is_loan),
        savings_apy: input.savings_apy,
    })
}

fn summary(target: &TargetDto) -> String {
    let mut text = format!(
        "'{}' — {} {}",
        target.name,
        target.kind.lower(),
        target.amount.money()
    );
    if let Some(rate) = &target.interest_rate {
        text.push_str(&format!(" · {}%", rate.plain()));
    }
    if let Some(payment) = &target.monthly_payment {
        text.push_str(&format!(" · {}/mo", payment.money()));
    }
    if let Some(apy) = &target.savings_apy {
        text.push_str(&format!(" · APY {}%", apy.plain()));
    }
    text
}
