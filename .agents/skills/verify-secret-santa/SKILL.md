---
name: verify-secret-santa
description: Verify the Family Secret Santa full-stack web app (PostgreSQL 17, Redis, Mailpit, Hono OpenAPI API, BullMQ worker, and Effect UI SSR web server) via Playwright E2E, Mailpit HTTP API, SSE, and HTTP probes. Use before opening a PR, after editing routes, auth, draw/email jobs, SSE, or UI flows, or whenever proving end-to-end Secret Santa behavior against the live stack.
---

# Verify Secret Santa

Scripted live verification harness for **Family Secret Santa** (`@secret-santa/api`, `@secret-santa/web`, and `@secret-santa/e2e`). Drives the built production stack against real PostgreSQL 17, Redis, and Mailpit (SMTP + HTTP inspection API) and preserves proof artifacts under `.verification/evidence/`.

## Surfaces & Isolation

- **Primary surface:** Web SSR + browser UI on `http://localhost:3000` (`apps/web/dist/server/index.js`), proxying `/api/*` (including SSE `/api/v1/lists/:id/live`) to the Hono OpenAPI API on `http://localhost:9999`.
- **Secondary surfaces:**
  - API server (`apps/api/dist/src/index.js`): `http://localhost:9999` (`/health`, `/ready`, `/doc`, `/reference`, `/metrics`, `/api/v1/*`)
  - BullMQ worker (`apps/api/dist/src/worker.js`): `http://localhost:9091/health` (processes `send_reveal_invite` jobs over Redis and delivers SMTP mail to Mailpit)
  - Mailpit: SMTP `localhost:1025`, HTTP UI & API `http://localhost:8025` (`/api/v1/messages`)
- **Isolation:** `verify.sh launch` refuses to double-drive if `WEB_PORT`, `API_PORT`, or `WORKER_METRICS_PORT` is already listening. Override `WEB_PORT`, `API_PORT`, and `WORKER_METRICS_PORT` if running alongside a dev server. E2E tests use unique run-scoped list names and participant email addresses (`+<runId>@northpole.test`) so concurrent or repeated runs never collide in PostgreSQL or Mailpit.
- **Cookie note:** Always drive the web UI via `http://localhost:<WEB_PORT>` (not a non-localhost LAN IP) when running with `NODE_ENV=production`, because organizer sessions use `HttpOnly; SameSite=Lax; Secure` cookies and Chromium treats `localhost` as a trustworthy origin.

## Launch

Start Docker Compose dependencies (`postgres`, `redis`, `mailpit`), build `@secret-santa/api` and `@secret-santa/web`, apply Drizzle migrations, and boot the built `api`, `worker`, and `web` processes:

```bash
.agents/skills/verify-secret-santa/scripts/verify.sh launch
```

Optional flags and environment overrides:
- `--skip-build` — skip `pnpm build` if `dist/` is already fresh.
- `WEB_PORT=3000`, `API_PORT=9999`, `WORKER_METRICS_PORT=9091`, `MAILPIT_HTTP_PORT=8025`, `MAILPIT_SMTP_PORT=1025`

`launch` only exits `0` once all five readiness checks succeed:
1. `GET http://localhost:$API_PORT/health` -> `200`
2. `GET http://localhost:$API_PORT/ready` -> `200` (PostgreSQL + Redis ready)
3. `GET http://localhost:$WORKER_METRICS_PORT/health` -> `200` (BullMQ worker + Redis ready)
4. `GET http://localhost:$WEB_PORT/health` -> `200`
5. `GET http://localhost:$MAILPIT_HTTP_PORT/api/v1/messages` -> `200`

## Doctor

Run a read-only check before driving or whenever anything looks off:

```bash
.agents/skills/verify-secret-santa/scripts/verify.sh doctor
```

