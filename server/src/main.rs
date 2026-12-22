use std::io::IsTerminal;
use std::net::SocketAddr;
use std::time::Duration;

use ledgerline_server::config::Config;
use ledgerline_server::features::auth::purge;
use ledgerline_server::features::flags;
use ledgerline_server::{AppState, app};
use sqlx::Connection;
use sqlx::postgres::PgPoolOptions;
use tokio::net::TcpListener;
use tokio::signal::unix::{SignalKind, signal};
use tracing_subscriber::EnvFilter;

const DEFAULT_LOG_FILTER: &str = "info,sqlx::postgres::notice=warn";
const LIVENESS_CHECK_AFTER_IDLE: Duration = Duration::from_millis(500);

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_ansi(std::io::stdout().is_terminal())
        .with_env_filter(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| EnvFilter::new(DEFAULT_LOG_FILTER)),
        )
        .init();

    let config = Config::from_env()?;
    let pool = PgPoolOptions::new()
        .max_connections(10)
        .min_connections(0)
        .idle_timeout(Duration::from_secs(60))
        .max_lifetime(Duration::from_secs(240))
        .acquire_timeout(Duration::from_secs(20))
        .test_before_acquire(false)
        .before_acquire(|connection, metadata| {
            Box::pin(async move {
                if metadata.idle_for > LIVENESS_CHECK_AFTER_IDLE {
                    connection.ping().await?;
                }
                Ok(true)
            })
        })
        .connect_with(config.database)
        .await?;

    sqlx::migrate!().run(&pool).await?;
    let state = AppState::new(pool);
    flags::seed_defaults(&state.db).await?;
    purge::spawn_hourly(state.db.clone());

    let address = SocketAddr::from(([0, 0, 0, 0], config.port));
    let listener = TcpListener::bind(address).await?;
    tracing::info!(%address, "listening");

    axum::serve(listener, app(state, config.cors_allowed_origins))
        .with_graceful_shutdown(shutdown_signal())
        .await?;
    Ok(())
}

async fn shutdown_signal() {
    let mut terminate = signal(SignalKind::terminate()).expect("install SIGTERM handler");
    tokio::select! {
        _ = tokio::signal::ctrl_c() => {}
        _ = terminate.recv() => {}
    }
}
