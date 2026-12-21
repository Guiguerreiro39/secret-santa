import type {
  AssignmentRecord,
  AssignmentsRepositoryPort,
  CollapseParticipantInput,
  CollapseParticipantResult,
  CompleteDeliveryInput,
  DrawListInput,
  DrawListResult,
  MarkRevealedResult,
  PrepareBulkResendInput,
  PrepareBulkResendResult,
  PrepareParticipantResendInput,
  PrepareParticipantResendResult,
  RedrawListInput,
  ResetListResult,
  RevealContextRecord,
  SpliceParticipantInput,
  SpliceParticipantResult,
  UpdateDrawnParticipantInput,
  UpdateDrawnParticipantResult,
} from "@/core/ports/assignments-repository";
import type { AppDatabase } from "@/infra/db/client";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import { ConflictError, NotFoundError } from "@/core/errors";
import { normalizeDbError } from "@/infra/db/errors";
import { mapParticipantDbError } from "@/infra/db/repositories/participants-repository";
import { assignments } from "@/infra/db/schema/assignments";
import { participants } from "@/infra/db/schema/participants";
import { secretSantaLists } from "@/infra/db/schema/secret-santa-lists";

type DbTransaction = Parameters<Parameters<AppDatabase["transaction"]>[0]>[0];

function computeCooldownRemainingSeconds(
  assignment: Pick<AssignmentRecord, "emailStatus" | "lastEmailSentAt" | "updatedAt">,
  nowMs: number,
  cooldownMs: number,
): number {
  let latestBlockedMs: number | null = null;

  if (assignment.lastEmailSentAt !== null) {
    latestBlockedMs = assignment.lastEmailSentAt.getTime();
  }

  // Also enforce cooldown while an invite is actively queued/in-flight (`pending`)
  // so repeated resend clicks cannot flood duplicate jobs, while keeping `failed`
  // deliveries immediately retryable.
  if (assignment.emailStatus === "pending") {
    const pendingSinceMs = assignment.updatedAt.getTime();
    latestBlockedMs = latestBlockedMs === null
      ? pendingSinceMs
      : Math.max(latestBlockedMs, pendingSinceMs);
  }

  if (latestBlockedMs === null) {
    return 0;
  }

  const elapsedMs = nowMs - latestBlockedMs;
  if (elapsedMs >= cooldownMs) {
    return 0;
  }

  return Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
}

async function requireDrawnList(
  tx: DbTransaction,
  listId: string,
  notDrawnMessage = "Run the Secret Santa draw before resending invite emails.",
): Promise<void> {
  const [list] = await tx
    .select({ id: secretSantaLists.id, status: secretSantaLists.status })
    .from(secretSantaLists)
    .where(eq(secretSantaLists.id, listId))
    .for("update")
    .limit(1);

  if (!list) {
    throw new NotFoundError("Secret Santa List not found");
  }
  if (list.status !== "drawn") {
    throw new ConflictError(notDrawnMessage, {
      code: "LIST_NOT_DRAWN",
    });
  }
}

async function selectRevealContext(
  executor: Pick<AppDatabase, "select">,
  tokenHash: string,
): Promise<RevealContextRecord | null> {
  const [row] = await executor
    .select({
      assignmentId: assignments.id,
      listId: secretSantaLists.id,
      listName: secretSantaLists.name,
      exchangeDate: secretSantaLists.exchangeDate,
      budget: secretSantaLists.budget,
      description: secretSantaLists.description,
      giverId: assignments.giverId,
      recipientId: assignments.recipientId,
      revealedAt: assignments.revealedAt,
    })
    .from(assignments)
    .innerJoin(secretSantaLists, eq(assignments.listId, secretSantaLists.id))
    .where(and(eq(assignments.revealTokenHash, tokenHash), eq(secretSantaLists.status, "drawn")))
    .limit(1);

  if (!row) {
    return null;
  }

  const pair = await executor
    .select({
      id: participants.id,
      name: participants.name,
      giftHint: participants.giftHint,
    })
    .from(participants)
    .where(inArray(participants.id, [row.giverId, row.recipientId]));

  const giver = pair.find(p => p.id === row.giverId);
  const recipient = pair.find(p => p.id === row.recipientId);
  if (!giver || !recipient) {
    return null;
  }

  return {
    assignmentId: row.assignmentId,
    listId: row.listId,
    listName: row.listName,
    exchangeDate: row.exchangeDate,
    budget: row.budget,
    description: row.description,
    giverId: row.giverId,
    giverName: giver.name,
    recipientId: row.recipientId,
    recipientName: recipient.name,
    recipientGiftHint: recipient.giftHint,
    revealedAt: row.revealedAt,
  };
}

