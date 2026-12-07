# Running the app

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
