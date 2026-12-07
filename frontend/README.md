# Frontend

From `frontend/`, run `bun install --frozen-lockfile` and `bun run dev`. Open the URL printed by Bun.

| Command                | Purpose                                            |
| ---------------------- | -------------------------------------------------- |
| `bun run lint`         | Lint with Oxlint                                   |
| `bun run format`       | Format with Oxfmt                                  |
| `bun run format:check` | Check formatting                                   |
| `bun run typecheck`    | Check TypeScript                                   |
| `bun run build`        | Type-check and bundle the static site into `dist/` |

To add a shadcn/ui component, run `bunx --bun shadcn@latest add <component>`. Components go in `src/components/ui/`.
