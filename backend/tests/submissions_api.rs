use chrono::{DateTime, Utc};
use poem::{
    Endpoint, EndpointExt, Request,
    http::{Method, StatusCode, header},
};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::{Uuid, uuid};

#[path = "submissions/complete.rs"]
mod complete;
#[path = "submissions/email.rs"]
mod email;

const FORM: Uuid = uuid!("8b1e8780-6a84-4f20-8b10-000000000001");
const FIRST_SECTION: Uuid = uuid!("8b1e8780-6a84-4f20-8b20-000000000001");
const NEXT_SECTION: Uuid = uuid!("8b1e8780-6a84-4f20-8b20-000000000002");
const QUESTION: Uuid = uuid!("8b1e8780-6a84-4f20-8b30-000000000001");
const NEXT_QUESTION: Uuid = uuid!("8b1e8780-6a84-4f20-8b30-000000000002");
const OPTION_A: Uuid = uuid!("8b1e8780-6a84-4f20-8b40-000000000101");
const OPTION_B: Uuid = uuid!("8b1e8780-6a84-4f20-8b40-000000000102");
const AGE: Uuid = uuid!("8b1e8780-6a84-4f20-8b30-000000000003");
const GENDER: Uuid = uuid!("8b1e8780-6a84-4f20-8b30-000000000004");
const WOMAN: Uuid = uuid!("8b1e8780-6a84-4f20-8b40-000000000401");
const MAN: Uuid = uuid!("8b1e8780-6a84-4f20-8b40-000000000402");

async fn call(pool: &PgPool, request: Request, expected: StatusCode) -> Value {
    let response = backend::app()
        .data(pool.clone())
        .get_response(request)
        .await;
    assert_eq!(response.status(), expected);
    assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
    assert_eq!(
        response.content_type(),
        Some("application/json; charset=utf-8")
    );
    let location = response.headers().get(header::LOCATION).cloned();
    let body: Value = response.into_body().into_json().await.unwrap();
    if expected.is_client_error() || expected.is_server_error() {
        assert!(body["error"].is_string());
        assert_eq!(body.as_object().unwrap().len(), 1);
    }
    if expected == StatusCode::CREATED {
        let id = body["id"].as_str().unwrap();
        assert_eq!(
            location.unwrap().to_str().unwrap(),
            format!("/api/submissions/{id}")
        );
    }
    body
}

async fn post(pool: &PgPool, body: Value, status: StatusCode) -> Value {
    let request = Request::builder()
        .method(Method::POST)
        .uri("/api/submissions".parse().unwrap())
        .header(header::CONTENT_TYPE, "application/json")
        .body(body.to_string());
    call(pool, request, status).await
}

async fn get(pool: &PgPool, id: &str, status: StatusCode) -> Value {
    let uri = format!("/api/submissions/{id}").parse().unwrap();
    call(pool, Request::builder().uri(uri).finish(), status).await
}

async fn patch(pool: &PgPool, id: &str, body: Value, status: StatusCode) -> Value {
    let request = Request::builder()
        .method(Method::PATCH)
        .uri(format!("/api/submissions/{id}").parse().unwrap())
        .header(header::CONTENT_TYPE, "application/json")
        .body(body.to_string());
    call(pool, request, status).await
}

