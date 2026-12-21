# Single Hamiltonian cycle derangements

Every Secret Santa draw generates a uniformly random single Hamiltonian cycle (`p[0] -> p[1] -> ... -> p[n-1] -> p[0]`) for `n >= 3` participants, deferring exclusion pairs ("A cannot draw B") to post-v1.

## Considered Options
- **Arbitrary derangements with exclusion constraints:** Rejected for v1 because arbitrary derangements allow 2-person mutual swaps (`A <-> B`) and complicate late-add/removal splicing with backtracking failures.
- **Lock roster after draw (require full redraw on any change):** Rejected because real family events routinely add a late relative or drop someone after initial emails are sent.

## Consequences
- Self-draws and 2-person mutual swaps are mathematically impossible.
- Adding a participant after draw (**Cycle Splice**) and removing one at `n >= 4` (**Cycle Collapse**) always succeed in O(1) while reassigning at most one existing giver (preferring an unrevealed giver on splice).
- Deleting a participant at `n == 3` in `Drawn` state is rejected (`409 Conflict`), guiding the organizer to add someone first or invoke **Reset to Draft**.
