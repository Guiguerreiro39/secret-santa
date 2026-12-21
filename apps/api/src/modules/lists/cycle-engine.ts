import { randomInt as cryptoRandomInt } from "node:crypto";

import { ConflictError, ValidationError } from "@/core/errors";

export const MIN_CYCLE_PARTICIPANTS = 3;

export interface CycleEdge {
  readonly giverId: string;
  readonly recipientId: string;
}

export interface SpliceCandidate extends CycleEdge {
  readonly revealed: boolean;
}

export interface CycleEngineOptions {
  readonly randomInt?: (maxExclusive: number) => number;
}

export interface SpliceResult {
  readonly assignments: CycleEdge[];
  readonly affectedGiverId: string;
  readonly newParticipantRecipientId: string;
}

export interface CollapseResult {
  readonly assignments: CycleEdge[];
  readonly affectedGiverId: string;
  readonly newRecipientId: string;
}

function defaultRandomInt(maxExclusive: number): number {
  return cryptoRandomInt(0, maxExclusive);
}

function assertValidExistingCycle(edges: readonly CycleEdge[]): Map<string, string> {
  const n = edges.length;
  if (n < MIN_CYCLE_PARTICIPANTS) {
    throw new ValidationError(
      `A Secret Santa cycle requires at least ${MIN_CYCLE_PARTICIPANTS} Participants.`,
      { code: "INVALID_CYCLE_STATE" },
    );
  }

  const byGiver = new Map<string, string>();
  const recipients = new Set<string>();
  for (const edge of edges) {
    if (edge.giverId === edge.recipientId) {
      throw new ValidationError("Self-draw detected in existing Assignments.", {
        code: "INVALID_CYCLE_STATE",
      });
    }
    if (byGiver.has(edge.giverId) || recipients.has(edge.recipientId)) {
      throw new ValidationError("Duplicate giver or recipient detected in existing Assignments.", {
        code: "INVALID_CYCLE_STATE",
      });
    }
    byGiver.set(edge.giverId, edge.recipientId);
    recipients.add(edge.recipientId);
  }

  const start = edges[0]!.giverId;
  const visited = new Set<string>();
  let curr: string | undefined = start;
  while (curr !== undefined && !visited.has(curr)) {
    visited.add(curr);
    curr = byGiver.get(curr);
  }

  if (visited.size !== n || curr !== start) {
    throw new ValidationError("Existing Assignments do not form a single Hamiltonian cycle.", {
      code: "INVALID_CYCLE_STATE",
    });
  }

  return byGiver;
}

/**
 * Generates a uniformly random single Hamiltonian cycle (`p[0] -> p[1] -> ... -> p[n-1] -> p[0]`)
 * for `n >= 3` unique Participants (zero self-draws, zero 2-person mutual swaps).
 */
export function drawCycle(
  participantIds: readonly string[],
  options?: CycleEngineOptions,
): CycleEdge[] {
  if (participantIds.length < MIN_CYCLE_PARTICIPANTS) {
    throw new ValidationError(
      `At least ${MIN_CYCLE_PARTICIPANTS} Participants are required to run a Secret Santa draw.`,
      { code: "MIN_PARTICIPANTS_REQUIRED" },
    );
  }

  const uniqueIds = new Set(participantIds);
  if (uniqueIds.size !== participantIds.length) {
    throw new ValidationError("Participant IDs must be unique to run a draw.", {
      code: "DUPLICATE_PARTICIPANTS",
    });
  }

  const pickInt = options?.randomInt ?? defaultRandomInt;
  const order = [...participantIds];

  // Fisher-Yates shuffle produces a uniformly random permutation;
  // linking adjacent elements in a ring yields a uniformly random (n-1)! single cycle.
  for (let i = order.length - 1; i > 0; i--) {
    const j = pickInt(i + 1);
    const tmp = order[i]!;
    order[i] = order[j]!;
    order[j] = tmp;
  }

  return order.map((giverId, index) => ({
    giverId,
    recipientId: order[(index + 1) % order.length]!,
  }));
}

/**
 * Executes a Cycle Splice: inserts `newParticipantId` into an existing Hamiltonian cycle
 * (`G -> R` becomes `G -> newParticipantId` and `newParticipantId -> R`), preferring an
 * unrevealed giver `G` so previously revealed Participants are minimally disrupted.
 */
export function spliceParticipant(
  assignments: readonly SpliceCandidate[],
  newParticipantId: string,
  options?: CycleEngineOptions,
): SpliceResult {
  const byGiver = assertValidExistingCycle(assignments);

  if (byGiver.has(newParticipantId)) {
    throw new ConflictError("Participant is already in the Secret Santa cycle.", {
      code: "PARTICIPANT_ALREADY_ASSIGNED",
    });
  }

  const pickInt = options?.randomInt ?? defaultRandomInt;
  const unrevealed = assignments.filter(candidate => !candidate.revealed);
  const pool = unrevealed.length > 0 ? unrevealed : assignments;
  const chosen = pool[pickInt(pool.length)]!;

  const nextAssignments: CycleEdge[] = assignments.map(edge =>
    edge.giverId === chosen.giverId
      ? { giverId: edge.giverId, recipientId: newParticipantId }
      : { giverId: edge.giverId, recipientId: edge.recipientId },
  );
  nextAssignments.push({
    giverId: newParticipantId,
    recipientId: chosen.recipientId,
  });

  return {
    assignments: nextAssignments,
    affectedGiverId: chosen.giverId,
    newParticipantRecipientId: chosen.recipientId,
  };
}

/**
 * Executes a Cycle Collapse: removes `removedParticipantId` from a Drawn cycle of `n >= 4`
 * Participants by bridging their giver directly to their recipient (`G -> Removed -> R` -> `G -> R`).
 * Rejects removal at `n <= 3` with `409 Conflict` (`MIN_PARTICIPANTS_DRAWN`).
 */
export function collapseParticipant(
  assignments: readonly CycleEdge[],
  removedParticipantId: string,
): CollapseResult {
  const byGiver = assertValidExistingCycle(assignments);

  const removedRecipient = byGiver.get(removedParticipantId);
  if (removedRecipient === undefined) {
    throw new ValidationError("Participant not found in existing Assignments.", {
      code: "PARTICIPANT_NOT_ASSIGNED",
    });
  }

  if (assignments.length <= MIN_CYCLE_PARTICIPANTS) {
    throw new ConflictError(
      "A Drawn Secret Santa List requires at least 3 Participants. Add someone else first or Reset to Draft.",
      { code: "MIN_PARTICIPANTS_DRAWN" },
    );
  }

  const affectedEdge = assignments.find(edge => edge.recipientId === removedParticipantId);
  if (!affectedEdge) {
    throw new ValidationError("Existing Assignments do not form a single Hamiltonian cycle.", {
      code: "INVALID_CYCLE_STATE",
    });
  }

  const nextAssignments: CycleEdge[] = [];
  for (const edge of assignments) {
    if (edge.giverId === removedParticipantId) {
      continue;
    }
    if (edge.giverId === affectedEdge.giverId) {
      nextAssignments.push({
        giverId: edge.giverId,
        recipientId: removedRecipient,
      });
    }
    else {
      nextAssignments.push({
        giverId: edge.giverId,
        recipientId: edge.recipientId,
      });
    }
  }

  return {
    assignments: nextAssignments,
    affectedGiverId: affectedEdge.giverId,
    newRecipientId: removedRecipient,
  };
}
