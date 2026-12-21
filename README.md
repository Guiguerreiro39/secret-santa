# Family Secret Santa

A cozy, account-free family Secret Santa web application. An **Organizer** creates a passphrase-protected **Secret Santa List** (`/` -> `/lists/:id`), adds **Participants** with optional gift hints, runs a single Hamiltonian-cycle draw, dispatches festive HTML **Reveal Link** emails asynchronously via BullMQ + SMTP, tracks live delivery and unwrap status over Server-Sent Events (SSE), and handles latecomers or dropouts with minimal disruption (**Cycle Splice**, **Cycle Collapse**, **Redraw**, **Reset to Draft**). **Participants** open their private `/reveal/:token` link with zero login to unwrap an animated Christmas gift box.

## Monorepo Layout

```text
secret-santa/
├── apps/
│   ├── api/                 # @secret-santa/api — Hono + Zod OpenAPI 3.1 + Drizzle (PostgreSQL 17 / PGlite) + BullMQ + Nodemailer
│   └── web/                 # @secret-santa/web — Zero-React Effect v4 + @effect/ui SSR + Tailwind CSS v4 (Cozy Storybook North Pole)
├── e2e/                     # @secret-santa/e2e — Full-stack Playwright + Mailpit end-to-end suite
├── docs/
│   ├── adr/                 # Architecture Decision Records (0001–0005)
│   ├── agents/              # Issue tracker, triage label, and domain conventions
│   └── models/
│       └── secret-santa.tla.ts  # Bounded BFS state-machine model check
├── .agents/skills/
│   └── verify-secret-santa/ # Live runtime verification skill, harness script, and feature map
├── docker-compose.yml       # PostgreSQL 17, Redis 7, Mailpit, migrate, API, Worker, and Web SSR
├── DESIGN.md                # Symlink -> apps/web/DESIGN.md (single-source OKLCH design system)
├── GLOSSARY.md              # Canonical domain vocabulary
└── PRODUCT.md               # Product charter, scope posture, and business invariants
```

## Prerequisites

- **Node.js** `>= 22.19.0`
- **pnpm** `10.19.0` (via Corepack or standalone)
- **Docker** (for PostgreSQL 17, Redis 7, and Mailpit in local development and live E2E verification)

## Quick Start (Local Development)

1. **Install dependencies:**

   ```bash
   pnpm install
   ```

2. **Start local infrastructure (PostgreSQL 17, Redis 7, Mailpit):**

   ```bash
   docker compose up -d --wait postgres redis mailpit
   ```

3. **Apply database migrations:**

   ```bash
   pnpm db:migrate
   ```

4. **Start the API, BullMQ worker, and Web SSR server** (in separate terminals):

   ```bash
   # Terminal 1 — Hono OpenAPI server (http://localhost:9999)
   # Point SMTP at local Mailpit if you want emails captured at http://localhost:8025:
   EMAIL_PROVIDER=smtp SMTP_HOST=localhost SMTP_PORT=1025 REDIS_URL=redis://localhost:6379 pnpm dev:api

   # Terminal 2 — Standalone BullMQ email worker (processes send_reveal_invite jobs)
   EMAIL_PROVIDER=smtp SMTP_HOST=localhost SMTP_PORT=1025 REDIS_URL=redis://localhost:6379 WORKER_METRICS_PORT=9091 pnpm dev:worker

   # Terminal 3 — Effect UI Vite + SSR server & /api/* streaming proxy (http://localhost:3000)
   pnpm dev:web
   ```

   > Without `REDIS_URL` or `SMTP_HOST`, `pnpm dev:api` falls back to an in-process queue and console email logger (`EMAIL_PROVIDER=console`) for lightweight single-process hacking.

5. **Or run the full containerized stack with Docker Compose:**

   ```bash
   docker compose up --build
   ```

   - Web UI: `http://localhost:3000`
   - API & OpenAPI Scalar Reference: `http://localhost:9999/reference` (`GET /doc` for OpenAPI 3.1.0 JSON)
   - Mailpit Web UI: `http://localhost:8025`

## Inspecting Delivered Emails (Mailpit)

Local development and E2E runs deliver SMTP mail to **Mailpit** (`localhost:1025`):

- **Web inbox UI:** `http://localhost:8025`
- **HTTP JSON API:** `http://localhost:8025/api/v1/messages` (list messages) and `http://localhost:8025/api/v1/message/<id>` (full HTML/Text body)

Each **Reveal Link** email is rendered as responsive festive HTML + plain text without leaking the recipient's name in the message body.

## Production Environment Variables

In production (`NODE_ENV=production`), `apps/api/src/env.ts` strictly validates required configuration at startup (see [`apps/api/.env.example`](./apps/api/.env.example) and [`apps/web/.env.example`](./apps/web/.env.example)):

### API & Worker (`@secret-santa/api`)