#[sqlx::test]
async fn partially_saves_replaces_and_clears_draft_answers(pool: PgPool) {
    let draft = post(&pool, json!({"form_id": FORM}), StatusCode::CREATED).await;
    let id = draft["id"].as_str().unwrap();
    let first = patch(&pool, id, json!({"answers": [
        {"question_id": QUESTION, "selected_option_ids": [OPTION_B, OPTION_A], "free_text": "Also this"},
        {"question_id": GENDER, "free_text": "My words"}
    ]}), StatusCode::OK).await;
    assert_eq!(first["current_section_id"], json!(FIRST_SECTION));
    assert_eq!(first["status"], "draft");
    let created: DateTime<Utc> = serde_json::from_value(draft["updated_at"].clone()).unwrap();
    let updated: DateTime<Utc> = serde_json::from_value(first["updated_at"].clone()).unwrap();
    assert!(updated > created);
    assert_eq!(
        first["answers"][0]["selected_option_ids"],
        json!([OPTION_A, OPTION_B])
    );
    assert_eq!(first["answers"][0]["free_text"], "Also this");
    assert_eq!(first["answers"][1]["free_text"], "My words");

    let moved = patch(
        &pool,
        id,
        json!({"current_section_id": NEXT_SECTION}),
        StatusCode::OK,
    )
    .await;
    assert_eq!(moved["answers"], first["answers"]);
    assert_eq!(moved["current_section_id"], json!(NEXT_SECTION));
    let replaced = patch(
        &pool,
        id,
        json!({"answers": [
            {"question_id": QUESTION, "selected_option_ids": [OPTION_B]}
        ]}),
        StatusCode::OK,
    )
    .await;
    assert_eq!(replaced["current_section_id"], moved["current_section_id"]);
    assert_eq!(
        replaced["answers"][0],
        json!({
            "id": first["answers"][0]["id"], "question_id": QUESTION,
            "selected_option_ids": [OPTION_B], "free_text": null
        })
    );
    assert_eq!(replaced["answers"][1], first["answers"][1]);

    let cleared = patch(
        &pool,
        id,
        json!({"answers": [
            {"question_id": QUESTION, "selected_option_ids": [], "free_text": null},
            {"question_id": GENDER, "selected_option_ids": [WOMAN]}
        ]}),
        StatusCode::OK,
    )
    .await;
    assert_eq!(
        cleared["answers"],
        json!([{
            "id": first["answers"][1]["id"], "question_id": GENDER,
            "selected_option_ids": [WOMAN], "free_text": null
        }])
    );
    assert_eq!(get(&pool, id, StatusCode::OK).await, cleared);
}

#[sqlx::test]
async fn rejects_invalid_choices_and_foreign_form_references(pool: PgPool) {
    let draft = post(&pool, json!({"form_id": FORM}), StatusCode::CREATED).await;
    let id = draft["id"].as_str().unwrap();
    let (other_section, other_question): (Uuid, Uuid) = sqlx::query_as(
        "WITH f AS (INSERT INTO forms (title, description) VALUES ('Other', '') RETURNING id),
              s AS (INSERT INTO sections (form_id, title, position) SELECT id, 'Other', 1 FROM f RETURNING id)
         INSERT INTO questions (section_id, label, type, position)
         SELECT id, 'Other', 'multi_select', 1 FROM s RETURNING section_id, id",
    ).fetch_one(&pool).await.unwrap();
    for edit in [
        json!({"current_section_id": other_section}),
        json!({"answers": [{"question_id": other_question}]}),
        json!({"answers": [{"question_id": Uuid::nil()}]}),
        json!({"answers": [{"question_id": QUESTION, "selected_option_ids": [WOMAN]}]}),
        json!({"answers": [{"question_id": QUESTION, "selected_option_ids": [Uuid::nil()]}]}),
        json!({"answers": [{"question_id": QUESTION, "selected_option_ids": [OPTION_A, OPTION_A]}]}),
        json!({"answers": [{"question_id": GENDER, "selected_option_ids": [WOMAN, MAN]}]}),
        json!({"answers": [{"question_id": GENDER, "selected_option_ids": [MAN], "free_text": "Both"}]}),
        json!({"answers": [{"question_id": AGE, "free_text": "Custom"}]}),
        json!({"answers": [{"question_id": QUESTION, "free_text": "a\0b"}]}),
        json!({"answers": [{"question_id": QUESTION}, {"question_id": QUESTION}]}),
    ] {
        let error = patch(&pool, id, edit, StatusCode::UNPROCESSABLE_ENTITY).await;
        assert!(error["error"].is_string());
    }
    patch(&pool, "invalid", json!({}), StatusCode::BAD_REQUEST).await;
    patch(
        &pool,
        &Uuid::nil().to_string(),
        json!({}),
        StatusCode::NOT_FOUND,
    )
    .await;
    assert_eq!(get(&pool, id, StatusCode::OK).await, draft);
}

#[sqlx::test]
async fn oversized_json_leaves_the_draft_unchanged(pool: PgPool) {
    let draft = post(&pool, json!({"form_id": FORM}), StatusCode::CREATED).await;
    let id = draft["id"].as_str().unwrap();
    patch(
        &pool,
        id,
        json!({"answers": [{"question_id": QUESTION, "free_text": "x".repeat(1024 * 1024)}]}),
        StatusCode::PAYLOAD_TOO_LARGE,
    )
    .await;
    assert_eq!(get(&pool, id, StatusCode::OK).await, draft);
}

