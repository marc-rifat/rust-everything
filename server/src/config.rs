use std::env;
use std::str::FromStr;

use axum::http::HeaderValue;
use sqlx::postgres::PgConnectOptions;

const DEFAULT_PORT: u16 = 8080;
const DEFAULT_DATABASE_URL: &str = "postgres://ledgerline@localhost:5432/ledgerline";
const DEFAULT_CORS_ALLOWED_ORIGINS: &str = "http://localhost:4200";

pub struct Config {
    pub port: u16,
    pub database: PgConnectOptions,
    pub cors_allowed_origins: Vec<HeaderValue>,
}

impl Config {
    pub fn from_env() -> Result<Self, Box<dyn std::error::Error>> {
        let port = match env::var("PORT") {
            Ok(value) => value.parse()?,
            Err(_) => DEFAULT_PORT,
        };

        let database_url =
            env::var("DATABASE_URL").unwrap_or_else(|_| DEFAULT_DATABASE_URL.to_owned());
        let mut database = PgConnectOptions::from_str(&database_url)?;
        if let Ok(password) = env::var("DATABASE_PASSWORD") {
            database = database.password(&password);
        }

        let cors_allowed_origins = env::var("CORS_ALLOWED_ORIGINS")
            .unwrap_or_else(|_| DEFAULT_CORS_ALLOWED_ORIGINS.to_owned())
            .split(',')
            .map(str::trim)
            .filter(|origin| !origin.is_empty())
            .map(HeaderValue::from_str)
            .collect::<Result<_, _>>()?;

        Ok(Self {
            port,
            database,
            cors_allowed_origins,
        })
    }
}