export class DrizzleAssignmentsRepository implements AssignmentsRepositoryPort {
  constructor(private readonly db: AppDatabase) {}

  async listByListId(listId: string): Promise<AssignmentRecord[]> {
    return this.db
      .select()
      .from(assignments)
      .where(eq(assignments.listId, listId))
      .orderBy(asc(assignments.createdAt), asc(assignments.id));
  }

  async findByGiver(listId: string, participantId: string): Promise<AssignmentRecord | null> {
    const [row] = await this.db
      .select()
      .from(assignments)
      .where(and(eq(assignments.listId, listId), eq(assignments.giverId, participantId)))
      .limit(1);

    return row ?? null;
  }

  async findRevealContextByTokenHash(tokenHash: string): Promise<RevealContextRecord | null> {
    return selectRevealContext(this.db, tokenHash);
  }

  async markRevealedByTokenHash(
    tokenHash: string,
    revealedAt: Date,
  ): Promise<MarkRevealedResult | null> {
    try {
      return await this.db.transaction(async (tx) => {
        // Atomic conditional stamp guarantees only the first concurrent caller transitions NULL -> timestamp.
        const [newlyRevealed] = await tx
          .update(assignments)
          .set({
            revealedAt,
            updatedAt: revealedAt,
          })
          .where(
            and(
              eq(assignments.revealTokenHash, tokenHash),
              isNull(assignments.revealedAt),
            ),
          )
          .returning({ id: assignments.id });

        const context = await selectRevealContext(tx, tokenHash);
        if (!context || context.revealedAt === null) {
          return null;
        }

        return {
          context: {
            ...context,
            revealedAt: context.revealedAt,
          },
          justRevealed: newlyRevealed !== undefined,
        };
      });
    }
    catch (err) {
      throw normalizeDbError(err);
    }
  }

  async drawList(input: DrawListInput): Promise<DrawListResult> {
    try {
      return await this.db.transaction(async (tx) => {
        const now = new Date();
        const [updatedList] = await tx
          .update(secretSantaLists)
          .set({
            status: "drawn",
            updatedAt: now,
          })
          .where(and(eq(secretSantaLists.id, input.listId), eq(secretSantaLists.status, "draft")))
          .returning();

        if (!updatedList) {
          const [existing] = await tx
            .select({ id: secretSantaLists.id })
            .from(secretSantaLists)
            .where(eq(secretSantaLists.id, input.listId))
            .limit(1);

          if (!existing) {
            throw new NotFoundError("Secret Santa List not found");
          }

          throw new ConflictError("This Secret Santa List has already been drawn.", {
            code: "LIST_ALREADY_DRAWN",
          });
        }

        const roster = await tx
          .select()
          .from(participants)
          .where(eq(participants.listId, input.listId))
          .orderBy(asc(participants.createdAt), asc(participants.id));

        const planned = input.buildAssignments(roster);

        const insertedAssignments = await tx
          .insert(assignments)
          .values(
            planned.map(entry => ({
              listId: input.listId,
              giverId: entry.giverId,
              recipientId: entry.recipientId,
              revealTokenHash: entry.revealTokenHash,
              revealTokenEncrypted: entry.revealTokenEncrypted,
              deliveryVersion: 1,
              emailStatus: "pending" as const,
            })),
          )
          .returning();

        return {
          list: updatedList,
          participants: roster,
          assignments: insertedAssignments,
        };
      });
    }
    catch (err) {
      throw normalizeDbError(err);
    }
  }

