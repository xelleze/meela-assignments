use super::{AGE, FORM, GENDER, MAN, NEXT_QUESTION, OPTION_A, QUESTION, call, get, patch, post};
use chrono::{DateTime, Utc};
use poem::{
    Request,
    http::{Method, StatusCode},
};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::{Uuid, uuid};

const AGE_OPTION: Uuid = uuid!("8b1e8780-6a84-4f20-8b40-000000000301");

async fn complete(pool: &PgPool, id: &str, status: StatusCode) -> Value {
    let request = Request::builder()
        .method(Method::POST)
        .uri(format!("/api/submissions/{id}/complete").parse().unwrap())
        .finish();
    call(pool, request, status).await
}

async fn answered_draft(pool: &PgPool) -> Value {
    let draft = post(pool, json!({"form_id": FORM}), StatusCode::CREATED).await;
    patch(
        pool,
        draft["id"].as_str().unwrap(),
        json!({"answers": [
            {"question_id": QUESTION, "selected_option_ids": [OPTION_A], "free_text": "Also this"},
            {"question_id": NEXT_QUESTION, "free_text": "My goal"},
            {"question_id": AGE, "selected_option_ids": [AGE_OPTION]},
            {"question_id": GENDER, "free_text": "My own words"}
        ]}),
        StatusCode::OK,
    )
    .await
}

#[sqlx::test]
async fn completes_without_email_or_optional_answers_and_freezes_edits(pool: PgPool) {
    let draft = answered_draft(&pool).await;
    let id = draft["id"].as_str().unwrap();
    let completed = complete(&pool, id, StatusCode::OK).await;
    assert_eq!(completed["id"], draft["id"]);
    assert_eq!(completed["status"], "completed");
    assert_eq!(completed["user_id"], Value::Null);
    assert_eq!(completed["answers"], draft["answers"]);
    assert_eq!(completed["answers"].as_array().unwrap().len(), 4);
    let finished: DateTime<Utc> =
        serde_json::from_value(completed["completed_at"].clone()).unwrap();
    let last_save: DateTime<Utc> = serde_json::from_value(draft["updated_at"].clone()).unwrap();
    assert!(finished > last_save);
    assert_eq!(completed["updated_at"], completed["completed_at"]);

    patch(
        &pool,
        id,
        json!({"answers": [{"question_id": QUESTION}]}),
        StatusCode::CONFLICT,
    )
    .await;
    patch(
        &pool,
        &format!("{id}/email"),
        json!({"email":"late@example.com"}),
        StatusCode::CONFLICT,
    )
    .await;
    assert_eq!(get(&pool, id, StatusCode::OK).await, completed);
}

#[sqlx::test]
async fn concurrent_completions_and_later_retries_return_the_same_result(pool: PgPool) {
    let draft = answered_draft(&pool).await;
    let id = draft["id"].as_str().unwrap();
    let (a, b) = tokio::join!(
        complete(&pool, id, StatusCode::OK),
        complete(&pool, id, StatusCode::OK)
    );
    assert_eq!(a["status"], "completed");
    assert_eq!(b, a);
    assert_eq!(complete(&pool, id, StatusCode::OK).await, a);
    assert_eq!(get(&pool, id, StatusCode::OK).await, a);
}

#[sqlx::test]
async fn missing_required_answer_keeps_draft_until_it_is_answered(pool: PgPool) {
    let draft = answered_draft(&pool).await;
    let id = draft["id"].as_str().unwrap();
    let partial = patch(
        &pool,
        id,
        json!({"answers":[{"question_id": GENDER}]}),
        StatusCode::OK,
    )
    .await;
    // Another submission for the same form has a valid answer to this question.
    answered_draft(&pool).await;
    let error = complete(&pool, id, StatusCode::UNPROCESSABLE_ENTITY).await;
    assert_eq!(
        error,
        json!({"error":"Answer all required questions before completing the submission"})
    );
    assert_eq!(get(&pool, id, StatusCode::OK).await, partial);

    patch(
        &pool,
        id,
        json!({"answers":[{"question_id": GENDER, "selected_option_ids": [MAN]}]}),
        StatusCode::OK,
    )
    .await;
    assert_eq!(
        complete(&pool, id, StatusCode::OK).await["status"],
        "completed"
    );
}

#[sqlx::test]
async fn validates_stored_answers_even_when_rows_exist(pool: PgPool) {
    let draft = answered_draft(&pool).await;
    let id = draft["id"].as_str().unwrap();
    let submission = Uuid::parse_str(id).unwrap();
    // Model previously stored data that bypassed the draft PATCH validation.
    for (question, text, message, original) in [
        (
            NEXT_QUESTION,
            "  \t ",
            "Answer all required questions before completing the submission",
            Some("My goal"),
        ),
        (
            AGE,
            "Custom age",
            "This question does not accept free text",
            None,
        ),
    ] {
        sqlx::query(
            "UPDATE answers SET free_text = $3 WHERE submission_id = $1 AND question_id = $2",
        )
        .bind(submission)
        .bind(question)
        .bind(text)
        .execute(&pool)
        .await
        .unwrap();
        let error = complete(&pool, id, StatusCode::UNPROCESSABLE_ENTITY).await;
        assert_eq!(error, json!({"error":message}));
        sqlx::query(
            "UPDATE answers SET free_text = $3 WHERE submission_id = $1 AND question_id = $2",
        )
        .bind(submission)
        .bind(question)
        .bind(original)
        .execute(&pool)
        .await
        .unwrap();
    }
    sqlx::query("INSERT INTO answer_options (answer_id, question_id, option_id)
                 SELECT id, question_id, $3 FROM answers WHERE submission_id = $1 AND question_id = $2")
        .bind(submission).bind(GENDER).bind(MAN).execute(&pool).await.unwrap();
    let before = get(&pool, id, StatusCode::OK).await;
    complete(&pool, id, StatusCode::UNPROCESSABLE_ENTITY).await;
    assert_eq!(get(&pool, id, StatusCode::OK).await, before);
}
