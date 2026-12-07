use poem::{
    Error, IntoResponse, Response, Result, handler,
    http::{StatusCode, header},
    web::{Data, Json, Path},
};
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    db::submissions,
    error,
    models::{
        CreateSubmission, ResumeSubmission, Submission, SubmissionEmailPatch, SubmissionPatch,
    },
};

#[handler]
pub(super) async fn create(
    Data(pool): Data<&PgPool>,
    Json(request): Json<CreateSubmission>,
) -> Result<Response> {
    let draft = sqlx::query_as::<_, Submission>(
        "INSERT INTO submissions (form_id, current_section_id)
         SELECT form_id, id FROM sections WHERE form_id = $1 ORDER BY position LIMIT 1
         RETURNING id, form_id, user_id, current_section_id, status,
                   created_at, updated_at, completed_at, '[]'::json AS answers",
    )
    .bind(request.form_id)
    .fetch_optional(pool)
    .await
    .map_err(error::database)?;

    let Some(draft) = draft else {
        // An existing form without a section cannot provide a resume position.
        sqlx::query_scalar::<_, Uuid>("SELECT id FROM forms WHERE id = $1")
            .bind(request.form_id)
            .fetch_one(pool)
            .await
            .map_err(error::database)?;
        return Err(Error::from_status(StatusCode::CONFLICT));
    };

    let location = format!("/api/submissions/{}", draft.id);
    Ok(Json(draft)
        .with_status(StatusCode::CREATED)
        .with_header(header::LOCATION, location)
        .into_response())
}

#[handler]
pub(super) async fn detail(
    Data(pool): Data<&PgPool>,
    Path(id): Path<Uuid>,
) -> Result<Json<Submission>> {
    submissions::get(pool, id)
        .await
        .map(Json)
        .map_err(error::database)
}

#[handler]
pub(super) async fn save(
    Data(pool): Data<&PgPool>,
    Path(id): Path<Uuid>,
    Json(patch): Json<SubmissionPatch>,
) -> Result<Json<Submission>> {
    Ok(Json(submissions::save(pool, id, patch).await?))
}

#[handler]
pub(super) async fn set_email(
    Data(pool): Data<&PgPool>,
    Path(id): Path<Uuid>,
    Json(patch): Json<SubmissionEmailPatch>,
) -> Result<Json<ResumeSubmission>> {
    submissions::set_email(pool, id, patch.email.as_deref()).await?;
    Ok(Json(ResumeSubmission { id }))
}

#[handler]
pub(super) async fn complete(
    Data(pool): Data<&PgPool>,
    Path(id): Path<Uuid>,
) -> Result<Json<Submission>> {
    Ok(Json(submissions::complete(pool, id).await?))
}
