use bcrypt::Version;
use tokio::task::spawn_blocking;

use crate::error::{ApiError, ApiResult};

const COST: u32 = 10;

pub async fn hash(password: String) -> ApiResult<String> {
    spawn_blocking(move || bcrypt::hash_with_result(password, COST))
        .await
        .map_err(internal)?
        .map(|parts| parts.format_for_version(Version::TwoA))
        .map_err(internal)
}

pub async fn matches(password: String, hash: String) -> ApiResult<bool> {
    spawn_blocking(move || bcrypt::verify(password, &hash).unwrap_or(false))
        .await
        .map_err(internal)
}

fn internal(error: impl std::fmt::Display) -> ApiError {
    ApiError::Internal(format!("password hashing failed: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn hashes_in_the_format_spring_security_wrote() {
        let hashed = hash("secret1234".to_owned()).await.unwrap();
        assert!(hashed.starts_with("$2a$10$"));
        assert_eq!(hashed.len(), 60);
        assert!(
            matches("secret1234".to_owned(), hashed.clone())
                .await
                .unwrap()
        );
        assert!(!matches("secret12345".to_owned(), hashed).await.unwrap());
    }

    #[tokio::test]
    async fn verifies_a_hash_written_by_spring_security() {
        let spring = "$2a$10$fCPkbX0NgxiS1mxW78yHqezsdL9PPDfpOy/jhFIwtZSc4VmrnvSpK".to_owned();
        assert!(
            matches("password1".to_owned(), spring.clone())
                .await
                .unwrap()
        );
        assert!(!matches("password2".to_owned(), spring).await.unwrap());
    }

    #[tokio::test]
    async fn a_malformed_hash_never_matches() {
        assert!(
            !matches("x".to_owned(), "not-a-hash".to_owned())
                .await
                .unwrap()
        );
    }
}
