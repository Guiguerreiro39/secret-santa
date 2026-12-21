# Family Secret Santa — Agent Instructions

## Monorepo Layout & Sub-Package Guides

- **Backend (`apps/api`, `@secret-santa/api`):** Hono + Zod OpenAPI 3.1 + Drizzle ORM (PostgreSQL 17 / lazy PGlite) + BullMQ + Nodemailer. Follow [`apps/api/AGENTS.md`](./apps/api/AGENTS.md) and [`apps/api/CODING_STANDARDS.md`](./apps/api/CODING_STANDARDS.md).
- **Frontend (`apps/web`, `@secret-santa/web`):** Zero-React Effect v4 + `@effect/ui` SSR + Tailwind CSS v4 + Biome. Follow [`apps/web/AGENTS.md`](./apps/web/AGENTS.md), [`apps/web/CODING_STANDARDS.md`](./apps/web/CODING_STANDARDS.md), and [`DESIGN.md`](./DESIGN.md).
- **End-to-End Suite (`e2e/`, `@secret-santa/e2e`):** Full-stack Playwright + Mailpit tests (`pnpm test:e2e`).
- **Docker Compose (`docker-compose.yml`):** Local PostgreSQL 17 (`:5432`), Redis 7 (`:6379`), Mailpit (`:1025` SMTP / `:8025` HTTP API & UI), plus `migrate`, `api` (`:9999`), `worker` (internal health/metrics `:9091`), and `web` (`:3000`).

## Core Commands & Quality Gates

- **Typecheck / Lint / Unit Tests / Build:** `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`
- **OpenAPI Client Sync:** `pnpm sync:openapi` (dumps OpenAPI 3.1.0 from `apps/api` and regenerates `apps/web/src/shared/api/generated/client.ts`)
- **Database Migrations:** `pnpm db:generate`, `pnpm db:migrate`
- **Bounded State-Machine Model Check:** `node --experimental-strip-types docs/models/secret-santa.tla.ts` (and `--self-check-bug` to verify negative detection)
- **Live Verification Harness:** Read [`.agents/skills/verify-secret-santa/SKILL.md`](./.agents/skills/verify-secret-santa/SKILL.md) and run `.agents/skills/verify-secret-santa/scripts/verify.sh all` (or `launch` -> `doctor` -> `drive` -> `cleanup`) before opening a PR or claiming full-stack work is verified.

## Agent skills

### Issue tracker

Issues and specs are tracked in GitHub Issues (`Guiguerreiro39/secret-santa`) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical triage roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md`, `PRODUCT.md`, and `docs/adr/` at the repo root). See `docs/agents/domain.md`.

### Runtime verification skill

Project-local live verification lives in [`.agents/skills/verify-secret-santa/SKILL.md`](./.agents/skills/verify-secret-santa/SKILL.md) with its feature map in [`.agents/skills/verify-secret-santa/features/README.md`](./.agents/skills/verify-secret-santa/features/README.md). Keep it updated whenever routes, auth cookies, email delivery, SSE events, or env vars change.
