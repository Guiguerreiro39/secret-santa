# Post-draw mutations & themes

After drawing, the Organizer can add a late Participant via Cycle Splice so only the newcomer and one existing giver receive emails while the affected giver's previous Reveal Link is immediately revoked, and every route supports desktop/mobile viewports and Snowy Morning / Christmas Eve Hearth themes with zero console errors.

## Sub-features

- `cycle-splice`: Click `Add Late Participant`, submit a 4th Participant, and verify `data-testid="mutation-feedback-banner"` names the single affected giver (preferring an unrevealed giver).
- `selective-mailpit-dispatch`: Verify Mailpit receives exactly 2 new messages — an `initial` invite for the newcomer and an `updated` notice for the single affected giver — and zero emails for unaffected givers.
- `revoked-old-link`: Open the affected giver's old `/reveal/:token` URL and verify `data-testid="reveal-not-found"` renders `This Reveal Link Is No Longer Active`, while their new Reveal Link unwraps cleanly to the newcomer.
- `theme-and-responsive`: Switch between `Christmas Eve Hearth` (`html.dark`) and `Snowy Morning` (light) on desktop (`1280x800`) and mobile (`390x844`) across `/`, `/lists/:id`, and `/reveal/:token` with zero horizontal overflow or console/page errors.

## How to get to it (user POV)

- On a Drawn `/lists/:id` page, click **Add Late Participant** in the **Drawn Assignments & Delivery** header.
- Use the **Theme settings** button in the top navigation bar (and **Open navigation menu** on mobile widths) to switch themes and navigate.

## Driving it with Playwright & Mailpit

Preconditions: A Drawn 3-Participant list where 1 Participant has already revealed and 2 remain unrevealed, with initial Mailpit message IDs and Reveal URLs recorded.

- **Splice 4th Participant**: Click `Add Late Participant`, fill `Participant Name`, `Email Address`, and `Gift Hint (optional)` inside `data-testid="add-late-participant-form"`, and click `Add & Splice Into Cycle` -> `data-testid="mutation-feedback-banner"` states `Cycle Splice complete!` and names one of the two unrevealed givers; `Emails Sent` reaches `4 / 4`.
- **Verify selective Mailpit emails**: Poll Mailpit excluding initial message IDs -> exactly 2 new emails arrive: newcomer gets `Unwrap your Secret Santa Assignment for <listName>` and affected giver gets `Updated Secret Santa Assignment for <listName>`.
- **Verify old link revoked & new link active**: Open the affected giver's old URL in a fresh context -> `This Reveal Link Is No Longer Active` (`data-testid="reveal-not-found"`). Open their new URL -> unwraps to show the newcomer's name and gift hint.
- **Verify themes & viewports**: Click `Theme settings` -> `Christmas Eve Hearth` (`html` has class `dark`), resize to `390x844`, verify `scrollWidth <= clientWidth` and mobile nav drawer (`data-testid="mobile-nav-drawer"`), switch back to `Snowy Morning`, and repeat on `/reveal/:token`.

## Gotchas

- Cycle Splice prefers an unrevealed giver over a revealed giver; if all 3 Participants had already revealed, the affected giver can be any of the 3 and the feedback copy includes the "had already revealed" heads-up.
- Wait ~1s after the 2 expected splice emails arrive before asserting total count is still 2, so any buggy stray job would be caught instead of raced past.
