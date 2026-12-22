use serde::{Deserialize, Serialize};

use crate::domain::text::java_trim;
use crate::entities::app_user;
use crate::http::json::lenient;
use crate::http::validation::{FieldErrors, Validate};

#[derive(Serialize)]
pub struct AuthResponse {
    pub token: String,
    pub user: UserDto,
    pub restored: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UserDto {
    pub id: i64,
    pub email: String,
    pub display_name: String,
}

impl From<app_user::Model> for UserDto {
    fn from(user: app_user::Model) -> Self {
        Self {
            id: user.id,
            email: user.email,
            display_name: user.display_name,
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SignupRequest {
    #[serde(default, deserialize_with = "lenient::string")]
    email: Option<String>,
    #[serde(default, deserialize_with = "lenient::string")]
    password: Option<String>,
    #[serde(default, deserialize_with = "lenient::string")]
    display_name: Option<String>,
}

pub struct SignupInput {
    pub email: String,
    pub password: String,
    pub display_name: String,
}

impl Validate for SignupRequest {
    type Output = SignupInput;

    fn validate(self) -> Result<SignupInput, FieldErrors> {
        let mut errors = FieldErrors::default();
        errors.not_blank("email", &self.email);
        errors.email("email", &self.email);
        errors.size("email", &self.email, 0, 254);
        errors.not_blank("password", &self.password);
        errors.size("password", &self.password, 8, 100);
        errors.not_blank("displayName", &self.display_name);
        errors.size("displayName", &self.display_name, 0, 100);
        match (self.email, self.password, self.display_name) {
            (Some(email), Some(password), Some(display_name)) if errors.is_empty() => {
                Ok(SignupInput {
                    email: java_trim(&email).to_lowercase(),
                    password,
                    display_name: java_trim(&display_name).to_owned(),
                })
            }
            _ => Err(errors),
        }
    }
}

#[derive(Deserialize)]
pub struct LoginRequest {
    #[serde(default, deserialize_with = "lenient::string")]
    email: Option<String>,
    #[serde(default, deserialize_with = "lenient::string")]
    password: Option<String>,
}

pub struct LoginInput {
    pub email: String,
    pub password: String,
}

impl Validate for LoginRequest {
    type Output = LoginInput;

    fn validate(self) -> Result<LoginInput, FieldErrors> {
        let mut errors = FieldErrors::default();
        errors.not_blank("email", &self.email);
        errors.not_blank("password", &self.password);
        match (self.email, self.password) {
            (Some(email), Some(password)) if errors.is_empty() => Ok(LoginInput {
                email: java_trim(&email).to_owned(),
                password,
            }),
            _ => Err(errors),
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangePasswordRequest {
    #[serde(default, deserialize_with = "lenient::string")]
    current_password: Option<String>,
    #[serde(default, deserialize_with = "lenient::string")]
    new_password: Option<String>,
}

pub struct ChangePasswordInput {
    pub current_password: String,
    pub new_password: String,
}

impl Validate for ChangePasswordRequest {
    type Output = ChangePasswordInput;

    fn validate(self) -> Result<ChangePasswordInput, FieldErrors> {
        let mut errors = FieldErrors::default();
        errors.not_blank("currentPassword", &self.current_password);
        errors.not_blank("newPassword", &self.new_password);
        errors.size("newPassword", &self.new_password, 8, 100);
        match (self.current_password, self.new_password) {
            (Some(current_password), Some(new_password)) if errors.is_empty() => {
                Ok(ChangePasswordInput {
                    current_password,
                    new_password,
                })
            }
            _ => Err(errors),
        }
    }
}

#[derive(Deserialize)]
pub struct DeleteAccountRequest {
    #[serde(default, deserialize_with = "lenient::string")]
    password: Option<String>,
}

impl Validate for DeleteAccountRequest {
    type Output = String;

    fn validate(self) -> Result<String, FieldErrors> {
        let mut errors = FieldErrors::default();
        errors.not_blank("password", &self.password);
        match self.password {
            Some(password) if errors.is_empty() => Ok(password),
            _ => Err(errors),
        }
    }
}
