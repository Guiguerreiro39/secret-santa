import type {
  CreateParticipantInput,
  ParticipantRecord,
  ParticipantsRepositoryPort,
  UpdateParticipantInput,
} from "@/core/ports/participants-repository";
import type { AppDatabase } from "@/infra/db/client";
import { and, asc, eq } from "drizzle-orm";

import { AppError, ConflictError, NotFoundError } from "@/core/errors";
import { normalizeDbError } from "@/infra/db/errors";
import { participants } from "@/infra/db/schema/participants";
import { secretSantaLists } from "@/infra/db/schema/secret-santa-lists";

const PARTICIPANTS_EMAIL_UNIQUE_INDEX = "participants_list_id_email_idx";

function extractConstraintName(err: unknown): string | undefined {
  const seen = new Set<unknown>();
  let current: unknown = err;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const record = current as { constraint?: unknown; cause?: unknown };
    if (typeof record.constraint === "string" && record.constraint.length > 0) {
      return record.constraint;
    }
    current = record.cause;
  }
  return undefined;
}

export function mapParticipantDbError(err: unknown): unknown {
  // Never rewrite domain AppErrors (such as LIST_NOT_DRAWN or PARTICIPANT_ALREADY_ASSIGNED).
  if (err instanceof AppError) {
    return err;
  }
  const normalized = normalizeDbError(err);
  if (normalized instanceof ConflictError) {
    const constraint = extractConstraintName(err);
    if (constraint === undefined || constraint === PARTICIPANTS_EMAIL_UNIQUE_INDEX) {
      return new ConflictError(
        "A Participant with this email address is already on this Secret Santa List.",
        { code: "DUPLICATE_EMAIL", cause: err },
      );
    }
  }
  return normalized;
}

type DbTransaction = Parameters<Parameters<AppDatabase["transaction"]>[0]>[0];

async function requireDraftList(tx: DbTransaction, listId: string): Promise<void> {
  const [list] = await tx
    .select({ id: secretSantaLists.id, status: secretSantaLists.status })
    .from(secretSantaLists)
    .where(eq(secretSantaLists.id, listId))
    .for("update")
    .limit(1);

  if (!list) {
    throw new NotFoundError("Secret Santa List not found");
  }
  if (list.status !== "draft") {
    throw new ConflictError("This Secret Santa List has already been drawn.", {
      code: "LIST_ALREADY_DRAWN",
    });
  }
}

export class DrizzleParticipantsRepository implements ParticipantsRepositoryPort {
  constructor(private readonly db: AppDatabase) {}

  async listByListId(listId: string): Promise<ParticipantRecord[]> {
    return this.db
      .select()
      .from(participants)
      .where(eq(participants.listId, listId))
      .orderBy(asc(participants.createdAt), asc(participants.id));
  }

  async findById(listId: string, participantId: string): Promise<ParticipantRecord | null> {
    const [row] = await this.db
      .select()
      .from(participants)
      .where(and(eq(participants.listId, listId), eq(participants.id, participantId)))
      .limit(1);

    return row ?? null;
  }

  async create(input: CreateParticipantInput): Promise<ParticipantRecord> {
    try {
      return await this.db.transaction(async (tx) => {
        await requireDraftList(tx, input.listId);
        const [created] = await tx
          .insert(participants)
          .values({
            listId: input.listId,
            name: input.name,
            email: input.email.trim().toLowerCase(),
            giftHint: input.giftHint ?? null,
          })
          .returning();

        return created;
      });
    }
    catch (err) {
      throw mapParticipantDbError(err);
    }
  }

  async update(
    listId: string,
    participantId: string,
    patch: UpdateParticipantInput,
  ): Promise<ParticipantRecord | null> {
    const updates: Partial<typeof participants.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (patch.name !== undefined) {
      updates.name = patch.name;
    }
    if (patch.email !== undefined) {
      updates.email = patch.email.trim().toLowerCase();
    }
    if (patch.giftHint !== undefined) {
      updates.giftHint = patch.giftHint;
    }

    try {
      return await this.db.transaction(async (tx) => {
        await requireDraftList(tx, listId);
        const [updated] = await tx
          .update(participants)
          .set(updates)
          .where(and(eq(participants.listId, listId), eq(participants.id, participantId)))
          .returning();

        return updated ?? null;
      });
    }
    catch (err) {
      throw mapParticipantDbError(err);
    }
  }

  async delete(listId: string, participantId: string): Promise<boolean> {
    try {
      return await this.db.transaction(async (tx) => {
        await requireDraftList(tx, listId);
        const deleted = await tx
          .delete(participants)
          .where(and(eq(participants.listId, listId), eq(participants.id, participantId)))
          .returning({ id: participants.id });

        return deleted.length > 0;
      });
    }
    catch (err) {
      throw mapParticipantDbError(err);
    }
  }
}
