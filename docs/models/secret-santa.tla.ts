/**
 * Bounded state-machine model check for Secret Santa lifecycle, token rotation,
 * and async email-delivery concurrency invariants.
 *
 * Run:
 *   node --experimental-strip-types docs/models/secret-santa.tla.ts
 *   node --experimental-strip-types docs/models/secret-santa.tla.ts --self-check-bug
 *   node --experimental-strip-types docs/models/secret-santa.tla.ts --self-check-bug=reveal
 *   node --experimental-strip-types docs/models/secret-santa.tla.ts --self-check-bug=reset
 */

type ListStatus = "draft" | "drawn";
type EmailStatus = "pending" | "sent";
type BugMode = "none" | "worker" | "reveal" | "reset";

interface AssignmentState {
  assignmentId: number;
  recipient: number;
  tokenId: number;
  deliveryVersion: number;
  revealed: boolean;
  emailStatus: EmailStatus;
}

interface QueuedJob {
  assignmentId: number;
  giver: number;
  expectedVersion: number;
  expectedTokenId: number;
}

interface ModelState {
  status: ListStatus;
  participants: number[];
  assignments: Record<number, AssignmentState>;
  queue: QueuedJob[];
  /** Tokens ever issued, mapped to their giver & recipient at issuance. */
  observedTokens: Record<number, { giver: number; recipient: number }>;
  nextTokenId: number;
  nextAssignmentId: number;
  /** Violation trackers set explicitly when an action breaches an invariant. */
  staleEmailSent: boolean;
  staleTokenRevealed: boolean;
  staleDeliveryOverwritten: boolean;
  reassignmentKeptReveal: boolean;
}

const MAX_TOKENS = 8; // Bound token counter so BFS state space stays finite and fast

function parseBugMode(argv: string[]): BugMode {
  const arg = argv.find((a) => a === "--self-check-bug" || a.startsWith("--self-check-bug="));
  if (!arg) return "none";
  if (arg === "--self-check-bug" || arg === "--self-check-bug=worker") return "worker";
  if (arg === "--self-check-bug=reveal") return "reveal";
  if (arg === "--self-check-bug=reset") return "reset";
  throw new Error(`Unknown --self-check-bug mode: ${arg}`);
}

const BUG_MODE: BugMode = parseBugMode(process.argv);

function serializeState(s: ModelState): string {
  const parts = s.participants.join(",");
  const assigns = s.participants
    .map((p) => {
      const a = s.assignments[p];
      if (!a) return `${p}:none`;
      return `${p}#a${a.assignmentId}->${a.recipient}#t${a.tokenId}@v${a.deliveryVersion}:${a.revealed ? "R" : "U"}:${a.emailStatus[0]}`;
    })
    .join("|");
  const q = s.queue
    .map((j) => `${j.giver}#a${j.assignmentId}@v${j.expectedVersion}#t${j.expectedTokenId}`)
    .join(";");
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
    nextAssignmentId: s.nextAssignmentId,
    staleEmailSent: s.staleEmailSent,
    staleTokenRevealed: s.staleTokenRevealed,
    staleDeliveryOverwritten: s.staleDeliveryOverwritten,
    reassignmentKeptReveal: s.reassignmentKeptReveal,
  };
}

/**
 * Verifies RevealResetOnReassignment whenever a giver's token is rotated or
 * recipient changes (Cycle Splice, Cycle Collapse, EditEmail, Redraw).
 */
function recordRotatedAssignment(
  state: ModelState,
  giver: number,
  prevAssignment: AssignmentState | undefined,
  nextAssignment: AssignmentState,
): void {
  if (prevAssignment && prevAssignment.revealed && nextAssignment.revealed) {
    state.reassignmentKeptReveal = true;
  }
  state.assignments[giver] = nextAssignment;
  state.observedTokens[nextAssignment.tokenId] = {
    giver,
    recipient: nextAssignment.recipient,
  };
}

