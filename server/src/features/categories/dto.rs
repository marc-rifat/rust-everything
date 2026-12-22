use serde::{Deserialize, Serialize};

use crate::domain::model::CategoryType;
use crate::domain::text::java_trim;
use crate::entities::category;
use crate::http::json::lenient;
use crate::http::validation::{FieldErrors, Validate};

#[derive(Serialize)]
pub struct CategoryDto {
    pub id: i64,
    pub name: String,
    #[serde(rename = "type")]
    pub kind: CategoryType,
}

impl From<category::Model> for CategoryDto {
    fn from(category: category::Model) -> Self {
        Self {
            id: category.id,
            name: category.name,
            kind: category.kind,
        }
    }
}

#[derive(Deserialize)]
pub struct CategoryRequest {
    #[serde(default, deserialize_with = "lenient::string")]
    name: Option<String>,
    #[serde(default, rename = "type")]
    kind: Option<CategoryType>,
}

pub struct CategoryInput {
    pub name: String,
    pub kind: CategoryType,
}

impl Validate for CategoryRequest {
    type Output = CategoryInput;

    fn validate(self) -> Result<CategoryInput, FieldErrors> {
        let mut errors = FieldErrors::default();
        errors.not_blank("name", &self.name);
        errors.size("name", &self.name, 0, 60);
        errors.not_null("type", &self.kind);
        match (self.name, self.kind) {
            (Some(name), Some(kind)) if errors.is_empty() => Ok(CategoryInput {
                name: java_trim(&name).to_owned(),
                kind,
            }),
            _ => Err(errors),
        }
    }
}