#[sqlx::test]
async fn failed_batch_restores_answers_selections_section_and_timestamp(pool: PgPool) {
    let draft = post(&pool, json!({"form_id": FORM}), StatusCode::CREATED).await;
    let id = draft["id"].as_str().unwrap();
    let before = patch(
        &pool,
        id,
        json!({"answers": [
            {"question_id": QUESTION, "free_text": "Before", "selected_option_ids": [OPTION_A]}
        ]}),
        StatusCode::OK,
    )
    .await;
    patch(
        &pool,
        id,
        json!({"current_section_id": NEXT_SECTION, "answers": [
            {"question_id": QUESTION, "free_text": "After", "selected_option_ids": [OPTION_B]},
            {"question_id": NEXT_QUESTION, "selected_option_ids": [OPTION_A]}
        ]}),
        StatusCode::UNPROCESSABLE_ENTITY,
    )
    .await;
    assert_eq!(get(&pool, id, StatusCode::OK).await, before);
}

#[sqlx::test]
async fn locked_submission_is_rechecked_after_concurrent_completion(pool: PgPool) {
    let draft = post(&pool, json!({"form_id": FORM}), StatusCode::CREATED).await;
    let id = draft["id"].as_str().unwrap();
    let uuid = Uuid::parse_str(id).unwrap();
    let mut tx = pool.begin().await.unwrap();
    sqlx::query("SELECT id FROM submissions WHERE id = $1 FOR UPDATE")
        .bind(uuid)
        .execute(&mut *tx)
        .await
        .unwrap();
    let update = patch(
        &pool,
        id,
        json!({"answers": [
            {"question_id": QUESTION, "free_text": "Too late"}
        ]}),
        StatusCode::CONFLICT,
    );
    let complete = async {
        // Wait until PostgreSQL confirms the competing request is queued behind this transaction.
        tokio::time::timeout(std::time::Duration::from_secs(5), async {
            loop {
                let waiting: bool = sqlx::query_scalar(
                    "SELECT EXISTS (SELECT FROM pg_locks WHERE NOT granted
                                    AND pg_backend_pid() = ANY(pg_blocking_pids(pid)))",
                )
                .fetch_one(&mut *tx)
                .await
                .unwrap();
                if waiting {
                    break;
                }
                tokio::time::sleep(std::time::Duration::from_millis(10)).await;
            }
        })
        .await
        .unwrap();
        sqlx::query(
            "UPDATE submissions SET status = 'completed', completed_at = now() WHERE id = $1",
        )
        .bind(uuid)
        .execute(&mut *tx)
        .await
        .unwrap();
        tx.commit().await.unwrap();
    };
    tokio::join!(update, complete);
    let completed = get(&pool, id, StatusCode::OK).await;
    assert_eq!(completed["status"], "completed");
    assert_eq!(completed["answers"], json!([]));
    assert_eq!(completed["updated_at"], draft["updated_at"]);
}

#[sqlx::test]
async fn creates_anonymous_drafts_at_the_first_position(pool: PgPool) {
    sqlx::query("UPDATE sections SET position = 0 WHERE id = $1")
        .bind(NEXT_SECTION)
        .execute(&pool)
        .await
        .unwrap();
    let draft = post(&pool, json!({"form_id": FORM}), StatusCode::CREATED).await;
    let id = draft["id"].as_str().unwrap();
    assert!(!Uuid::parse_str(id).unwrap().is_nil());
    assert_eq!(draft["form_id"], json!(FORM));
    assert_eq!(draft["current_section_id"], json!(NEXT_SECTION));
    assert_eq!(draft["status"], "draft");
    assert_eq!(draft.get("user_id"), Some(&Value::Null));
    assert_eq!(draft.get("completed_at"), Some(&Value::Null));
    assert_eq!(draft["answers"], json!([]));
    let created: DateTime<Utc> = serde_json::from_value(draft["created_at"].clone()).unwrap();
    let updated: DateTime<Utc> = serde_json::from_value(draft["updated_at"].clone()).unwrap();
    assert_eq!(created, updated);
    assert_eq!(get(&pool, id, StatusCode::OK).await, draft);

    let another = post(&pool, json!({"form_id": FORM}), StatusCode::CREATED).await;
    assert_ne!(another["id"], draft["id"]);
}

