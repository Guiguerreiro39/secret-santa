# Secret Santa API (`apps/api`)

Backend workspace package (`@secret-santa/api`) for the Family Secret Santa monorepo.

- **Issue tracker, ADRs, and domain glossary:** See the repository root [AGENTS.md](../../AGENTS.md), [GLOSSARY.md](../../GLOSSARY.md), [PRODUCT.md](../../PRODUCT.md), and `docs/adr/`.
- **Coding standards:** [CODING_STANDARDS.md](./CODING_STANDARDS.md).

## Architecture Rules

- **Strict layer direction (`modules -> core <- infra`):** Enforced by ESLint (`eslint.config.mjs`). Feature modules under `src/modules/` depend only on `src/core/` ports and helpers; `src/infra/` implements those ports and is wired in `src/infra/container.ts`.
- **Zero module-load side effects:** `parseEnv()`, `createContainer()`, and `createApp()` never connect sockets, bind ports, or read `process.env` at import time.
- **Typed errors & OpenAPI:** Every domain and transport error uses `AppError` subclasses (`src/core/errors.ts`). All HTTP endpoints are registered with `@hono/zod-openapi` so `/doc` and `pnpm openapi:dump` remain the single source of truth for `@secret-santa/web`'s generated client.
- **Database & local testing:** Drizzle ORM on PostgreSQL 17 with lazy in-memory PGlite (`DATABASE_URL` unset in tests/dev).
- **No user accounts or object storage:** Organizer authorization uses per-list passphrase verification backed by signed `HttpOnly` cookies (`secret_santa_session`), and there is no S3/`StoragePort` layer.
