# Backend

From `backend/`, start PostgreSQL and the API. Migrations and the questionnaire seed run on startup, and the API listens on port 3005.

```sh
docker compose up -d --wait db
cargo run
```

`rust-toolchain.toml` pins Rust 1.88.0. To run the checks:

```sh
cargo fmt --all --check
cargo check --locked --all-targets
cargo clippy --locked --all-targets -- -D warnings
```
