use poem::{Endpoint, EndpointExt, Request, http::StatusCode};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

const ONBOARDING: &str = "/api/forms/8b1e8780-6a84-4f20-8b10-000000000001";

async fn get(pool: &PgPool, path: &str, status: StatusCode) -> Value {
    let response = backend::app()
        .data(pool.clone())
        .get_response(Request::builder().uri(path.parse().unwrap()).finish())
        .await;
    assert_eq!(response.status(), status, "GET {path}");
    assert_eq!(
        response.content_type(),
        Some("application/json; charset=utf-8")
    );
    response.into_body().into_json().await.unwrap()
}

#[sqlx::test]
async fn lists_summaries_and_scopes_detail_to_one_form(pool: PgPool) {
    let id: Uuid = sqlx::query_scalar(
        "INSERT INTO forms (title, description) VALUES ('Another form', 'Empty') RETURNING id",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    let list = get(&pool, "/api/forms", StatusCode::OK).await;
    assert_eq!(
        list,
        json!([
            {"id": id, "title": "Another form", "description": "Empty"},
            {"id": "8b1e8780-6a84-4f20-8b10-000000000001", "title": "Client onboarding",
             "description": "Your wellbeing, background, and therapist preferences."}
        ])
    );
    let form = get(&pool, &format!("/api/forms/{id}"), StatusCode::OK).await;
    assert_eq!(
        form,
        json!({"id": id, "title": "Another form", "description": "Empty", "sections": []})
    );
}

#[sqlx::test]
async fn retrieves_the_complete_seeded_questionnaire(pool: PgPool) {
    let form = get(&pool, ONBOARDING, StatusCode::OK).await;
    assert_eq!(form["title"], "Client onboarding");
    let sections = form["sections"].as_array().unwrap();
    assert_eq!(sections.len(), 3);
    let expected = [
        (
            "Your wellbeing",
            vec![
                ("multi_select", true, true, 8),
                ("multi_select", true, true, 10),
            ],
        ),
        (
            "About you",
            vec![
                ("single_select", true, false, 6),
                ("single_select", true, true, 3),
            ],
        ),
        (
            "Therapist preferences",
            vec![("multi_select", false, true, 6)],
        ),
    ];
    for (section, (title, questions)) in sections.iter().zip(expected) {
        assert_eq!(section["title"], title);
        let actual = section["questions"].as_array().unwrap();
        assert_eq!(actual.len(), questions.len());
        for (question, (kind, required, free_text, count)) in actual.iter().zip(questions) {
            assert_eq!(question["type"], kind);
            assert_eq!(question["required"], required);
            assert_eq!(question["allow_free_text"], free_text);
            assert_eq!(question["options"].as_array().unwrap().len(), count);
        }
    }
    let first = &sections[0]["questions"][0];
    assert_eq!(first["label"], "What do you need help with?");
    assert_eq!(
        first["options"][0],
        json!({
            "id": "8b1e8780-6a84-4f20-8b40-000000000101", "label": "ADHD/ADD", "position": 1
        })
    );
}

#[sqlx::test]
async fn orders_each_level_by_position(pool: PgPool) {
    // Reverse the seeded positions so insertion order and UUID order are both wrong.
    sqlx::raw_sql(
        "UPDATE sections SET position = 100 - position;
         UPDATE questions SET position = 100 - position;
         UPDATE question_options SET position = 100 - position;",
    )
    .execute(&pool)
    .await
    .unwrap();
    let form = get(&pool, ONBOARDING, StatusCode::OK).await;
    let sections = form["sections"].as_array().unwrap();
    assert_eq!(sections[0]["title"], "Therapist preferences");
    assert_eq!(
        sections[2]["questions"][0]["label"],
        "What do you want to work on or learn in therapy?"
    );
    assert_eq!(
        sections[2]["questions"][0]["options"][0]["label"],
        "Find balance"
    );
    fn assert_ordered(items: &[Value]) {
        assert!(items.windows(2).all(|pair| {
            pair[0]["position"].as_i64().unwrap() < pair[1]["position"].as_i64().unwrap()
        }));
    }
    assert_ordered(sections);
    for section in sections {
        let questions = section["questions"].as_array().unwrap();
        assert_ordered(questions);
        for question in questions {
            assert_ordered(question["options"].as_array().unwrap());
        }
    }
}

#[sqlx::test]
async fn keeps_sections_and_questions_with_no_children(pool: PgPool) {
    sqlx::raw_sql(
        "DELETE FROM question_options;
         DELETE FROM questions WHERE section_id = (SELECT id FROM sections WHERE title = 'About you');",
    )
    .execute(&pool)
    .await
    .unwrap();
    let form = get(&pool, ONBOARDING, StatusCode::OK).await;
    assert_eq!(form["sections"][1]["questions"], json!([]));
    assert_eq!(form["sections"][0]["questions"][0]["options"], json!([]));
}

#[sqlx::test]
async fn distinguishes_invalid_uuid_from_missing_form(pool: PgPool) {
    let invalid = get(&pool, "/api/forms/not-a-uuid", StatusCode::BAD_REQUEST).await;
    assert_eq!(invalid, json!({"error": "Bad Request"}));
    let missing = get(
        &pool,
        &format!("/api/forms/{}", Uuid::nil()),
        StatusCode::NOT_FOUND,
    )
    .await;
    assert_eq!(missing, json!({"error": "Not Found"}));
}
