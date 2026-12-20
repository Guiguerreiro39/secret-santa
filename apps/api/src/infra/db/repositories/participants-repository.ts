import type {
  CreateParticipantInput,
  ParticipantRecord,
  ParticipantsRepositoryPort,
  UpdateParticipantInput,
} from "@/core/ports/participants-repository";
import type { AppDatabase } from "@/infra/db/client";
import { and, asc, eq } from "drizzle-orm";

import { ConflictError } from "@/core/errors";
import { normalizeDbError } from "@/infra/db/errors";
import { participants } from "@/infra/db/schema/participants";

function mapParticipantDbError(err: unknown): unknown {
  const normalized = normalizeDbError(err);
  if (normalized instanceof ConflictError) {
    return new ConflictError(
      "A participant with this email address is already on this Secret Santa List.",
      { code: "DUPLICATE_EMAIL", cause: err },
    );
  }
  return normalized;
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

  async findByIdInList(listId: string, participantId: string): Promise<ParticipantRecord | null> {
    const [row] = await this.db
      .select()
      .from(participants)
      .where(and(eq(participants.listId, listId), eq(participants.id, participantId)))
      .limit(1);

    return row ?? null;
  }

  async create(input: CreateParticipantInput): Promise<ParticipantRecord> {
    try {
      const [created] = await this.db
        .insert(participants)
        .values({
          listId: input.listId,
          name: input.name,
          email: input.email,
          giftHint: input.giftHint ?? null,
        })
        .returning();

      return created;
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
      updates.email = patch.email;
    }
    if (patch.giftHint !== undefined) {
      updates.giftHint = patch.giftHint;
    }

    try {
      const [updated] = await this.db
        .update(participants)
        .set(updates)
        .where(and(eq(participants.listId, listId), eq(participants.id, participantId)))
        .returning();

      return updated ?? null;
    }
    catch (err) {
      throw mapParticipantDbError(err);
    }
  }

  async delete(listId: string, participantId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(participants)
      .where(and(eq(participants.listId, listId), eq(participants.id, participantId)))
      .returning({ id: participants.id });

    return deleted.length > 0;
  }
}
