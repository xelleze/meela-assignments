use std::collections::HashSet;

use email_address::{EmailAddress, Options};
use sqlx::{PgConnection, PgExecutor, PgPool};
use uuid::Uuid;

use crate::{
    error::SaveError,
    models::{AnswerPatch, QuestionType, Submission, SubmissionPatch, SubmissionStatus},
};

const MAX_ANSWERS_PER_SAVE: usize = 100;
const MAX_FREE_TEXT_CHARS: usize = 2_000;

pub(crate) async fn get<'e>(db: impl PgExecutor<'e>, id: Uuid) -> sqlx::Result<Submission> {
    sqlx::query_as(include_str!("submission.sql"))
        .bind(id)
        .fetch_one(db)
        .await
}

#[derive(sqlx::FromRow)]
struct LockedSubmission {
    form_id: Uuid,
    user_id: Option<Uuid>,
    status: SubmissionStatus,
}

async fn lock_submission(db: &mut PgConnection, id: Uuid) -> sqlx::Result<LockedSubmission> {
    sqlx::query_as("SELECT form_id, user_id, status FROM submissions WHERE id = $1 FOR UPDATE")
        .bind(id)
        .fetch_one(db)
        .await
}

async fn lock_draft(db: &mut PgConnection, id: Uuid) -> Result<LockedSubmission, SaveError> {
    let draft = lock_submission(db, id).await?;
    if matches!(draft.status, SubmissionStatus::Completed) {
        return Err(SaveError::Completed);
    }
    Ok(draft)
}

pub(crate) async fn complete(pool: &PgPool, id: Uuid) -> Result<Submission, SaveError> {
    let mut tx = pool.begin().await?;
    let submission = lock_submission(&mut tx, id).await?;
    if matches!(submission.status, SubmissionStatus::Draft) {
        validate_for_completion(&mut tx, id, submission.form_id).await?;
        sqlx::query(
            "UPDATE submissions SET status = 'completed',
             completed_at = statement_timestamp(), updated_at = statement_timestamp()
             WHERE id = $1",
        )
        .bind(id)
        .execute(&mut *tx)
        .await?;
    }
    let submission = get(&mut *tx, id).await?;
    tx.commit().await?;
    Ok(submission)
}

#[derive(sqlx::FromRow)]
struct QuestionRules {
    kind: QuestionType,
    allow_free_text: bool,
}

impl QuestionRules {
    fn validate<'a>(
        &self,
        free_text: Option<&'a str>,
        option_count: usize,
        required: bool,
    ) -> Result<Option<&'a str>, SaveError> {
        let text = free_text.filter(|value| !value.trim().is_empty());
        if text.is_some_and(|value| value.chars().count() > MAX_FREE_TEXT_CHARS) {
            return Err(SaveError::Invalid(
                "Free text must be at most 2000 characters",
            ));
        }
        if text.is_some_and(|value| value.contains('\0')) {
            return Err(SaveError::Invalid(
                "Free text cannot contain a null character",
            ));
        }
        if text.is_some() && !self.allow_free_text {
            return Err(SaveError::Invalid(
                "This question does not accept free text",
            ));
        }
        if matches!(self.kind, QuestionType::SingleSelect)
            && option_count + usize::from(text.is_some()) > 1
        {
            return Err(SaveError::Invalid(
                "Choose one option or enter custom text for a single-select question",
            ));
        }
        if required && option_count == 0 && text.is_none() {
            return Err(SaveError::Invalid(
                "Answer all required questions before completing the submission",
            ));
        }
        Ok(text)
    }
}

#[derive(sqlx::FromRow)]
struct CompletionAnswer {
    #[sqlx(flatten)]
    rules: QuestionRules,
    required: bool,
    free_text: Option<String>,
    #[sqlx(try_from = "i64")]
    option_count: usize,
}

async fn validate_for_completion(
    db: &mut PgConnection,
    id: Uuid,
    form_id: Uuid,
) -> Result<(), SaveError> {
    let answers = sqlx::query_as::<_, CompletionAnswer>(
        "SELECT q.type AS kind, q.allow_free_text, q.required, a.free_text,
                (SELECT count(*) FROM answer_options WHERE answer_id = a.id) AS option_count
         FROM sections s
         JOIN questions q ON q.section_id = s.id
         LEFT JOIN answers a ON a.question_id = q.id AND a.submission_id = $1
         WHERE s.form_id = $2
         ORDER BY s.position, q.position
         FOR SHARE OF q, s",
    )
    .bind(id)
    .bind(form_id)
    .fetch_all(db)
    .await?;
    for answer in answers {
        answer.rules.validate(
            answer.free_text.as_deref(),
            answer.option_count,
            answer.required,
        )?;
    }
    Ok(())
}

