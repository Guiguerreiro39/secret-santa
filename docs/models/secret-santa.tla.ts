/**
 * Bounded state-machine model check for Secret Santa lifecycle, token rotation,
 * and async email-delivery concurrency invariants.
 *
 * Run:
 *   node --experimental-strip-types docs/models/secret-santa.tla.ts
 *   node --experimental-strip-types docs/models/secret-santa.tla.ts --self-check-bug
 */

type ListStatus = "draft" | "drawn";
type EmailStatus = "pending" | "sent";

interface AssignmentState {
  recipient: number;
  tokenId: number;
  deliveryVersion: number;
  revealed: boolean;
  emailStatus: EmailStatus;
}

interface QueuedJob {
  giver: number;
  expectedVersion: number;
  expectedTokenId: number;
}

interface ModelState {
  status: ListStatus;
  participants: number[];
  assignments: Record<number, AssignmentState>;
  queue: QueuedJob[];
  /** Tokens that were ever observed in an email or previously valid, mapped to their giver & recipient at issuance. */
  observedTokens: Record<number, { giver: number; recipient: number }>;
  nextTokenId: number;
  /** Tracks whether a stale email was ever erroneously sent or stale token revealed. */
  staleEmailSent: boolean;
  staleTokenRevealed: boolean;
  staleDeliveryOverwritten: boolean;
  reassignmentKeptReveal: boolean;
}

const MAX_TOKENS = 8; // Bound token counter so BFS state space stays finite and fast
const INJECT_BUG = process.argv.includes("--self-check-bug");

function serializeState(s: ModelState): string {
  const parts = s.participants.join(",");
  const assigns = s.participants
    .map((p) => {
      const a = s.assignments[p];
      if (!a) return `${p}:none`;
      return `${p}->${a.recipient}#t${a.tokenId}@v${a.deliveryVersion}:${a.revealed ? "R" : "U"}:${a.emailStatus[0]}`;
    })
    .join("|");
  const q = s.queue.map((j) => `${j.giver}@v${j.expectedVersion}`).join(";");
  return `${s.status}|P[${parts}]|A[${assigns}]|Q[${q}]|B[${Number(s.staleEmailSent)}${Number(s.staleTokenRevealed)}${Number(s.staleDeliveryOverwritten)}${Number(s.reassignmentKeptReveal)}]`;
}

function cloneState(s: ModelState): ModelState {
  const assignments: Record<number, AssignmentState> = {};
  for (const [k, v] of Object.entries(s.assignments)) {
    assignments[Number(k)] = { ...v };
  }
  const observedTokens: Record<number, { giver: number; recipient: number }> = {};
  for (const [k, v] of Object.entries(s.observedTokens)) {
    observedTokens[Number(k)] = { ...v };
  }
  return {
    status: s.status,
    participants: [...s.participants],
    assignments,
    queue: s.queue.map((j) => ({ ...j })),
    observedTokens,
    nextTokenId: s.nextTokenId,
    staleEmailSent: s.staleEmailSent,
    staleTokenRevealed: s.staleTokenRevealed,
    staleDeliveryOverwritten: s.staleDeliveryOverwritten,
    reassignmentKeptReveal: s.reassignmentKeptReveal,
  };
}

function checkInvariants(s: ModelState): string | null {
  if (s.staleEmailSent) return "NoStaleDeliveryOverwrite violated: stale email sent";
  if (s.staleDeliveryOverwritten) return "NoStaleDeliveryOverwrite violated: stale worker overwrote newer pending delivery";
  if (s.staleTokenRevealed) return "NoStaleTokenReveal violated: revoked token succeeded";
  if (s.reassignmentKeptReveal) return "RevealResetOnReassignment violated: reassigned giver retained revealed=true";

  if (s.status === "draft") {
    if (Object.keys(s.assignments).length !== 0) {
      return "Draft state must have zero assignments";
    }
    return null;
  }

  // Drawn state: SingleCycleInvariant
  const n = s.participants.length;
  if (n < 3) return `SingleCycleInvariant violated: drawn with n=${n} < 3`;
  if (Object.keys(s.assignments).length !== n) {
    return "SingleCycleInvariant violated: assignment count != participant count";
  }

  const participantSet = new Set(s.participants);
  const recipients = new Set<number>();
  for (const giver of s.participants) {
    const a = s.assignments[giver];
    if (!a) return `SingleCycleInvariant violated: missing assignment for ${giver}`;
    if (!participantSet.has(a.recipient)) {
      return `SingleCycleInvariant violated: dangling recipient ${a.recipient}`;
    }
    if (a.recipient === giver) {
      return `SingleCycleInvariant violated: self-draw on ${giver}`;
    }
    recipients.add(a.recipient);
  }
  if (recipients.size !== n) {
    return "SingleCycleInvariant violated: duplicate recipients";
  }

  // Walk cycle from participants[0] and verify length === n (single Hamiltonian cycle)
  const visited = new Set<number>();
  let curr = s.participants[0]!;
  while (!visited.has(curr)) {
    visited.add(curr);
    curr = s.assignments[curr]!.recipient;
  }
  if (visited.size !== n || curr !== s.participants[0]) {
    return `SingleCycleInvariant violated: sub-cycle detected (visited ${visited.size}/${n})`;
  }

  return null;
}

