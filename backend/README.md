# Rust backend

From the `backend` directory, start the development database and API with a current Rust toolchain and Docker Compose.

```sh
docker compose up -d --wait db
cargo run
```

## Local backend checks

Run the checks from `backend/`. By default, rustup uses the local `rust-toolchain.toml` to select Rust 1.88.0 and install rustfmt and Clippy as needed.

If you use the GNU linker on 64-bit x86 Windows, install the matching tools once and select that toolchain for your PowerShell session.

```powershell
rustup toolchain install 1.88.0-x86_64-pc-windows-gnu --profile minimal --component rustfmt --component clippy
$env:RUSTUP_TOOLCHAIN = '1.88.0-x86_64-pc-windows-gnu'
```

Run these checks on any supported platform.

```sh
cargo fmt --all --check
cargo check --locked --all-targets
cargo clippy --locked --all-targets -- -D warnings
```

## Questionnaire API

`GET /api/forms` lists form summaries in title order. `GET /api/forms/:id` returns the form with sections, questions, and options in position order. A malformed UUID returns HTTP 400 and a missing form returns HTTP 404.

Run `cargo test --locked` from `backend/` with PostgreSQL running. The SQLx integration tests use `DATABASE_URL` and need a role that can create test databases. Each test runs against its own migrated database.

## Anonymous submissions

The resume UUID grants access to the submission. Submission responses use `Cache-Control: no-store`. The API accepts JSON request bodies up to 1 MiB and returns HTTP 413 for larger bodies.

`POST /api/submissions` accepts `{"form_id":"<uuid>"}`. It returns HTTP 201 with the draft and a `Location` header containing its resume URL. The draft starts at the form's lowest section position. A missing form returns 404, and a form with no sections returns 409.

`GET /api/submissions/:id` returns the submission metadata, including `current_section_id`, and its `answers` in questionnaire order. Each answer includes its ID, `question_id`, nullable `free_text`, and `selected_option_ids` in option order. A malformed identifier returns 400 and an unknown submission returns 404.

`PATCH /api/submissions/:id` saves a draft and returns its updated representation with HTTP 200. Both top-level fields are optional.

```json
{
  "current_section_id": "8b1e8780-6a84-4f20-8b20-000000000002",
  "answers": [
    {
      "question_id": "8b1e8780-6a84-4f20-8b30-000000000001",
      "selected_option_ids": ["8b1e8780-6a84-4f20-8b40-000000000101"],
      "free_text": "Something else I want to discuss"
    }
  ]
}
```

Each listed question replaces its previous answer. To clear an answer, send its `question_id` with no selections and no nonblank text. Omitted questions retain their answers. A section-only update retains all answers, and an empty patch leaves the draft unchanged.

Single-select questions accept one option or one custom response. Multi-select questions can combine options and text when allowed. Drafts may have unanswered required questions. Invalid choices or a section from another form return 422. Completed submissions return 409. A failed patch rolls back the entire save, including the resume position and timestamp.

### Optional email

`PATCH /api/submissions/:id/email` accepts `{"email":"client@example.com"}` and returns HTTP 200 with `{"id":"<resume UUID>"}`. The address is trimmed before validation. The first address creates a user for this draft. Later edits update that same user, and different drafts may use the same address independently.

Omitting `email` or sending `null` skips the update and returns the resume UUID. A blank or malformed address returns 422, a missing submission returns 404, and a completed submission returns 409.

### Completion

`POST /api/submissions/:id/complete` takes no request body. It returns HTTP 200 with the completed submission once all required questions have valid answers. Optional questions and email may be left blank. Missing or invalid answers return 422 and keep the submission in draft.

Retrying completion returns the same submission and timestamps. Answer, section, and email edits to a completed submission return 409.
