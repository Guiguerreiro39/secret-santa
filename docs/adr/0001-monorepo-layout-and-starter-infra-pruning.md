# Monorepo layout and starter infrastructure pruning

We combine `hono-open-api` (`apps/api`) and `effect-ui-open-api` (`apps/web`) plus Playwright (`e2e/`) in a single pnpm workspace monorepo with one unified `docker-compose.yml`, while completely removing starter demo modules (`tasks`, `files`, `showcase`) and unused object-storage infrastructure (`StoragePort`, `/_storage/*`, `@aws-sdk/client-s3*`, RustFS).

## Considered Options
- **Keep dormant S3/storage plumbing:** Rejected because Secret Santa has no file uploads and dead infrastructure violates the requirement to strip default starter functionality cleanly.
- **Separate repositories:** Rejected because a unified workspace keeps OpenAPI schema dumps (`openapi:dump` -> `openapigen`), shared Compose services (PostgreSQL, Redis, Mailpit), and E2E verification synchronized in a single PR.

## Consequences
- Both apps preserve their exact internal architecture, lint rules, and coding standards (`apps/api` hexagonal `modules -> core <- infra`; `apps/web` zero-React Effect UI FSD + TEA + OKLCH `theme-hygiene.test.ts`).
- Unused starter UI primitives are removed from `apps/web/src/shared/ui/` so the 100%-active-import hygiene check remains meaningful without `/showcase`.