| Variable | Required in prod | Description |
| --- | --- | --- |
| `NODE_ENV` | Yes (`production`) | Enables strict env validation, `Secure` session cookies, and production logging |
| `DATABASE_URL` | Yes | PostgreSQL 17 connection URL (`postgresql://...`) |
| `REDIS_URL` | Yes | Redis connection URL (`redis://...` or `rediss://...`) for BullMQ, rate limiting, and SSE pub/sub |
| `APP_SECRET` | Yes | Random secret (`>= 32` chars; must not be the dev default) used for signing organizer cookies and encrypting reveal tokens (`AES-256-GCM`) |
| `APP_PUBLIC_URL` | Yes | Public `http://` or `https://` origin used to build emailed `/reveal/:token` URLs |
| `EMAIL_PROVIDER` | Defaults to `smtp` | `smtp` in production (`console` / `memory` for dev/test) |
| `SMTP_HOST` | Yes (when `smtp`) | Production SMTP relay hostname |
| `SMTP_PORT` | No (default `1025`) | SMTP port (e.g., `587` for STARTTLS or `465` for implicit TLS) |
| `SMTP_SECURE` | No (default `false`) | Set `true` for implicit TLS (`465`), `false` for STARTTLS (`587`) |
| `SMTP_USER` | Paired with `SMTP_PASS` | Optional SMTP authentication username (must be set together with `SMTP_PASS`) |
| `SMTP_PASS` | Paired with `SMTP_USER` | Optional SMTP authentication password (must be set together with `SMTP_USER`) |
| `SMTP_FROM` | No | Sender address (default: `Secret Santa <santa@northpole.local>`) |
| `WORKER_EMBEDDED` | No (default `false`) | Run standalone `worker` process in production (`node dist/src/worker.js`); set `true` only for single-process deployments |
| `CORS_ORIGINS` | Optional | Comma-separated allowed origins (leave empty when web SSR proxies `/api/*` on the same origin) |

### Web SSR (`@secret-santa/web`)

| Variable | Default | Description |
| --- | --- | --- |
| `HOST` / `PORT` | `0.0.0.0` / `3000` | Web SSR bind address and port |
| `API_INTERNAL_URL` | `http://localhost:9999` | Upstream URL for the `/api/*` unbuffered reverse proxy (including SSE) |
| `SSR_RENDER_BUDGET_MS` | `500` | Soft budget for per-request SSR rendering |

## Testing, Formal Model Check & Verification

### Workspace Checks

```bash
pnpm typecheck      # Strict TypeScript check across api, web, and e2e
pnpm lint           # ESLint (api) + Biome --error-on-warnings & FSD boundaries (web)
pnpm test           # Vitest unit & server suites (PGlite for api, happy-dom/Effect for web)
pnpm build          # Production bundles for api and web SSR
pnpm sync:openapi   # Dump OpenAPI 3.1.0 from api and regenerate web's typed Effect client
```

### Bounded State-Machine Model Check

Verify cycle conservation, single-giver **Cycle Splice** / **Cycle Collapse**, token rotation, and stale-email suppression invariants across all reachable states:

```bash
# Exhaustive bounded BFS verification (expects PASS)
node --experimental-strip-types docs/models/secret-santa.tla.ts

# Negative self-check proving the invariant catches an intentional stale-token bug (expects non-zero exit)
node --experimental-strip-types docs/models/secret-santa.tla.ts --self-check-bug
```

### Live Full-Stack Playwright + Mailpit E2E & Verification Harness

The project ships a repeatable live verification harness at [`.agents/skills/verify-secret-santa/SKILL.md`](./.agents/skills/verify-secret-santa/SKILL.md):

```bash
# Install Playwright Chromium once (if not already present)
pnpm --filter @secret-santa/e2e exec playwright install chromium

# One-command full live verification: launch Postgres/Redis/Mailpit + built API/Worker/Web -> doctor -> probes + model check + Playwright E2E -> cleanup
.agents/skills/verify-secret-santa/scripts/verify.sh all
```

Or step by step:

```bash
.agents/skills/verify-secret-santa/scripts/verify.sh launch
.agents/skills/verify-secret-santa/scripts/verify.sh doctor
.agents/skills/verify-secret-santa/scripts/verify.sh drive
.agents/skills/verify-secret-santa/scripts/verify.sh cleanup
```

You can also run `pnpm test:e2e` directly against an already-running stack (configured via `E2E_BASE_URL` and `E2E_MAILPIT_URL`). Proof artifacts (HTTP probes, model-check output, Playwright logs, and desktop/mobile light/dark screenshots) are preserved under `.verification/evidence/`.

## Key Documentation

- **Product Charter & Business Invariants:** [`PRODUCT.md`](./PRODUCT.md)
- **Domain Glossary:** [`GLOSSARY.md`](./GLOSSARY.md)
- **Design System (Cozy Storybook North Pole):** [`DESIGN.md`](./DESIGN.md)
- **ADRs:** [`docs/adr/`](./docs/adr/)
- **Backend & Frontend Standards:** [`apps/api/CODING_STANDARDS.md`](./apps/api/CODING_STANDARDS.md), [`apps/web/CODING_STANDARDS.md`](./apps/web/CODING_STANDARDS.md)
