# Running the app

**Note:** I leaned into the frontend. The backend (Rust/Poem + PostgreSQL) stores drafts, validates answers and tracks the resume position. The UUID in `/intake/<id>` is the only key, as the brief allows. Most of the effort went into the resume experience: saving on Continue/Back with retries and offline handling, an optional save-your-place popup with the resume link, a "Welcome back" overview that shows what's missing, and review before submitting. Screenshots are in [`screenshots/`](screenshots/).

You need [Docker](https://www.docker.com/), [rustup](https://rustup.rs/) and [Bun](https://bun.sh/).

1. Start the database and the API (port 3005). Migrations and the questionnaire seed run on startup.

   ```sh
   cd backend
   docker compose up -d --wait db
   cargo run
   ```

2. In a second terminal, start the frontend. It proxies `/api` to the backend.

   ```sh
   cd frontend
   bun install --frozen-lockfile
   bun run dev
   ```

3. Open http://localhost:3000.

To resume an intake, reopen the app in the same browser, or open the `/intake/<id>` link shown after the first section.
