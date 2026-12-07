use poem::{
    Result, handler,
    web::{Data, Json, Path},
};
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    error,
    models::{FormSummary, Questionnaire},
};

#[handler]
pub(super) async fn list(Data(pool): Data<&PgPool>) -> Result<Json<Vec<FormSummary>>> {
    sqlx::query_as("SELECT id, title, description FROM forms ORDER BY title, id")
        .fetch_all(pool)
        .await
        .map(Json)
        .map_err(error::database)
}

#[handler]
pub(super) async fn detail(
    Data(pool): Data<&PgPool>,
    Path(id): Path<Uuid>,
) -> Result<Json<Questionnaire>> {
    sqlx::query_as(include_str!("questionnaire.sql"))
        .bind(id)
        .fetch_one(pool)
        .await
        .map(Json)
        .map_err(error::database)
}
