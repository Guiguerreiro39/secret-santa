import type {
  AssignmentRecord,
  AssignmentsRepositoryPort,
  CompleteDeliveryInput,
  DrawListInput,
  DrawListResult,
  MarkRevealedResult,
  PrepareBulkResendInput,
  PrepareBulkResendResult,
  PrepareParticipantResendInput,
  PrepareParticipantResendResult,
  RevealContextRecord,
} from "@/core/ports/assignments-repository";
import type { AppDatabase } from "@/infra/db/client";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import { ConflictError, NotFoundError } from "@/core/errors";
import { normalizeDbError } from "@/infra/db/errors";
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

async function requireDrawnList(tx: DbTransaction, listId: string): Promise<void> {
  const [list] = await tx
    .select({ id: secretSantaLists.id, status: secretSantaLists.status })
    .from(secretSantaLists)
    .where(eq(secretSantaLists.id, listId))
    .limit(1);

  if (!list) {
    throw new NotFoundError("Secret Santa List not found");
  }
  if (list.status !== "drawn") {
    throw new ConflictError("Run the Secret Santa draw before resending invite emails.", {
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
