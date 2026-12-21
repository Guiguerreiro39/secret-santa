# Dual hash plus encrypted reveal tokens and two-step unwrap

Each **Assignment** stores both `reveal_token_hash` (SHA-256 unique index for O(1) lookup) and `reveal_token_encrypted` (AES-256-GCM ciphertext keyed via HKDF from `APP_SECRET` with info `"secret-santa:reveal-token:v1"`), and the public reveal flow splits metadata fetch (`GET /api/v1/reveal/:token`) from explicit reveal (`POST /api/v1/reveal/:token/unwrap`).

## Considered Options
- **Hash-only storage (rotate token on every resend):** Rejected because resending an email would invalidate earlier emails still sitting in a family member's inbox.
- **Plaintext token column or token in Redis queue payloads:** Rejected because DB snapshots or BullMQ job histories would expose live reveal links.
- **Auto-reveal on `GET /api/v1/reveal/:token`:** Rejected because email security scanners and chat link-preview crawlers prefetch GET URLs, prematurely stamping `revealed_at` or leaking names.

## Consequences
- Resending an email preserves the existing working **Reveal Link**, while reassignment (Cycle Splice, Cycle Collapse, Redraw) or editing a participant's email rotates the token, immediately returning `404` on old links and resetting `revealed_at = null`.
- Async email queue payloads contain IDs only (`{ listId, participantId, deliveryVersion, noticeType }`); the worker decrypts at send time and guards DB status updates with an optimistic `WHERE` predicate matching `delivery_version` and `email_status = 'pending'`.
- `GET /api/v1/reveal/:token` returns `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow` and never leaks the recipient before `POST .../unwrap`.
