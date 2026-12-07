use poem::{
    Result, handler,
    web::{Data, Json, Path},
};
use sqlx::PgPool;

use crate::{error, models::HelloResponse};

#[handler]
pub(super) async fn hello(
    Data(pool): Data<&PgPool>,
    Path(name): Path<String>,
) -> Result<Json<HelloResponse>> {
    let hello = sqlx::query_scalar("SELECT 'Hello ' || $1::text")
        .bind(name)
        .fetch_one(pool)
        .await
        .map_err(error::database)?;

    Ok(Json(HelloResponse { hello }))
}