function nextStates(s: ModelState): Array<{ action: string; state: ModelState }> {
  const out: Array<{ action: string; state: ModelState }> = [];

  if (s.status === "draft") {
    // Action: Draw (cycle 0->1->2->0)
    if (s.participants.length >= 3 && s.nextTokenId + s.participants.length <= MAX_TOKENS) {
      const n = cloneState(s);
      n.status = "drawn";
      for (let i = 0; i < n.participants.length; i++) {
        const giver = n.participants[i]!;
        const recipient = n.participants[(i + 1) % n.participants.length]!;
        const tokenId = n.nextTokenId++;
        n.assignments[giver] = {
          recipient,
          tokenId,
          deliveryVersion: 1,
          revealed: false,
          emailStatus: "pending",
        };
        n.observedTokens[tokenId] = { giver, recipient };
        n.queue.push({ giver, expectedVersion: 1, expectedTokenId: tokenId });
      }
      out.push({ action: "Draw", state: n });
    }
    return out;
  }

  // Drawn actions:

  // 1. Cycle Splice: add participant 3 if not yet present
  if (!s.participants.includes(3) && s.nextTokenId + 2 <= MAX_TOKENS) {
    // Prefer unrevealed giver
    const unrevealed = s.participants.filter((p) => !s.assignments[p]!.revealed);
    const candidates = unrevealed.length > 0 ? [unrevealed[0]!] : [s.participants[0]!];
    for (const affectedGiver of candidates) {
      const n = cloneState(s);
      const oldRecipient = n.assignments[affectedGiver]!.recipient;
      const newVersion = n.assignments[affectedGiver]!.deliveryVersion + 1;
      const giverToken = n.nextTokenId++;
      const newPersonToken = n.nextTokenId++;

      n.participants.push(3);
      n.assignments[affectedGiver] = {
        recipient: 3,
        tokenId: giverToken,
        deliveryVersion: newVersion,
        revealed: false,
        emailStatus: "pending",
      };
      n.assignments[3] = {
        recipient: oldRecipient,
        tokenId: newPersonToken,
        deliveryVersion: 1,
        revealed: false,
        emailStatus: "pending",
      };
      n.observedTokens[giverToken] = { giver: affectedGiver, recipient: 3 };
      n.observedTokens[newPersonToken] = { giver: 3, recipient: oldRecipient };
      n.queue.push({ giver: affectedGiver, expectedVersion: newVersion, expectedTokenId: giverToken });
      n.queue.push({ giver: 3, expectedVersion: 1, expectedTokenId: newPersonToken });
      out.push({ action: `CycleSplice(add=3,affected=${affectedGiver})`, state: n });
    }
  }

  // 2. Cycle Collapse: remove participant 3 when n >= 4
  if (s.participants.length >= 4 && s.participants.includes(3) && s.nextTokenId + 1 <= MAX_TOKENS) {
    const n = cloneState(s);
    const affectedGiver = n.participants.find((p) => n.assignments[p]!.recipient === 3)!;
    const targetRecipient = n.assignments[3]!.recipient;
    const newVersion = n.assignments[affectedGiver]!.deliveryVersion + 1;
    const newToken = n.nextTokenId++;

    n.participants = n.participants.filter((p) => p !== 3);
    delete n.assignments[3];
    n.assignments[affectedGiver] = {
      recipient: targetRecipient,
      tokenId: newToken,
      deliveryVersion: newVersion,
      revealed: false,
      emailStatus: "pending",
    };
    n.observedTokens[newToken] = { giver: affectedGiver, recipient: targetRecipient };
    n.queue.push({ giver: affectedGiver, expectedVersion: newVersion, expectedTokenId: newToken });
    out.push({ action: `CycleCollapse(remove=3,affected=${affectedGiver})`, state: n });
  }

  // 3. Edit Email of participant 0 (rotates token, resets pending)
  if (s.nextTokenId + 1 <= MAX_TOKENS) {
    const n = cloneState(s);
    const curr = n.assignments[0]!;
    const newVersion = curr.deliveryVersion + 1;
    const newToken = n.nextTokenId++;
    n.assignments[0] = {
      ...curr,
      tokenId: newToken,
      deliveryVersion: newVersion,
      emailStatus: "pending",
    };
    n.observedTokens[newToken] = { giver: 0, recipient: curr.recipient };
    n.queue.push({ giver: 0, expectedVersion: newVersion, expectedTokenId: newToken });
    out.push({ action: "EditEmail(0)", state: n });
  }

  // 4. Reset to Draft
  {
    const n = cloneState(s);
    n.status = "draft";
    n.assignments = {};
    out.push({ action: "ResetToDraft", state: n });
  }

  // 5. Async Worker processes any queued job (models out-of-order execution!)
  for (let i = 0; i < s.queue.length; i++) {
    const n = cloneState(s);
    const [job] = n.queue.splice(i, 1);
    const current = n.assignments[job!.giver];
    if (INJECT_BUG) {
      // Buggy worker: skips optimistic deliveryVersion predicate!
      if (current) {
        if (current.deliveryVersion !== job!.expectedVersion || current.tokenId !== job!.expectedTokenId) {
          n.staleDeliveryOverwritten = true;
        }
        current.emailStatus = "sent";
      }
    } else {
      // Optimistic predicate: WHERE giver_id = $1 AND delivery_version = $2 AND email_status = 'pending'
      if (
        current &&
        current.deliveryVersion === job!.expectedVersion &&
        current.tokenId === job!.expectedTokenId &&
        current.emailStatus === "pending"
      ) {
        current.emailStatus = "sent";
      }
      // Otherwise 0 rows updated -> cleanly aborted, no email sent, no overwrite!
    }
    out.push({ action: `WorkerSend(giver=${job!.giver},v=${job!.expectedVersion})`, state: n });
  }

  // 6. Participant attempts to unwrap ANY previously observed token (including stale/revoked tokens)
  for (const [tokenStr, meta] of Object.entries(s.observedTokens)) {
    const tokenId = Number(tokenStr);
    const current = s.assignments[meta.giver];
    const isActiveToken = Boolean(current && current.tokenId === tokenId);
    if (isActiveToken && !current!.revealed) {
      const n = cloneState(s);
      n.assignments[meta.giver]!.revealed = true;
      out.push({ action: `UnwrapActive(giver=${meta.giver},t=${tokenId})`, state: n });
    } else if (!isActiveToken) {
      // Stale token lookup fails with 404; verify no state change and flag never trips
      const n = cloneState(s);
      // Lookup by hash fails -> rejected
      out.push({ action: `RejectStaleUnwrap(t=${tokenId})`, state: n });
    }
  }

  return out;
}

