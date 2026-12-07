use std::env;

use log::info;
use poem::{EndpointExt, Server, listener::TcpListener};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    if let Err(error) = dotenv::dotenv() {
        if !error.not_found() {
            return Err("Could not read the backend .env file".into());
        }
    }
    env_logger::init_from_env(env_logger::Env::new().default_filter_or("info"));

    info!("Initialize db pool");
    let database_url =
        env::var("DATABASE_URL").map_err(|_| "DATABASE_URL is missing or invalid")?;
    let pool = backend::connect(&database_url)
        .await
        .map_err(|_| "Could not connect to PostgreSQL or apply migrations")?;
    Server::new(TcpListener::bind("0.0.0.0:3005"))
        .run(backend::app().data(pool))
        .await?;
    Ok(())
}
