mod db;
mod error;
mod models;
mod routes;

use std::env;

use log::info;
use poem::{EndpointExt, Server, listener::TcpListener};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenv::dotenv()?;
    env_logger::init_from_env(env_logger::Env::new().default_filter_or("info"));

    info!("Initialize db pool");
    let pool = db::connect(&env::var("DATABASE_URL")?).await?;
    Server::new(TcpListener::bind("0.0.0.0:3005"))
        .run(routes::app().data(pool))
        .await?;
    Ok(())
}
