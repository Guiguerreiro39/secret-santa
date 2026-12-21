import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { ConflictError, ValidationError } from "@/core/errors";
import {
  collapseParticipant,
  drawCycle,
  spliceParticipant,
} from "./cycle-engine";

function assertSingleHamiltonianCycle(
  edges: ReadonlyArray<{ readonly giverId: string; readonly recipientId: string }>,
  expectedParticipantIds: readonly string[],
): void {
  const n = expectedParticipantIds.length;
  expect(n).toBeGreaterThanOrEqual(3);
  expect(edges).toHaveLength(n);

  const expectedSet = new Set(expectedParticipantIds);
  expect(expectedSet.size).toBe(n);

  const map = new Map<string, string>();
  const recipients = new Set<string>();

  for (const edge of edges) {
    expect(expectedSet.has(edge.giverId)).toBe(true);
    expect(expectedSet.has(edge.recipientId)).toBe(true);
    // Zero self-draws
    expect(edge.giverId).not.toBe(edge.recipientId);
    expect(map.has(edge.giverId)).toBe(false);
    map.set(edge.giverId, edge.recipientId);
    recipients.add(edge.recipientId);
  }

  // Exact bijection: every participant gives once and receives once
  expect(map.size).toBe(n);
  expect(recipients.size).toBe(n);

  // Zero 2-person mutual swaps
  for (const [giver, recipient] of map.entries()) {
    expect(map.get(recipient)).not.toBe(giver);
  }

  // Single Hamiltonian cycle of exact length n
  const start = expectedParticipantIds[0]!;
  const visited = new Set<string>();
  let curr = start;
  while (!visited.has(curr)) {
    visited.add(curr);
    const next = map.get(curr);
    expect(next).toBeDefined();
    curr = next!;
  }
  expect(visited.size).toBe(n);
  expect(curr).toBe(start);
}

function createSeededRandomInt(seed: number): (maxExclusive: number) => number {
  let state = (seed >>> 0) || 1;
  return (maxExclusive: number) => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    return state % maxExclusive;
  };
}