  async spliceParticipant(input: SpliceParticipantInput): Promise<SpliceParticipantResult> {
    try {
      return await this.db.transaction(async (tx) => {
        await requireDrawnList(tx, input.listId, "This Secret Santa List is not in Drawn state.");

        const existingAssignments = await tx
          .select()
          .from(assignments)
          .where(eq(assignments.listId, input.listId))
          .orderBy(asc(assignments.createdAt), asc(assignments.id))
          .for("update");

        const now = new Date();
        const [createdParticipant] = await tx
          .insert(participants)
          .values({
            listId: input.listId,
            name: input.participant.name,
            email: input.participant.email.trim().toLowerCase(),
            giftHint: input.participant.giftHint,
          })
          .returning();

        const plan = input.planSplice(existingAssignments, createdParticipant.id);
        const affectedExisting = existingAssignments.find(a => a.giverId === plan.affectedGiverId);
        if (!affectedExisting) {
          throw new NotFoundError("Affected giver assignment not found");
        }

        const roster = await tx
          .select()
          .from(participants)
          .where(eq(participants.listId, input.listId))
          .orderBy(asc(participants.createdAt), asc(participants.id));

        const affectedGiverRecord = roster.find(p => p.id === plan.affectedGiverId);
        if (!affectedGiverRecord) {
          throw new NotFoundError("Affected giver participant not found");
        }

        // Step 1: Update G -> R to G -> New first so R is freed from recipient_id UNIQUE constraint.
        const [affectedGiverAssignment] = await tx
          .update(assignments)
          .set({
            recipientId: createdParticipant.id,
            revealTokenHash: plan.affectedGiverToken.tokenHash,
            revealTokenEncrypted: plan.affectedGiverToken.tokenEncrypted,
            revealedAt: null,
            deliveryVersion: sql`${assignments.deliveryVersion} + 1`,
            emailStatus: "pending",
            lastEmailError: null,
            updatedAt: now,
          })
          .where(eq(assignments.id, affectedExisting.id))
          .returning();

        // Step 2: Insert New -> R safely now that R is no longer referenced as a recipient.
        const [newAssignment] = await tx
          .insert(assignments)
          .values({
            listId: input.listId,
            giverId: createdParticipant.id,
            recipientId: plan.newParticipantRecipientId,
            revealTokenHash: plan.newParticipantToken.tokenHash,
            revealTokenEncrypted: plan.newParticipantToken.tokenEncrypted,
            deliveryVersion: 1,
            emailStatus: "pending",
          })
          .returning();

        await tx
          .update(secretSantaLists)
          .set({ updatedAt: now })
          .where(eq(secretSantaLists.id, input.listId));

        return {
          participant: createdParticipant,
          newAssignment,
          affectedGiverAssignment,
          affectedGiver: {
            id: affectedGiverRecord.id,
            name: affectedGiverRecord.name,
            wasRevealed: affectedExisting.revealedAt !== null,
          },
          participants: roster,
        };
      });
    }
    catch (err) {
      throw mapParticipantDbError(err);
    }
  }