#[sqlx::test]
async fn resumes_with_saved_answers_and_only_this_submissions_selections(pool: PgPool) {
    let draft = post(&pool, json!({"form_id": FORM}), StatusCode::CREATED).await;
    let id: Uuid = serde_json::from_value(draft["id"].clone()).unwrap();
    let other = post(&pool, json!({"form_id": FORM}), StatusCode::CREATED).await;
    let other_id: Uuid = serde_json::from_value(other["id"].clone()).unwrap();
    assert_eq!(draft["current_section_id"], json!(FIRST_SECTION));

    let text_only: Uuid = sqlx::query_scalar(
        "INSERT INTO answers (submission_id, question_id, free_text) VALUES ($1, $2, $3) RETURNING id",
    ).bind(id).bind(NEXT_QUESTION).bind("My own words").fetch_one(&pool).await.unwrap();
    let selection: Uuid = sqlx::query_scalar(
        "INSERT INTO answers (submission_id, question_id) VALUES ($1, $2) RETURNING id",
    )
    .bind(id)
    .bind(QUESTION)
    .fetch_one(&pool)
    .await
    .unwrap();
    sqlx::query(
        "INSERT INTO answer_options (answer_id, question_id, option_id)
                 VALUES ($1, $2, $3), ($1, $2, $4)",
    )
    .bind(selection)
    .bind(QUESTION)
    .bind(OPTION_B)
    .bind(OPTION_A)
    .execute(&pool)
    .await
    .unwrap();
    sqlx::query("INSERT INTO answers (submission_id, question_id, free_text) VALUES ($1, $2, 'Separate draft')")
        .bind(other_id).bind(QUESTION).execute(&pool).await.unwrap();
    sqlx::query("UPDATE submissions SET current_section_id = $1 WHERE id = $2")
        .bind(NEXT_SECTION)
        .bind(id)
        .execute(&pool)
        .await
        .unwrap();

    let resumed = get(&pool, &id.to_string(), StatusCode::OK).await;
    assert_eq!(resumed["current_section_id"], json!(NEXT_SECTION));
    assert_eq!(
        resumed["answers"],
        json!([
            {"id": selection, "question_id": QUESTION, "free_text": null, "selected_option_ids": [OPTION_A, OPTION_B]},
            {"id": text_only, "question_id": NEXT_QUESTION, "free_text": "My own words", "selected_option_ids": []}
        ])
    );
}

#[sqlx::test]
async fn rejects_invalid_ids_missing_resources_and_sectionless_forms(pool: PgPool) {
    let bad = post(
        &pool,
        json!({"form_id": "invalid"}),
        StatusCode::BAD_REQUEST,
    )
    .await;
    assert_eq!(bad, json!({"error": "Bad Request"}));
    assert_eq!(get(&pool, "invalid", StatusCode::BAD_REQUEST).await, bad);
    let missing = post(
        &pool,
        json!({"form_id": Uuid::nil()}),
        StatusCode::NOT_FOUND,
    )
    .await;
    assert_eq!(missing, json!({"error": "Not Found"}));
    assert_eq!(
        get(&pool, &Uuid::nil().to_string(), StatusCode::NOT_FOUND).await,
        missing
    );

    let empty: Uuid = sqlx::query_scalar(
        "INSERT INTO forms (title, description) VALUES ('Empty', '') RETURNING id",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    let conflict = post(&pool, json!({"form_id": empty}), StatusCode::CONFLICT).await;
    assert_eq!(conflict, json!({"error": "Conflict"}));
    let count: i64 = sqlx::query_scalar("SELECT count(*) FROM submissions")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(count, 0);
    let list = Request::builder()
        .uri("/api/submissions".parse().unwrap())
        .finish();
    assert_eq!(
        call(&pool, list, StatusCode::METHOD_NOT_ALLOWED).await,
        json!({"error": "Method Not Allowed"})
    );
}

#[sqlx::test]
async fn rejects_oversized_answers_without_writing(pool: PgPool) {
    let draft = post(&pool, json!({"form_id": FORM}), StatusCode::CREATED).await;
    let id = draft["id"].as_str().unwrap();
    let too_many: Vec<Value> = (1..=101u128)
        .map(|n| json!({"question_id": Uuid::from_u128(n)}))
        .collect();
    for (edit, message) in [
        (
            json!({"answers": [{"question_id": QUESTION, "free_text": "x".repeat(2001)}]}),
            "Free text must be at most 2000 characters",
        ),
        (
            json!({"answers": too_many}),
            "A save may include at most 100 answers",
        ),
    ] {
        let error = patch(&pool, id, edit, StatusCode::UNPROCESSABLE_ENTITY).await;
        assert_eq!(error, json!({"error": message}));
    }
    assert_eq!(get(&pool, id, StatusCode::OK).await, draft);
}