describe("cycle-engine (single Hamiltonian cycle derangements)", () => {
  it("rejects draws with fewer than 3 participants or duplicate IDs", () => {
    expect(() => drawCycle([])).toThrow(ValidationError);
    expect(() => drawCycle(["a"])).toThrow(ValidationError);
    expect(() => drawCycle(["a", "b"])).toThrow(ValidationError);
    try {
      drawCycle(["a", "b"]);
    }
    catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect((err as ValidationError).code).toBe("MIN_PARTICIPANTS_REQUIRED");
    }

    expect(() => drawCycle(["a", "b", "a"])).toThrow(ValidationError);
  });

  it("property: drawCycle produces a valid single Hamiltonian cycle for all N in [3, 50]", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 3, max: 50 }),
        fc.integer({ min: 1, max: 0x7FFF_FFFF }),
        (n, seed) => {
          const ids = Array.from({ length: n }, (_, i) => `p-${i}`);
          const edges = drawCycle(ids, { randomInt: createSeededRandomInt(seed) });
          assertSingleHamiltonianCycle(edges, ids);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("spliceParticipant prefers an unrevealed giver when one exists and preserves all other edges", () => {
    const initial = [
      { giverId: "a", recipientId: "b", revealed: true },
      { giverId: "b", recipientId: "c", revealed: false },
      { giverId: "c", recipientId: "a", revealed: true },
    ];

    const result = spliceParticipant(initial, "d");
    expect(result.affectedGiverId).toBe("b");
    expect(result.newParticipantRecipientId).toBe("c");
    assertSingleHamiltonianCycle(result.assignments, ["a", "b", "c", "d"]);

    const edgeMap = new Map(result.assignments.map(e => [e.giverId, e.recipientId]));
    expect(edgeMap.get("a")).toBe("b");
    expect(edgeMap.get("c")).toBe("a");
    expect(edgeMap.get("b")).toBe("d");
    expect(edgeMap.get("d")).toBe("c");
  });

  it("spliceParticipant falls back cleanly when all existing givers have revealed", () => {
    const initial = [
      { giverId: "a", recipientId: "b", revealed: true },
      { giverId: "b", recipientId: "c", revealed: true },
      { giverId: "c", recipientId: "a", revealed: true },
    ];

    const result = spliceParticipant(initial, "d");
    expect(["a", "b", "c"]).toContain(result.affectedGiverId);
    assertSingleHamiltonianCycle(result.assignments, ["a", "b", "c", "d"]);
  });

  it("collapseParticipant rejects removal when n <= 3 with MIN_PARTICIPANTS_DRAWN", () => {
    const cycle3 = [
      { giverId: "a", recipientId: "b" },
      { giverId: "b", recipientId: "c" },
      { giverId: "c", recipientId: "a" },
    ];

    try {
      collapseParticipant(cycle3, "b");
      expect.unreachable("Expected ConflictError");
    }
    catch (err) {
      expect(err).toBeInstanceOf(ConflictError);
      expect((err as ConflictError).code).toBe("MIN_PARTICIPANTS_DRAWN");
    }
  });

  it("collapseParticipant bridges giver -> recipient at n >= 4 while leaving all other edges untouched", () => {
    const cycle4 = [
      { giverId: "a", recipientId: "b" },
      { giverId: "b", recipientId: "c" },
      { giverId: "c", recipientId: "d" },
      { giverId: "d", recipientId: "a" },
    ];

    const result = collapseParticipant(cycle4, "b");
    expect(result.affectedGiverId).toBe("a");
    expect(result.newRecipientId).toBe("c");
    assertSingleHamiltonianCycle(result.assignments, ["a", "c", "d"]);

    const edgeMap = new Map(result.assignments.map(e => [e.giverId, e.recipientId]));
    expect(edgeMap.get("a")).toBe("c");
    expect(edgeMap.get("c")).toBe("d");
    expect(edgeMap.get("d")).toBe("a");
  });

  it("property: arbitrary sequences of draws, reveals, splices, and collapses always preserve a single Hamiltonian cycle", () => {
    type Op
      = | { readonly kind: "splice" }
        | { readonly kind: "collapse"; readonly indexHint: number }
        | { readonly kind: "reveal"; readonly indexHint: number };

    const opArb: fc.Arbitrary<Op> = fc.oneof(
      fc.constant({ kind: "splice" as const }),
      fc.record({ kind: fc.constant("collapse" as const), indexHint: fc.nat(100) }),
      fc.record({ kind: fc.constant("reveal" as const), indexHint: fc.nat(100) }),
    );

    fc.assert(
      fc.property(
        fc.integer({ min: 3, max: 30 }),
        fc.integer({ min: 1, max: 0x7FFF_FFFF }),
        fc.array(opArb, { minLength: 1, maxLength: 40 }),
        (initialSize, seed, ops) => {
          const randomInt = createSeededRandomInt(seed);
          let nextId = initialSize;
          let participants = Array.from({ length: initialSize }, (_, i) => `p-${i}`);
          let edges = drawCycle(participants, { randomInt });
          const revealed = new Set<string>();

          assertSingleHamiltonianCycle(edges, participants);

          for (const op of ops) {
            if (op.kind === "reveal") {
              const target = participants[op.indexHint % participants.length]!;
              revealed.add(target);
              continue;
            }

            if (op.kind === "splice") {
              if (participants.length >= 50) {
                continue;
              }
              const newId = `p-${nextId++}`;
              const hadUnrevealed = participants.some(id => !revealed.has(id));
              const prevEdges = new Map(edges.map(e => [e.giverId, e.recipientId]));
              const candidates = edges.map(e => ({
                ...e,
                revealed: revealed.has(e.giverId),
              }));

              const res = spliceParticipant(candidates, newId, { randomInt });
              if (hadUnrevealed) {
                expect(revealed.has(res.affectedGiverId)).toBe(false);
              }

              // Only 1 existing giver should have changed recipient
              let changedExisting = 0;
              for (const edge of res.assignments) {
                if (edge.giverId === newId) {
                  continue;
                }
                if (prevEdges.get(edge.giverId) !== edge.recipientId) {
                  changedExisting++;
                  expect(edge.giverId).toBe(res.affectedGiverId);
                }
              }
              expect(changedExisting).toBe(1);

              participants = [...participants, newId];
              edges = res.assignments;
              revealed.delete(res.affectedGiverId);
              assertSingleHamiltonianCycle(edges, participants);
              continue;
            }

            // op.kind === "collapse"
            const target = participants[op.indexHint % participants.length]!;
            if (participants.length <= 3) {
              expect(() => collapseParticipant(edges, target)).toThrow(ConflictError);
              continue;
            }

            const prevEdges = new Map(edges.map(e => [e.giverId, e.recipientId]));
            const res = collapseParticipant(edges, target);

            // Exactly 1 surviving giver changed recipient
            let changedExisting = 0;
            for (const edge of res.assignments) {
              if (prevEdges.get(edge.giverId) !== edge.recipientId) {
                changedExisting++;
                expect(edge.giverId).toBe(res.affectedGiverId);
              }
            }
            expect(changedExisting).toBe(1);

            participants = participants.filter(id => id !== target);
            edges = res.assignments;
            revealed.delete(target);
            revealed.delete(res.affectedGiverId);
            assertSingleHamiltonianCycle(edges, participants);
          }
        },
      ),
      { numRuns: 150 },
    );
  });
});
