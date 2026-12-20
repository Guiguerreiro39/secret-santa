# Product Charter

## Target Users & Core Problem
- **Organizers** coordinating a family or friend-group Secret Santa want zero-friction setup (no account registration) paired with private list management (unique list URL + passphrase), automated email delivery, live reveal tracking, and painless handling of latecomers or dropouts.
- **Participants** want a frictionless, joyful holiday moment: click one personal email link with zero login, unwrap a playful Christmas gift animation, and see who they are buying for (plus any gift hint).

## Scope Posture & Non-Goals
- **Current stage:** MVP (hold & polish — high visual craft and bulletproof draw/email invariants).
- **Explicitly out of scope (post-v1):**
  - Full user accounts, OAuth/social login, or password recovery.
  - Couple/household exclusion constraints ("A cannot draw B") and multi-year history rules.
  - Anonymous giver–recipient chat or structured multi-item wishlists.
  - Native SMS/WhatsApp delivery (manual Copy Reveal Link covers fallback sharing).
  - File/avatar uploads and multi-organizer co-management.

## Business Rules & Invariants
1. **Strict list privacy:** Only an Organizer with the unique list ID and valid List Passphrase can read or mutate list metadata, participants, assignments, or reveal links.
2. **Valid cycle guarantee:** A Drawn list always has at least 3 Participants forming one single Hamiltonian cycle (zero self-draws, zero 2-person mutual swaps).
3. **Minimal-disruption post-draw edits:** Adding a Participant to a Drawn list executes a Cycle Splice (affecting 1 giver, preferring unrevealed givers); removing a Participant at `n >= 4` executes a Cycle Collapse (affecting 1 giver); removing at `n == 3` is blocked (`409`) with guidance to add someone or Reset to Draft.
4. **Anti-prefetch reveal:** Viewing a Reveal Link (`GET`) never marks a Participant as revealed or leaks the recipient name before an explicit Unwrap (`POST`).
5. **Spoiler-safe management:** Assignments are hidden behind a Spoiler Shield by default so participating Organizers never accidentally spoil their own match.
6. **Zero stale links:** Rotating or deleting an Assignment immediately revokes old Reveal Links and prevents in-flight email jobs from delivering superseded links.

## Decision Tie-Breakers
1. **Delightful clarity over feature density:** A joyful flow any relative can finish on mobile beats crowded admin controls.
2. **Preserve surprise at all costs:** Never leak pairings in link previews, unauthenticated responses, or default organizer screens.
3. **Strict starter-architecture fidelity:** Remove unused starter features cleanly while upholding `hono-open-api` and `effect-ui-open-api` structural boundaries and quality gates.
