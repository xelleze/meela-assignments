use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use uuid::Uuid;

#[derive(Serialize)]
pub(crate) struct HelloResponse {
    pub hello: String,
}

#[derive(Clone, Serialize)]
pub(crate) struct ErrorResponse {
    pub error: &'static str,
}

#[derive(Serialize, FromRow)]
pub(crate) struct FormSummary {
    id: Uuid,
    title: String,
    description: String,
}

#[derive(Serialize, FromRow)]
pub(crate) struct Questionnaire {
    #[sqlx(flatten)]
    #[serde(flatten)]
    form: FormSummary,
    #[sqlx(json)]
    sections: Vec<Section>,
}

#[derive(Serialize, Deserialize)]
struct Section {
    id: Uuid,
    title: String,
    position: i32,
    questions: Vec<Question>,
}

#[derive(Serialize, Deserialize)]
struct Question {
    id: Uuid,
    label: String,
    #[serde(rename = "type")]
    question_type: QuestionType,
    required: bool,
    allow_free_text: bool,
    position: i32,
    options: Vec<QuestionOption>,
}

#[derive(Serialize, Deserialize, sqlx::Type)]
#[sqlx(type_name = "text", rename_all = "snake_case")]
#[serde(rename_all = "snake_case")]
pub(crate) enum QuestionType {
    SingleSelect,
    MultiSelect,
}

#[derive(Serialize, Deserialize)]
struct QuestionOption {
    id: Uuid,
    label: String,
    position: i32,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct CreateSubmission {
    pub form_id: Uuid,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SubmissionEmailPatch {
    pub email: Option<String>,
}

#[derive(Serialize)]
pub(crate) struct ResumeSubmission {
    pub id: Uuid,
}

#[derive(Serialize, sqlx::Type)]
#[sqlx(type_name = "text", rename_all = "snake_case")]
#[serde(rename_all = "snake_case")]
pub(crate) enum SubmissionStatus {
    Draft,
    Completed,
}

#[derive(Serialize, FromRow)]
pub(crate) struct Submission {
    pub id: Uuid,
    form_id: Uuid,
    user_id: Option<Uuid>,
    current_section_id: Uuid,
    status: SubmissionStatus,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
    completed_at: Option<DateTime<Utc>>,
    #[sqlx(json)]
    answers: Vec<SavedAnswer>,
}

#[derive(Serialize, Deserialize)]
struct SavedAnswer {
    id: Uuid,
    question_id: Uuid,
    free_text: Option<String>,
    selected_option_ids: Vec<Uuid>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SubmissionPatch {
    pub current_section_id: Option<Uuid>,
    #[serde(default)]
    pub answers: Vec<AnswerPatch>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct AnswerPatch {
    pub question_id: Uuid,
    pub free_text: Option<String>,
    #[serde(default)]
    pub selected_option_ids: Vec<Uuid>,
}
