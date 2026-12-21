# List ID and passphrase access control instead of user accounts

We replace `hono-open-api`'s Better Auth user-account system (`/api/auth/*`, `/api/v1/me`, `/login`) with per-list access control powered by an unguessable UUIDv4 list ID and a per-list **List Passphrase**, implemented behind a dedicated `OrganizerAuthPort` and `requireListAccess` middleware.

## Considered Options
- **Preserve Better Auth email+password accounts:** Rejected by product direction—family organizers should be able to spin up a Secret Santa list in seconds without registering and maintaining user accounts.
- **Unprotected secret manage URL only (no passphrase):** Rejected because a leaked or casually shared manage URL would immediately expose every family pairing.

## Consequences
- Passphrases are hashed per list with Node's `crypto.scrypt` + random 16-byte salt and verified with `crypto.timingSafeEqual`; `POST /api/v1/lists/:id/unlock` is rate-limited via `RateLimiterPort`.
- Creating or unlocking a list issues an `HttpOnly`, `SameSite=Lax`, `Path=/` (`Secure` in production) HMAC-SHA256 signed session cookie (keyed from `APP_SECRET`) holding a versioned JSON payload `{ v: 1, lists: [{ id, exp }] }` capped at 10 recent lists, enabling seamless cookie forwarding across SSR `/lists/:id`, API `/api/v1/lists/:id/*`, and SSE `/api/v1/lists/:id/live`.
- List metadata, participants, and assignments are never returned before unlock; calling `POST /api/v1/lists/:id/lock` removes that list from the cookie immediately.
