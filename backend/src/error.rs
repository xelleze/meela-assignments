use poem::{Error, IntoResponse, Response, http::StatusCode, web::Json};
use sqlx::error::ErrorKind;

use crate::models::ErrorResponse;

pub(crate) enum SaveError {
    Database(sqlx::Error),
    Invalid(&'static str),
    Completed,
}

impl From<sqlx::Error> for SaveError {
    fn from(error: sqlx::Error) -> Self {
        Self::Database(error)
    }
}

impl From<SaveError> for Error {
    fn from(error: SaveError) -> Self {
        match error {
            SaveError::Database(error) => database(error),
            SaveError::Completed => Error::from_status(StatusCode::CONFLICT),
            SaveError::Invalid(message) => {
                let mut error = Error::from_status(StatusCode::UNPROCESSABLE_ENTITY);
                error.set_data(ErrorResponse { error: message });
                error
            }
        }
    }
}

pub(crate) fn database(error: sqlx::Error) -> Error {
    let status = match &error {
        sqlx::Error::RowNotFound => StatusCode::NOT_FOUND,
        sqlx::Error::PoolTimedOut | sqlx::Error::PoolClosed => StatusCode::SERVICE_UNAVAILABLE,
        sqlx::Error::Database(db) => match db.kind() {
            ErrorKind::UniqueViolation | ErrorKind::ForeignKeyViolation => StatusCode::CONFLICT,
            ErrorKind::CheckViolation => StatusCode::UNPROCESSABLE_ENTITY,
            // query_canceled: the statement_timeout expired.
            _ if db.code().as_deref() == Some("57014") => StatusCode::SERVICE_UNAVAILABLE,
            _ => StatusCode::INTERNAL_SERVER_ERROR,
        },
        _ => StatusCode::INTERNAL_SERVER_ERROR,
    };
    if status.is_server_error() {
        // Log only the SQLSTATE code: database messages can quote submitted values.
        let code = error.as_database_error().and_then(|db| db.code());
        log::error!(
            "Database error (SQLSTATE {})",
            code.as_deref().unwrap_or("none")
        );
    }
    Error::from_status(status)
}

pub(crate) async fn response(error: Error) -> Response {
    let status = error.status();
    if status.is_server_error() {
        log::error!("API request failed ({status})");
    }

    Json(
        error
            .data::<ErrorResponse>()
            .cloned()
            .unwrap_or(ErrorResponse {
                error: status.canonical_reason().unwrap_or("Request failed"),
            }),
    )
    .with_status(status)
    .into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn database_errors_return_only_public_json() {
        let cases = [
            (
                sqlx::Error::Protocol("private database detail".into()),
                StatusCode::INTERNAL_SERVER_ERROR,
            ),
            (sqlx::Error::RowNotFound, StatusCode::NOT_FOUND),
            (sqlx::Error::PoolClosed, StatusCode::SERVICE_UNAVAILABLE),
            (sqlx::Error::PoolTimedOut, StatusCode::SERVICE_UNAVAILABLE),
        ];
        for (error, expected) in cases {
            let response = response(database(error)).await;
            assert_eq!(response.status(), expected);
            assert_eq!(
                response.content_type(),
                Some("application/json; charset=utf-8")
            );
            let body = response.into_body().into_string().await.unwrap();
            assert_eq!(
                body,
                format!(r#"{{"error":"{}"}}"#, expected.canonical_reason().unwrap())
            );
        }
    }

    #[sqlx::test]
    async fn statement_timeouts_return_service_unavailable(pool: sqlx::PgPool) {
        let mut tx = pool.begin().await.unwrap();
        sqlx::query("SET LOCAL statement_timeout = '20ms'")
            .execute(&mut *tx)
            .await
            .unwrap();
        let error = sqlx::query("SELECT pg_sleep(1)")
            .execute(&mut *tx)
            .await
            .unwrap_err();
        assert_eq!(database(error).status(), StatusCode::SERVICE_UNAVAILABLE);
    }
}