  async collapseParticipant(input: CollapseParticipantInput): Promise<CollapseParticipantResult> {
    try {
      return await this.db.transaction(async (tx) => {
        await requireDrawnList(tx, input.listId, "This Secret Santa List is not in Drawn state.");

        const [targetParticipant] = await tx
          .select()
          .from(participants)
          .where(and(eq(participants.listId, input.listId), eq(participants.id, input.participantId)))
          .limit(1);

        if (!targetParticipant) {
          throw new NotFoundError("Participant not found on this Secret Santa List");
        }

        const existingAssignments = await tx
          .select()
          .from(assignments)
          .where(eq(assignments.listId, input.listId))
          .orderBy(asc(assignments.createdAt), asc(assignments.id))
          .for("update");

        const plan = input.planCollapse(existingAssignments, input.participantId);
        const affectedExisting = existingAssignments.find(a => a.giverId === plan.affectedGiverId);
        if (!affectedExisting) {
          throw new NotFoundError("Affected giver assignment not found");
        }

        const [affectedGiverRecord] = await tx
          .select()
          .from(participants)
          .where(and(eq(participants.listId, input.listId), eq(participants.id, plan.affectedGiverId)))
          .limit(1);

        if (!affectedGiverRecord) {
          throw new NotFoundError("Affected giver participant not found");
        }

        const now = new Date();

        // Step 1: Delete Removed -> R first to release R from the recipient_id UNIQUE constraint.
        await tx
          .delete(assignments)
          .where(and(eq(assignments.listId, input.listId), eq(assignments.giverId, input.participantId)));

        // Step 2: Rewire G -> Removed to G -> R before deleting Removed from participants
        // so ON DELETE CASCADE on recipient_id cannot delete G's assignment row.
        const [affectedGiverAssignment] = await tx
          .update(assignments)
          .set({
            recipientId: plan.newRecipientId,
            revealTokenHash: plan.affectedGiverToken.tokenHash,
            revealTokenEncrypted: plan.affectedGiverToken.tokenEncrypted,
            revealedAt: null,
            deliveryVersion: sql`${assignments.deliveryVersion} + 1`,
            emailStatus: "pending",
            lastEmailError: null,
            updatedAt: now,
          })
          .where(eq(assignments.id, affectedExisting.id))
          .returning();

        // Step 3: Delete Removed from participants cleanly (zero remaining assignment references).
        await tx
          .delete(participants)
          .where(and(eq(participants.listId, input.listId), eq(participants.id, input.participantId)));

        await tx
          .update(secretSantaLists)
          .set({ updatedAt: now })
          .where(eq(secretSantaLists.id, input.listId));

        return {
          deletedParticipantId: input.participantId,
          affectedGiverAssignment,
          affectedGiver: {
            id: affectedGiverRecord.id,
            name: affectedGiverRecord.name,
            wasRevealed: affectedExisting.revealedAt !== null,
          },
        };
      });
    }
    catch (err) {
      throw normalizeDbError(err);
    }
  }

  async updateParticipantInDrawnList(
    input: UpdateDrawnParticipantInput,
  ): Promise<UpdateDrawnParticipantResult> {
    try {
      return await this.db.transaction(async (tx) => {
        await requireDrawnList(tx, input.listId, "This Secret Santa List is not in Drawn state.");

        const [existing] = await tx
          .select()
          .from(participants)
          .where(and(eq(participants.listId, input.listId), eq(participants.id, input.participantId)))
          .for("update")
          .limit(1);

        if (!existing) {
          throw new NotFoundError("Participant not found on this Secret Santa List");
        }

        const now = new Date();
        const normalizedEmail = input.patch.email !== undefined
          ? input.patch.email.trim().toLowerCase()
          : undefined;
        const emailChanged = normalizedEmail !== undefined && normalizedEmail !== existing.email;

        const updates: Partial<typeof participants.$inferInsert> = {
          updatedAt: now,
        };
        if (input.patch.name !== undefined) {
          updates.name = input.patch.name;
        }
        if (normalizedEmail !== undefined) {
          updates.email = normalizedEmail;
        }
        if (input.patch.giftHint !== undefined) {
          updates.giftHint = input.patch.giftHint;
        }

        const [updatedParticipant] = await tx
          .update(participants)
          .set(updates)
          .where(and(eq(participants.listId, input.listId), eq(participants.id, input.participantId)))
          .returning();

        const [existingAssignment] = await tx
          .select()
          .from(assignments)
          .where(and(eq(assignments.listId, input.listId), eq(assignments.giverId, input.participantId)))
          .for("update")
          .limit(1);

        let finalAssignment: AssignmentRecord | null = existingAssignment ?? null;
        let emailRotated = false;

        if (emailChanged && existingAssignment) {
          const generated = input.generateToken();
          const [rotated] = await tx
            .update(assignments)
            .set({
              revealTokenHash: generated.tokenHash,
              revealTokenEncrypted: generated.tokenEncrypted,
              revealedAt: null,
              deliveryVersion: sql`${assignments.deliveryVersion} + 1`,
              emailStatus: "pending",
              lastEmailError: null,
              updatedAt: now,
            })
            .where(eq(assignments.id, existingAssignment.id))
            .returning();

          finalAssignment = rotated;
          emailRotated = true;
        }

        await tx
          .update(secretSantaLists)
          .set({ updatedAt: now })
          .where(eq(secretSantaLists.id, input.listId));

        const roster = await tx
          .select()
          .from(participants)
          .where(eq(participants.listId, input.listId))
          .orderBy(asc(participants.createdAt), asc(participants.id));

        return {
          participant: updatedParticipant,
          assignment: finalAssignment,
          emailRotated,
          participants: roster,
        };
      });
    }
    catch (err) {
      throw mapParticipantDbError(err);
    }
  }