function checkInvariants(s: ModelState): string | null {
  if (s.staleEmailSent) return "NoStaleDeliveryOverwrite violated: stale email sent";
  if (s.staleDeliveryOverwritten) {
    return "NoStaleDeliveryOverwrite violated: stale worker overwrote newer pending delivery";
  }
  if (s.staleTokenRevealed) return "NoStaleTokenReveal violated: revoked token succeeded";
  if (s.reassignmentKeptReveal) {
    return "RevealResetOnReassignment violated: reassigned or rotated giver retained revealed=true";
  }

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
    // Action: Draw (single Hamiltonian cycle p[0]->p[1]->...->p[n-1]->p[0])
    if (s.participants.length >= 3 && s.nextTokenId + s.participants.length <= MAX_TOKENS) {
      const n = cloneState(s);
      n.status = "drawn";
      for (let i = 0; i < n.participants.length; i++) {
        const giver = n.participants[i]!;
        const recipient = n.participants[(i + 1) % n.participants.length]!;
        const tokenId = n.nextTokenId++;
        const assignmentId = n.nextAssignmentId++;
        recordRotatedAssignment(n, giver, undefined, {
          assignmentId,
          recipient,
          tokenId,
          deliveryVersion: 1,
          revealed: false,
          emailStatus: "pending",
        });
        n.queue.push({
          assignmentId,
          giver,
          expectedVersion: 1,
          expectedTokenId: tokenId,
        });
      }
      out.push({ action: "Draw", state: n });
    }
    return out;
  }

  // Drawn actions:

  // 1. Cycle Splice: add participant 3 if not yet present
  if (!s.participants.includes(3) && s.nextTokenId + 2 <= MAX_TOKENS) {
    // Prefer unrevealed givers; fall back to any participant when all have revealed
    const unrevealed = s.participants.filter((p) => !s.assignments[p]!.revealed);
    const candidates = unrevealed.length > 0 ? [unrevealed[0]!] : [s.participants[0]!];
    for (const affectedGiver of candidates) {
      const n = cloneState(s);
      const prev = n.assignments[affectedGiver]!;
      const oldRecipient = prev.recipient;
      const newVersion = prev.deliveryVersion + 1;
      const giverToken = n.nextTokenId++;
      const newPersonToken = n.nextTokenId++;
      const newPersonAssignmentId = n.nextAssignmentId++;

      n.participants.push(3);
      recordRotatedAssignment(n, affectedGiver, prev, {
        assignmentId: prev.assignmentId,
        recipient: 3,
        tokenId: giverToken,
        deliveryVersion: newVersion,
        revealed: BUG_MODE === "reset" ? prev.revealed : false,
        emailStatus: "pending",
      });
      recordRotatedAssignment(n, 3, undefined, {
        assignmentId: newPersonAssignmentId,
        recipient: oldRecipient,
        tokenId: newPersonToken,
        deliveryVersion: 1,
        revealed: false,
        emailStatus: "pending",
      });
      n.queue.push({
        assignmentId: prev.assignmentId,
        giver: affectedGiver,
        expectedVersion: newVersion,
        expectedTokenId: giverToken,
      });
      n.queue.push({
        assignmentId: newPersonAssignmentId,
        giver: 3,
        expectedVersion: 1,
        expectedTokenId: newPersonToken,
      });
      out.push({ action: `CycleSplice(add=3,affected=${affectedGiver})`, state: n });
    }
  }

  // 2. Cycle Collapse: remove participant 3 when n >= 4
  if (s.participants.length >= 4 && s.participants.includes(3) && s.nextTokenId + 1 <= MAX_TOKENS) {
    const n = cloneState(s);
    const affectedGiver = n.participants.find((p) => n.assignments[p]!.recipient === 3)!;
    const prev = n.assignments[affectedGiver]!;
    const targetRecipient = n.assignments[3]!.recipient;
    const newVersion = prev.deliveryVersion + 1;
    const newToken = n.nextTokenId++;

    n.participants = n.participants.filter((p) => p !== 3);
    delete n.assignments[3];
    recordRotatedAssignment(n, affectedGiver, prev, {
      assignmentId: prev.assignmentId,
      recipient: targetRecipient,
      tokenId: newToken,
      deliveryVersion: newVersion,
      revealed: BUG_MODE === "reset" ? prev.revealed : false,
      emailStatus: "pending",
    });
    n.queue.push({
      assignmentId: prev.assignmentId,
      giver: affectedGiver,
      expectedVersion: newVersion,
      expectedTokenId: newToken,
    });
    out.push({ action: `CycleCollapse(remove=3,affected=${affectedGiver})`, state: n });
  }

  // 3. Edit Email of participant 0 (ADR-0004: rotates token, resets revealed=false and emailStatus=pending)
  if (s.nextTokenId + 1 <= MAX_TOKENS) {
    const n = cloneState(s);
    const prev = n.assignments[0]!;
    const newVersion = prev.deliveryVersion + 1;
    const newToken = n.nextTokenId++;
    recordRotatedAssignment(n, 0, prev, {
      assignmentId: prev.assignmentId,
      recipient: prev.recipient,
      tokenId: newToken,
      deliveryVersion: newVersion,
      revealed: BUG_MODE === "reset" ? prev.revealed : false,
      emailStatus: "pending",
    });
    n.queue.push({
      assignmentId: prev.assignmentId,
      giver: 0,
      expectedVersion: newVersion,
      expectedTokenId: newToken,
    });
    out.push({ action: "EditEmail(0)", state: n });
  }

  // 4. Redraw All (replaces all assignments with fresh assignmentIds, rotated tokens, reversed cycle)
  if (s.participants.length >= 3 && s.nextTokenId + s.participants.length <= MAX_TOKENS) {
    const n = cloneState(s);
    const ordered = [...n.participants].reverse();
    for (let i = 0; i < ordered.length; i++) {
      const giver = ordered[i]!;
      const recipient = ordered[(i + 1) % ordered.length]!;
      const prev = s.assignments[giver];
      const tokenId = n.nextTokenId++;
      const assignmentId = n.nextAssignmentId++;
      recordRotatedAssignment(n, giver, prev, {
        assignmentId,
        recipient,
        tokenId,
        deliveryVersion: 1,
        revealed: BUG_MODE === "reset" ? Boolean(prev?.revealed) : false,
        emailStatus: "pending",
      });
      n.queue.push({
        assignmentId,
        giver,
        expectedVersion: 1,
        expectedTokenId: tokenId,
      });
    }
    out.push({ action: "Redraw", state: n });
  }

  // 5. Reset to Draft
  {
    const n = cloneState(s);
    n.status = "draft";
    n.assignments = {};
    out.push({ action: "ResetToDraft", state: n });
  }

  // 6. Async Worker processes any queued job (models out-of-order execution!)
  for (let i = 0; i < s.queue.length; i++) {
    const n = cloneState(s);
    const [job] = n.queue.splice(i, 1);
    const current = n.assignments[job!.giver];
    const matchesCurrentRow = Boolean(
      current &&
        current.assignmentId === job!.assignmentId &&
        current.deliveryVersion === job!.expectedVersion &&
        current.tokenId === job!.expectedTokenId &&
        current.emailStatus === "pending",
    );

    if (BUG_MODE === "worker") {
      // Buggy worker: skips optimistic (assignmentId, deliveryVersion, emailStatus) predicate!
      if (current) {
        if (!matchesCurrentRow) {
          n.staleDeliveryOverwritten = true;
          n.staleEmailSent = true;
        }
        current.emailStatus = "sent";
      }
    } else {
      // Optimistic predicate: WHERE id = $assignmentId AND giver_id = $giverId AND delivery_version = $version AND email_status = 'pending'
      if (matchesCurrentRow && current) {
        current.emailStatus = "sent";
      }
      // Otherwise 0 rows updated -> cleanly aborted, no email sent, no overwrite!
    }
    out.push({
      action: `WorkerSend(giver=${job!.giver},a=${job!.assignmentId},v=${job!.expectedVersion})`,
      state: n,
    });
  }

  // 7. Participant attempts to unwrap ANY previously observed token (including stale/revoked tokens)
  for (const [tokenStr, meta] of Object.entries(s.observedTokens)) {
    const tokenId = Number(tokenStr);
    const current = s.assignments[meta.giver];
    const isActiveToken = Boolean(s.status === "drawn" && current && current.tokenId === tokenId);
    if (isActiveToken && !current!.revealed) {
      const n = cloneState(s);
      n.assignments[meta.giver]!.revealed = true;
      out.push({ action: `UnwrapActive(giver=${meta.giver},t=${tokenId})`, state: n });
    } else if (!isActiveToken) {
      const n = cloneState(s);
      if (BUG_MODE === "reveal") {
        // Buggy reveal handler: allows lookup of revoked/stale token instead of returning 404
        n.staleTokenRevealed = true;
      }
      // Production handler hashes token and looks up active assignment row -> 404 NOT_FOUND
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
    nextAssignmentId: 1,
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
