use poem::{Error, IntoResponse, Response, http::StatusCode, web::Json};
use sqlx::error::ErrorKind;

use crate::models::ErrorResponse;

pub(crate) fn database(error: sqlx::Error) -> Error {
    let status = match &error {
        sqlx::Error::RowNotFound => StatusCode::NOT_FOUND,
        sqlx::Error::PoolTimedOut | sqlx::Error::PoolClosed => StatusCode::SERVICE_UNAVAILABLE,
        sqlx::Error::Database(db) => match db.kind() {
            ErrorKind::UniqueViolation | ErrorKind::ForeignKeyViolation => StatusCode::CONFLICT,
            ErrorKind::CheckViolation => StatusCode::UNPROCESSABLE_ENTITY,
            _ => StatusCode::INTERNAL_SERVER_ERROR,
        },
        _ => StatusCode::INTERNAL_SERVER_ERROR,
    };
    Error::new(error, status)
}

pub(crate) async fn response(error: Error) -> Response {
    let status = error.status();
    if status.is_server_error() {
        log::error!("API request failed ({status}): {error}");
    }

    Json(ErrorResponse {
        error: status.canonical_reason().unwrap_or("Request failed"),
    })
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
}