Verifies:
- Recorded PIDs in `.verification/run/pids/` (`api.pid`, `worker.pid`, `web.pid`) are alive.
- API `/health`, `/ready`, and `/doc` (OpenAPI 3.1.0 JSON with `/api/v1/lists` paths) respond `200`.
- Worker `/health` reports `ok`.
- Web `/health` returns `200` and SSR `GET /` returns `200` HTML containing `Family Secret Santa Workshop`.
- Mailpit `/api/v1/messages` returns `200`.

## Drive

Run the full verification drive against the launched stack (or run `all` to execute `launch` -> `doctor` -> `drive` -> `cleanup` in one shot):

```bash
# Against an already-launched stack:
.agents/skills/verify-secret-santa/scripts/verify.sh drive

# End-to-end single command with automatic cleanup trap:
.agents/skills/verify-secret-santa/scripts/verify.sh all
```

`drive` executes:
1. `doctor` pre-flight check.
2. Live HTTP & SSR probes recorded to `.verification/evidence/<run-id>/probes.txt`.
3. Bounded TLA-style state-machine model check (`node --experimental-strip-types docs/models/secret-santa.tla.ts`) recorded to `.verification/evidence/<run-id>/model-check.txt`.
4. Full-stack Playwright E2E suite (`pnpm test:e2e`) with `E2E_BASE_URL`, `E2E_MAILPIT_URL`, and `E2E_EVIDENCE_DIR` configured, exercising all mapped features in [`features/README.md`](./features/README.md).

You can also run a single Playwright test filter directly against a launched stack:

```bash
E2E_BASE_URL=http://localhost:3000 \
E2E_MAILPIT_URL=http://localhost:8025 \
pnpm --filter @secret-santa/e2e exec playwright test -g "Cycle Splice"
```

## Evidence

Proof artifacts are written to `.verification/evidence/<run-id>/` (gitignored via `.verification/`) and **always survive `cleanup`**:

- `probes.txt` — HTTP responses from `/health`, `/ready`, `/doc`, worker `/health`, web `/health`, SSR `/`, and Mailpit `/api/v1/messages`.
- `model-check.txt` — output of `docs/models/secret-santa.tla.ts` bounded BFS check.
- `playwright.log` — full Playwright E2E stdout/stderr and pass/fail counts.
- `screenshots/` — full-page desktop (`1280x800`) and mobile (`390x844`) captures in both **Snowy Morning** (light) and **Christmas Eve Hearth** (dark) themes across landing, drawn workspace, sealed reveal, unwrapped reveal, passphrase unlock gate, and revoked-link screen.
- `logs/` — captured `api.log`, `worker.log`, and `web.log` copied from `.verification/run/logs/` during `cleanup`.

### Proof standards
- Exercise real browser user journeys and real SMTP delivery through BullMQ + Mailpit (never internal setters or test-only bypass endpoints).
- Verify side effects alongside visible UI state: Mailpit message count/subjects/HTML links, anti-prefetch `Unopened` status on `GET /reveal/:token`, live SSE `Revealed` update without reload, and revoked-link `404` UI after Cycle Splice.
- Zero `console.error` or uncaught `pageerror` entries across all browser contexts.

## Cleanup

Tear down only the processes started by `launch` (by recorded PID, never `pkill`/`killall` by process name) and remove `.verification/run/` scratch state while keeping `.verification/evidence/` intact:

```bash
.agents/skills/verify-secret-santa/scripts/verify.sh cleanup
```

Flags:
- `--keep-infra` — leave Docker Compose `postgres`, `redis`, and `mailpit` running even if `launch` started them.
- `--stop-infra` — stop Docker Compose `postgres`, `redis`, and `mailpit` even if they were already running before `launch`.

## Helpers

- [`.agents/skills/verify-secret-santa/scripts/verify.sh`](./scripts/verify.sh) — executable harness supporting `launch`, `doctor`, `drive`, `cleanup`, and `all`.
- [`features/README.md`](./features/README.md) — maintained user-facing feature verification map.
