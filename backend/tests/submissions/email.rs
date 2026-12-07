use super::{FORM, get, patch, post};
use poem::http::StatusCode;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

async fn draft_id(pool: &PgPool) -> Uuid {
    let draft = post(pool, json!({"form_id": FORM}), StatusCode::CREATED).await;
    serde_json::from_value(draft["id"].clone()).unwrap()
}

async fn associated_user(pool: &PgPool, id: Uuid) -> (Uuid, String) {
    sqlx::query_as(
        "SELECT u.id, u.email FROM submissions s JOIN users u ON u.id = s.user_id WHERE s.id = $1",
    )
    .bind(id)
    .fetch_one(pool)
    .await
    .unwrap()
}

#[sqlx::test]
async fn associates_trimmed_email_and_updates_the_same_user(pool: PgPool) {
    let id = draft_id(&pool).await;
    let path = format!("{id}/email");
    let initial = get(&pool, &id.to_string(), StatusCode::OK).await;
    for skipped in [json!({}), json!({"email": null})] {
        assert_eq!(
            patch(&pool, &path, skipped, StatusCode::OK).await,
            json!({"id": id})
        );
    }
    assert_eq!(get(&pool, &id.to_string(), StatusCode::OK).await, initial);

    let address = json!({"email": "  Client+one@Example.com  "});
    let (first, retry) = tokio::join!(
        patch(&pool, &path, address.clone(), StatusCode::OK),
        patch(&pool, &path, address.clone(), StatusCode::OK)
    );
    assert_eq!(first, json!({"id": id}));
    assert_eq!(first, retry);
    let (user, email) = associated_user(&pool, id).await;
    assert_eq!(email, "Client+one@Example.com");
    let linked = get(&pool, &id.to_string(), StatusCode::OK).await;
    assert_eq!(linked["user_id"], json!(user));
    assert_ne!(linked["updated_at"], initial["updated_at"]);
    for unchanged in [address, json!({"email": null})] {
        patch(&pool, &path, unchanged, StatusCode::OK).await;
        assert_eq!(get(&pool, &id.to_string(), StatusCode::OK).await, linked);
    }
    assert_eq!(
        patch(
            &pool,
            &path,
            json!({"email": "changed@example.net"}),
            StatusCode::OK
        )
        .await,
        json!({"id": id})
    );
    assert_eq!(
        associated_user(&pool, id).await,
        (user, String::from("changed@example.net"))
    );
    let users: i64 = sqlx::query_scalar("SELECT count(*) FROM users")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(users, 1);
}

#[sqlx::test]
async fn identical_addresses_on_different_submissions_stay_independent(pool: PgPool) {
    let first = draft_id(&pool).await;
    let second = draft_id(&pool).await;
    for id in [first, second] {
        patch(
            &pool,
            &format!("{id}/email"),
            json!({"email": "shared@example.com"}),
            StatusCode::OK,
        )
        .await;
    }
    let (first_user, _) = associated_user(&pool, first).await;
    let (second_user, _) = associated_user(&pool, second).await;
    assert_ne!(first_user, second_user);
    patch(
        &pool,
        &format!("{first}/email"),
        json!({"email": "new@example.com"}),
        StatusCode::OK,
    )
    .await;
    assert_eq!(
        associated_user(&pool, second).await,
        (second_user, String::from("shared@example.com"))
    );
}

#[sqlx::test]
async fn rejects_invalid_addresses_and_unknown_submissions_without_writing(pool: PgPool) {
    let id = draft_id(&pool).await;
    let initial = get(&pool, &id.to_string(), StatusCode::OK).await;
    for email in [
        "   ",
        "no-at-sign",
        "a@@example.com",
        "a b@example.com",
        "me@.com",
        "Name <me@example.com>",
    ] {
        let error = patch(
            &pool,
            &format!("{id}/email"),
            json!({"email": email}),
            StatusCode::UNPROCESSABLE_ENTITY,
        )
        .await;
        assert_eq!(error, json!({"error": "Enter a valid email address"}));
    }
    let valid = json!({"email": "test@example.com"});
    let missing = patch(
        &pool,
        &format!("{}/email", Uuid::nil()),
        valid.clone(),
        StatusCode::NOT_FOUND,
    )
    .await;
    assert_eq!(missing, json!({"error": "Not Found"}));
    patch(&pool, "invalid/email", valid, StatusCode::BAD_REQUEST).await;
    assert_eq!(get(&pool, &id.to_string(), StatusCode::OK).await, initial);
    let users: i64 = sqlx::query_scalar("SELECT count(*) FROM users")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(users, 0);
}

#[sqlx::test]
async fn completed_submission_preserves_its_associated_email(pool: PgPool) {
    let id = draft_id(&pool).await;
    let path = format!("{id}/email");
    patch(
        &pool,
        &path,
        json!({"email": "original@example.com"}),
        StatusCode::OK,
    )
    .await;
    sqlx::query("UPDATE submissions SET status = 'completed', completed_at = now() WHERE id = $1")
        .bind(id)
        .execute(&pool)
        .await
        .unwrap();
    let before = get(&pool, &id.to_string(), StatusCode::OK).await;
    let original_user = associated_user(&pool, id).await;
    let error = patch(
        &pool,
        &path,
        json!({"email": "changed@example.com"}),
        StatusCode::CONFLICT,
    )
    .await;
    assert_eq!(error, json!({"error": "Conflict"}));
    assert_eq!(associated_user(&pool, id).await, original_user);
    assert_eq!(get(&pool, &id.to_string(), StatusCode::OK).await, before);
}