  async redrawList(input: RedrawListInput): Promise<DrawListResult> {
    try {
      return await this.db.transaction(async (tx) => {
        await requireDrawnList(
          tx,
          input.listId,
          "Run the initial Secret Santa draw before redrawing.",
        );

        const roster = await tx
          .select()
          .from(participants)
          .where(eq(participants.listId, input.listId))
          .orderBy(asc(participants.createdAt), asc(participants.id));

        const existingAssignments = await tx
          .select()
          .from(assignments)
          .where(eq(assignments.listId, input.listId))
          .orderBy(asc(assignments.createdAt), asc(assignments.id))
          .for("update");

        const prevVersionByGiver = new Map<string, number>(
          existingAssignments.map(entry => [entry.giverId, entry.deliveryVersion]),
        );

        const planned = input.buildAssignments(roster);
        const now = new Date();

        await tx
          .delete(assignments)
          .where(eq(assignments.listId, input.listId));

        const insertedAssignments = await tx
          .insert(assignments)
          .values(
            planned.map(entry => ({
              listId: input.listId,
              giverId: entry.giverId,
              recipientId: entry.recipientId,
              revealTokenHash: entry.revealTokenHash,
              revealTokenEncrypted: entry.revealTokenEncrypted,
              revealedAt: null,
              // Strictly exceed any previous deliveryVersion so in-flight jobs from prior draws abort.
              deliveryVersion: (prevVersionByGiver.get(entry.giverId) ?? 0) + 1,
              emailStatus: "pending" as const,
              lastEmailSentAt: null,
              lastEmailError: null,
            })),
          )
          .returning();

        const [updatedList] = await tx
          .update(secretSantaLists)
          .set({ updatedAt: now })
          .where(eq(secretSantaLists.id, input.listId))
          .returning();

        return {
          list: updatedList,
          participants: roster,
          assignments: insertedAssignments,
        };
      });
    }
    catch (err) {
      throw normalizeDbError(err);
    }
  }

  async resetListToDraft(listId: string): Promise<ResetListResult> {
    try {
      return await this.db.transaction(async (tx) => {
        await requireDrawnList(
          tx,
          listId,
          "This Secret Santa List is already in Draft state.",
        );

        const now = new Date();
        await tx
          .delete(assignments)
          .where(eq(assignments.listId, listId));

        const [updatedList] = await tx
          .update(secretSantaLists)
          .set({
            status: "draft",
            updatedAt: now,
          })
          .where(eq(secretSantaLists.id, listId))
          .returning();

        const roster = await tx
          .select()
          .from(participants)
          .where(eq(participants.listId, listId))
          .orderBy(asc(participants.createdAt), asc(participants.id));

        return {
          list: updatedList,
          participants: roster,
        };
      });
    }
    catch (err) {
      throw normalizeDbError(err);
    }
  }

