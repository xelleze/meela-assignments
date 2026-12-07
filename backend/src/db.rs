pub(crate) mod submissions;

use std::time::Duration;

use sqlx::{
    PgPool,
    postgres::{PgConnectOptions, PgPoolOptions},
};

pub async fn connect(database_url: &str) -> sqlx::Result<PgPool> {
    // Fail fast instead of piling up requests: wait at most 3 s for a connection and
    // cancel any statement, including row-lock waits, after 5 s. Both return HTTP 503.
    let options = database_url
        .parse::<PgConnectOptions>()?
        .options([("statement_timeout", "5s")]);
    let pool = PgPoolOptions::new()
        .max_connections(10)
        .acquire_timeout(Duration::from_secs(3))
        .connect_with(options)
        .await?;
    sqlx::migrate!().run(&pool).await?;
    Ok(pool)
}
