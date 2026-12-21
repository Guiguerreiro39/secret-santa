# Participant roster & draw

On an unlocked Draft Secret Santa List, the Organizer adds at least 3 Participants with optional gift hints, triggers Draw & Send Emails to generate a single Hamiltonian cycle and dispatch festive HTML emails via BullMQ + SMTP, and inspects Assignments behind the Spoiler Shield.

## Sub-features

- `draft-add-participants`: Add Participants via `data-testid="add-participant-form"` until the 3-participant readiness threshold unlocks `Draw & Send Emails`.
- `draw-and-dispatch`: Confirm `Confirm Draw & Send` in the AlertDialog to transition the list to `Drawn` and enqueue `send_reveal_invite` jobs.
- `mailpit-delivery`: Deliver 3 festive HTML + text emails to Mailpit with valid `/reveal/:token` links and zero recipient-name leakage.
- `spoiler-shield`: Keep all Assignments masked (`Hidden behind Spoiler Shield`) by default, toggle individual rows (`Reveal assignment for <Name>`), and toggle `Reveal All Assignments`.

## How to get to it (user POV)

- Open an unlocked Draft `/lists/:id` page, fill the **Add a Participant** form, then click **Draw & Send Emails**.
- Inspect delivered emails in Mailpit at `http://localhost:8025` or query `GET http://localhost:8025/api/v1/messages`.

## Driving it with Playwright & Mailpit

Preconditions: An unlocked Draft list on `/lists/:id` with `data-testid="live-status-pill"` showing `Live`.

- **Add 3 Participants**: Fill `Participant Name`, `Email Address`, and `Gift Hint (optional)` inside `data-testid="add-participant-form"` and click `Add Participant` three times -> `Participant roster` lists all 3 names and emails and `Draw & Send Emails` becomes enabled.
- **Trigger draw**: Click `Draw & Send Emails`, then click `Confirm Draw & Send` inside `role="alertdialog"` -> `data-testid="drawn-assignments-section"` appears and `data-testid="delivery-summary-strip"` updates via SSE to `3 / 3` Emails Sent.
- **Verify Mailpit**: Poll `GET http://localhost:8025/api/v1/messages` and fetch each message via `/api/v1/message/:id` -> 3 emails exist with subject `Unwrap your Secret Santa Assignment for <listName>`, valid `http://localhost:3000/reveal/<token>` links in HTML & Text, and no other Participant's name leaked.
- **Verify Spoiler Shield**: Assert 3 `pairing-masked-*` pills; click `Reveal assignment for <Name>` to reveal 1 row, click `Hide assignment for <Name>` to re-mask; toggle `switch[name="Reveal All Assignments"]` to confirm 3 distinct assigned recipients (valid cycle) and toggle back off.

## Gotchas

- Because `verify.sh launch` runs `api` with `WORKER_EMBEDDED=false` and a separate `worker` process, email delivery requires both Redis and `worker` to be healthy; run `verify.sh doctor` if emails stay `Pending`.
- Emails use a 30-second per-participant resend cooldown (`RESEND_COOLDOWN_MS`); immediate manual resends right after initial draw will intentionally report cooldown feedback.