pub(crate) async fn set_email(
    pool: &PgPool,
    id: Uuid,
    email: Option<&str>,
) -> Result<(), SaveError> {
    let mut tx = pool.begin().await?;
    let draft = lock_draft(&mut tx, id).await?;
    if let Some(email) = email {
        let address = EmailAddress::parse_with_options(
            email.trim(),
            Options::default()
                .without_display_text()
                .without_domain_literal()
                .with_required_tld(),
        )
        .map_err(|_| SaveError::Invalid("Enter a valid email address"))?;
        let changed_user = match draft.user_id {
            Some(user_id) => {
                sqlx::query_scalar::<_, Uuid>(
                    "UPDATE users SET email = $2 WHERE id = $1 AND email <> $2 RETURNING id",
                )
                .bind(user_id)
                .bind(address.as_str())
                .fetch_optional(&mut *tx)
                .await?
            }
            None => Some(
                sqlx::query_scalar::<_, Uuid>("INSERT INTO users (email) VALUES ($1) RETURNING id")
                    .bind(address.as_str())
                    .fetch_one(&mut *tx)
                    .await?,
            ),
        };
        if let Some(user_id) = changed_user {
            sqlx::query("UPDATE submissions SET user_id = $2, updated_at = statement_timestamp() WHERE id = $1")
                .bind(id).bind(user_id).execute(&mut *tx).await?;
        }
    }
    tx.commit().await?;
    Ok(())
}

pub(crate) async fn save(
    pool: &PgPool,
    id: Uuid,
    patch: SubmissionPatch,
) -> Result<Submission, SaveError> {
    // Each answer runs several queries while the submission row is locked.
    if patch.answers.len() > MAX_ANSWERS_PER_SAVE {
        return Err(SaveError::Invalid("A save may include at most 100 answers"));
    }
    let mut tx = pool.begin().await?;
    let draft = lock_draft(&mut tx, id).await?;

    if patch.current_section_id.is_some() || !patch.answers.is_empty() {
        let updated = sqlx::query(
            "UPDATE submissions s
             SET current_section_id = COALESCE($2, s.current_section_id), updated_at = statement_timestamp()
             WHERE s.id = $1 AND ($2::uuid IS NULL OR EXISTS (
                 SELECT 1 FROM sections WHERE id = $2 AND form_id = s.form_id
             ))",
        )
        .bind(id).bind(patch.current_section_id).execute(&mut *tx).await?;
        if updated.rows_affected() == 0 {
            return Err(SaveError::Invalid(
                "Current section must belong to this form",
            ));
        }
    }

    let mut seen = HashSet::new();
    for answer in patch.answers {
        if !seen.insert(answer.question_id) {
            return Err(SaveError::Invalid("Each question may appear only once"));
        }
        replace_answer(&mut tx, id, draft.form_id, answer).await?;
    }
    let submission = get(&mut *tx, id).await?;
    tx.commit().await?;
    Ok(submission)
}

async fn replace_answer(
    db: &mut PgConnection,
    submission: Uuid,
    form: Uuid,
    answer: AnswerPatch,
) -> Result<(), SaveError> {
    let question = answer.question_id;
    let rules: QuestionRules = sqlx::query_as(
        "SELECT q.type AS kind, q.allow_free_text FROM questions q
         JOIN sections s ON s.id = q.section_id
         WHERE q.id = $1 AND s.form_id = $2 FOR SHARE OF q, s",
    )
    .bind(question)
    .bind(form)
    .fetch_optional(&mut *db)
    .await?
    .ok_or(SaveError::Invalid("Question must belong to this form"))?;

    let options = answer.selected_option_ids;
    let text = rules.validate(answer.free_text.as_deref(), options.len(), false)?;
    if options.is_empty() && text.is_none() {
        sqlx::query("DELETE FROM answers WHERE submission_id = $1 AND question_id = $2")
            .bind(submission)
            .bind(question)
            .execute(&mut *db)
            .await?;
        return Ok(());
    }

    let answer_id: Uuid = sqlx::query_scalar(
        "INSERT INTO answers (submission_id, question_id, free_text) VALUES ($1, $2, $3)
         ON CONFLICT (submission_id, question_id) DO UPDATE SET free_text = EXCLUDED.free_text
         RETURNING id",
    )
    .bind(submission)
    .bind(question)
    .bind(text)
    .fetch_one(&mut *db)
    .await?;
    sqlx::query("DELETE FROM answer_options WHERE answer_id = $1")
        .bind(answer_id)
        .execute(&mut *db)
        .await?;
    if options.is_empty() {
        return Ok(());
    }
    let inserted = sqlx::query(
        "INSERT INTO answer_options (answer_id, question_id, option_id)
         SELECT $1, question_id, id FROM question_options WHERE question_id = $2 AND id = ANY($3)",
    )
    .bind(answer_id)
    .bind(question)
    .bind(&options)
    .execute(&mut *db)
    .await?;
    if inserted.rows_affected() != options.len() as u64 {
        return Err(SaveError::Invalid(
            "Selected options must be distinct and belong to this question",
        ));
    }
    Ok(())
}
