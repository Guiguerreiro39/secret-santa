# `@secret-santa/api`

Hono + Zod OpenAPI 3.1 + Drizzle ORM (PostgreSQL 17 / lazy PGlite) backend for the Family Secret Santa application.

## Scripts

Run from the repo root (or inside `apps/api`):

- `pnpm --filter @secret-santa/api dev` — start API dev server on port `9999`
- `pnpm --filter @secret-santa/api dev:worker` — start standalone BullMQ worker process
- `pnpm --filter @secret-santa/api typecheck` — TypeScript strict check
- `pnpm --filter @secret-santa/api lint` — ESLint (including `modules -> core <- infra` boundary rules)
- `pnpm --filter @secret-santa/api test` — Vitest unit test suite (lazy in-memory PGlite)
- `pnpm --filter @secret-santa/api test:integration` — integration suite against PostgreSQL 17 & Redis (`docker compose up -d --wait postgres redis`)
- `pnpm --filter @secret-santa/api openapi:dump` — dump OpenAPI 3.1.0 JSON to stdout without binding a port
- `pnpm --filter @secret-santa/api build` — compile production bundle to `dist/`

## Endpoints

- `GET /` — service metadata
- `GET /health` — liveness probe
- `GET /ready` — PostgreSQL + optional Redis readiness probe
- `GET /metrics` — Prometheus metrics (excluded from `/doc`, optional bearer protection via `METRICS_TOKEN`)
- `GET /doc` & `GET /reference` — OpenAPI 3.1.0 specification and Scalar API reference