  async prepareParticipantResend(
    input: PrepareParticipantResendInput,
  ): Promise<PrepareParticipantResendResult> {
    try {
      return await this.db.transaction(async (tx) => {
        await requireDrawnList(tx, input.listId);

        // Row-level FOR UPDATE lock serializes concurrent resend requests and worker completions.
        const [assignment] = await tx
          .select()
          .from(assignments)
          .where(and(eq(assignments.listId, input.listId), eq(assignments.giverId, input.participantId)))
          .for("update")
          .limit(1);

        if (!assignment) {
          throw new NotFoundError("Participant assignment not found on this Secret Santa List");
        }

        const retryAfterSeconds = computeCooldownRemainingSeconds(
          assignment,
          input.now.getTime(),
          input.cooldownMs,
        );
        if (retryAfterSeconds > 0) {
          return {
            status: "cooldown",
            retryAfterSeconds,
          };
        }

        const [updated] = await tx
          .update(assignments)
          .set({
            deliveryVersion: sql`${assignments.deliveryVersion} + 1`,
            emailStatus: "pending",
            lastEmailError: null,
            updatedAt: input.now,
          })
          .where(eq(assignments.id, assignment.id))
          .returning();

        return {
          status: "queued",
          assignment: updated,
        };
      });
    }
    catch (err) {
      throw normalizeDbError(err);
    }
  }

  async prepareBulkResend(input: PrepareBulkResendInput): Promise<PrepareBulkResendResult> {
    try {
      return await this.db.transaction(async (tx) => {
        await requireDrawnList(tx, input.listId);

        // Lock all list assignments in deterministic order to prevent concurrent cooldown races or deadlocks.
        const allAssignments = await tx
          .select()
          .from(assignments)
          .where(eq(assignments.listId, input.listId))
          .orderBy(asc(assignments.createdAt), asc(assignments.id))
          .for("update");

        const scoped = input.scope === "unopened"
          ? allAssignments.filter(entry => entry.revealedAt === null)
          : allAssignments;

        const nowMs = input.now.getTime();
        const eligibleIds: string[] = [];
        let skippedCooldownCount = 0;

        for (const entry of scoped) {
          const retryAfter = computeCooldownRemainingSeconds(
            entry,
            nowMs,
            input.cooldownMs,
          );
          if (retryAfter > 0) {
            skippedCooldownCount += 1;
          }
          else {
            eligibleIds.push(entry.id);
          }
        }

        if (eligibleIds.length === 0) {
          return {
            queued: [],
            skippedCooldownCount,
          };
        }

        const updated = await tx
          .update(assignments)
          .set({
            deliveryVersion: sql`${assignments.deliveryVersion} + 1`,
            emailStatus: "pending",
            lastEmailError: null,
            updatedAt: input.now,
          })
          .where(inArray(assignments.id, eligibleIds))
          .returning();

        return {
          queued: updated,
          skippedCooldownCount,
        };
      });
    }
    catch (err) {
      throw normalizeDbError(err);
    }
  }

  async completeDeliveryOptimistic(input: CompleteDeliveryInput): Promise<boolean> {
    const patch = input.status === "sent"
      ? {
          emailStatus: "sent" as const,
          lastEmailSentAt: input.sentAt,
          lastEmailError: null,
          updatedAt: input.sentAt,
        }
      : {
          emailStatus: "failed" as const,
          lastEmailError: input.error,
          updatedAt: input.failedAt,
        };

    const updated = await this.db
      .update(assignments)
      .set(patch)
      .where(
        and(
          eq(assignments.listId, input.listId),
          eq(assignments.giverId, input.participantId),
          eq(assignments.deliveryVersion, input.deliveryVersion),
          eq(assignments.emailStatus, "pending"),
        ),
      )
      .returning({ id: assignments.id });

    return updated.length > 0;
  }
}
