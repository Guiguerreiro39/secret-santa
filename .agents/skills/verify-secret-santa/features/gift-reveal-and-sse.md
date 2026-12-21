# Gift reveal & live SSE status

A Participant opens their personal `/reveal/:token` link with zero login, sees a sealed Christmas gift box without prematurely marking the assignment revealed, clicks to unwrap an animated reveal showing their recipient and gift hint, and triggers a live SSE status update on the Organizer's `/lists/:id` screen.

## Sub-features

- `anti-prefetch-sealed`: Loading `GET /reveal/:token` renders the sealed gift box and keeps the Participant's status `Unopened` on `/lists/:id`.
- `two-step-unwrap`: Clicking `Unwrap Your Secret Santa` calls `POST /api/v1/reveal/:token/unwrap`, animates the gift box, and reveals `data-testid="revealed-recipient-name"` and `data-testid="revealed-gift-hint"`.
- `live-sse-revealed`: Without reloading `/lists/:id`, the Organizer sees the Participant's badge switch from `Unopened` to `Revealed` and the counter advance to `1 / 3`.
- `revisit-and-replay`: Reloading `/reveal/:token` renders the revealed keepsake card immediately alongside a working `Replay Animation` button.

## How to get to it (user POV)

- Click the **Unwrap Your Secret Santa Gift** CTA in the delivered email (or paste the `/reveal/:token` URL into an incognito browser tab).

## Driving it with Playwright & Mailpit

Preconditions: A Drawn list open in the Organizer browser context (`data-testid="live-status-pill"` shows `Live`) and 3 Reveal Links extracted from Mailpit.

- **Open sealed link in incognito**: Create a fresh browser context (`browser.newContext()`) and navigate to one Participant's `/reveal/:token` -> `Merry Christmas, <Giver>!` and `data-testid="reveal-gift-box"` are visible, `data-testid="reveal-recipient-card"` has count `0`, and the Organizer row still displays `Unopened` (`0 / 3`).
- **Unwrap gift**: Click `Unwrap Your Secret Santa` -> `data-testid="reveal-recipient-card"` displays a non-self recipient name and matching `Gift Hint`, and `Replay Animation` becomes visible after the 1.8s animation settles.
- **Verify live SSE**: Without reloading the Organizer page, assert the Participant's row contains `Revealed` and `data-testid="delivery-summary-strip"` contains `1 / 3`.
- **Revisit & replay**: Reload the recipient page -> keepsake card renders immediately without sealed CTA; click `Replay Animation` -> animation replays and settles back on the revealed keepsake card.

## Gotchas

- Never open `/reveal/:token` inside the Organizer's browser context when proving unauthenticated access; always use a separate `browser.newContext()`.
- The unwrap animation takes ~1.8s unless `prefers-reduced-motion: reduce` is enabled; wait for `Replay Animation` to become visible rather than using hardcoded sleeps.