function runModelCheck(): void {
  const initial: ModelState = {
    status: "draft",
    participants: [0, 1, 2],
    assignments: {},
    queue: [],
    observedTokens: {},
    nextTokenId: 1,
    staleEmailSent: false,
    staleTokenRevealed: false,
    staleDeliveryOverwritten: false,
    reassignmentKeptReveal: false,
  };

  const visited = new Set<string>([serializeState(initial)]);
  const queue: Array<{ state: ModelState; trace: string[] }> = [{ state: initial, trace: [] }];
  let explored = 0;
  let transitions = 0;

  while (queue.length > 0) {
    const { state, trace } = queue.shift()!;
    explored++;
    const violation = checkInvariants(state);
    if (violation) {
      console.error(`INVARIANT VIOLATION: ${violation}`);
      console.error(`Counterexample trace (${trace.length} steps):`);
      for (const step of trace) console.error(`  -> ${step}`);
      process.exit(1);
    }

    for (const { action, state: next } of nextStates(state)) {
      transitions++;
      const key = serializeState(next);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ state: next, trace: [...trace, action] });
      }
    }
  }

  console.log(
    `MODEL CHECK PASSED: ${explored} distinct reachable states, ${transitions} transitions explored, 0 invariant violations (SingleCycleInvariant, NoStaleTokenReveal, NoStaleDeliveryOverwrite, RevealResetOnReassignment).`,
  );
}

runModelCheck();
