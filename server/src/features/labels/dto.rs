use std::sync::LazyLock;

use regex::Regex;
use serde::{Deserialize, Serialize};

use crate::domain::text::java_trim;
use crate::entities::label;
use crate::http::json::lenient;
use crate::http::validation::{FieldErrors, Validate};

static HEX_COLOR: LazyLock<Regex> =
    LazyLock::new(|| Regex::new("^#[0-9a-fA-F]{6}$").expect("valid hex color pattern"));

#[derive(Debug, Clone, Serialize)]
pub struct LabelDto {
    pub id: i64,
    pub name: String,
    pub color: String,
}

impl From<label::Model> for LabelDto {
    fn from(label: label::Model) -> Self {
        Self {
            id: label.id,
            name: label.name,
            color: label.color,
        }
    }
}

#[derive(Deserialize)]
pub struct LabelRequest {
    #[serde(default, deserialize_with = "lenient::string")]
    name: Option<String>,
    #[serde(default, deserialize_with = "lenient::string")]
    color: Option<String>,
}

pub struct LabelInput {
    pub name: String,
    pub color: String,
}

impl Validate for LabelRequest {
    type Output = LabelInput;

    fn validate(self) -> Result<LabelInput, FieldErrors> {
        let mut errors = FieldErrors::default();
        errors.not_blank("name", &self.name);
        errors.size("name", &self.name, 0, 40);
        errors.not_blank("color", &self.color);
        errors.pattern(
            "color",
            &self.color,
            &HEX_COLOR,
            "must be a hex color like #0e7259",
        );
        match (self.name, self.color) {
            (Some(name), Some(color)) if errors.is_empty() => Ok(LabelInput {
                name: java_trim(&name).to_owned(),
                color: color.to_lowercase(),
            }),
            _ => Err(errors),
        }
    }
}
