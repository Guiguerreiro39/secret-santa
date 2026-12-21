# Create & unlock a Secret Santa List

An Organizer visits the festive landing page, creates a passphrase-protected Secret Santa List with zero account registration, lands immediately unlocked on `/lists/:id` with a one-time manage link reminder, and can later lock and unlock the list using the List Passphrase.

## Sub-features

- `list-create`: Create a Secret Santa List on `/` with name, optional exchange date, budget, holiday message, and List Passphrase.
- `manage-link-callout`: Display the one-time `Bookmark Your Private Manage Link` banner (`data-testid="manage-link-banner"`) and copy the URL.
- `lock-and-gate`: Lock the list to revoke the browser's `HttpOnly` session cookie and display `Unlock Secret Santa List`.
- `passphrase-reject-and-unlock`: Reject an incorrect List Passphrase with an inline error and unlock cleanly with the valid passphrase.

## How to get to it (user POV)

- Open `http://localhost:3000/` in a browser to fill the **Create New Secret Santa List** card.
- Navigate directly to `/lists/:id` or paste a list ID into **Open Existing List** on `/` to reach the Passphrase Unlock Gate when locked.

## Driving it with Playwright & Mailpit

Preconditions: `.agents/skills/verify-secret-santa/scripts/verify.sh doctor` passes and Chromium context has `clipboard-read` / `clipboard-write` permissions.

- **Create list**: Navigate to `/`, fill `List Name`, `Exchange Date (optional)`, `Budget (optional)`, `Holiday Message (optional)`, and `List Passphrase`, then click `Create Secret Santa List` -> URL matches `/lists/<uuid>` and heading shows the list name.
- **Copy manage link**: Inside `data-testid="manage-link-banner"`, click `Copy Manage Link` -> button transitions to `Manage Link Copied`.
- **Lock list**: Click `Lock List` in the workspace header -> heading `Unlock Secret Santa List` renders.
- **Wrong passphrase**: Fill `List Passphrase` with an invalid phrase and click `Unlock List` -> inline error `Incorrect List Passphrase. Please try again.` appears and gate stays active.
- **Valid passphrase**: Fill `List Passphrase` with the list's passphrase and click `Unlock List` -> management workspace unlocks and renders the list heading.

## Gotchas

- `NODE_ENV=production` marks the `secret_santa_session` cookie `Secure`; always visit `http://localhost:3000` (not a non-localhost IP) so Chromium stores and sends the session cookie.
- The unlock endpoint is rate-limited to 10 attempts per minute per IP/list (`INVALID_PASSPHRASE` tests should submit once per unique list ID).
