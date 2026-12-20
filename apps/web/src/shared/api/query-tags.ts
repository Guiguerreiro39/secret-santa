import * as Query from "@effect/ui/Query";

/**
 * Invalidation tag for Secret Santa List metadata and participant rosters.
 */
export const ListDetailTag = Query.Tag("secret-santa-list");

/**
 * Invalidation tag for public Reveal Link metadata and unwrap payloads.
 */
export const RevealTag = Query.Tag("secret-santa-reveal");
