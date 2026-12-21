# Secret Santa verification map

This directory is the maintained source for verifying the user-facing behavior of **Family Secret Santa**. Read this index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Run `.agents/skills/verify-secret-santa/scripts/verify.sh launch` to start Docker Compose (`postgres`, `redis`, `mailpit`), apply Drizzle migrations, and launch built `api` (`:9999`), `worker` (`:9091`), and `web` SSR (`:3000`).
- Run `.agents/skills/verify-secret-santa/scripts/verify.sh doctor` and confirm all processes, `/health`, `/ready`, `/doc`, SSR `/`, and Mailpit `/api/v1/messages` pass.
- Never drive an instance that was not started by this verification run.
- Use unique run-scoped list names and participant email addresses (`+<runId>@northpole.test`) so repeated runs stay isolated in PostgreSQL and Mailpit.

## Driving conventions

- Prefer accessible ARIA roles, labels, headings, and explicit `data-testid` attributes over CSS classes or DOM positions.
- Drive through `http://localhost:3000` (not `127.0.0.1` or non-local hosts) so `Secure` organizer session cookies work in Chromium under `NODE_ENV=production`.
- Always verify side effects across process boundaries (Mailpit HTTP API `http://localhost:8025/api/v1/messages`, SSE updates in the Organizer tab, and incognito `/reveal/:token` contexts).
- Preserve all proof artifacts under `.verification/evidence/<run-id>/`; never delete evidence during cleanup.

## Proof and skip reporting

- Capture user actions and resulting state, not only final screens.
- Browser proof includes zero `console.error` / `pageerror` entries, desktop (`1280x800`) and mobile (`390x844`) overflow checks, and screenshots saved to `.verification/evidence/<run-id>/screenshots/`.
- Email proof inspects the real Mailpit message payload (`Subject`, `HTML`, `Text`, valid `/reveal/:token` href, and zero recipient-name leakage).
- Report any unreachable path with the attempted command and unmet precondition; never weaken a journey to make it pass.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior, followed by exactly four H2 sections in order: `Sub-features`, `How to get to it (user POV)`, `Driving it with Playwright & Mailpit`, and `Gotchas`.

## Features

- [Create & unlock a Secret Santa List](./create-and-unlock-list.md) covers landing page creation, one-time Copy Manage Link banner, locking, passphrase rejection, and unlocking.
- [Participant roster & draw](./roster-and-draw.md) covers adding 3+ Draft Participants, triggering Draw & Send Emails, Mailpit email verification, and Spoiler Shield toggles.
- [Gift reveal & live SSE status](./gift-reveal-and-sse.md) covers anti-prefetch GET, two-step Unwrap animation, revisit + Replay Animation, and real-time SSE badge updates on `/lists/:id`.
- [Post-draw mutations & themes](./post-draw-mutations.md) covers Cycle Splice selective email delivery, revoked-link handling, Snowy Morning / Christmas Eve Hearth themes, and mobile layout.
