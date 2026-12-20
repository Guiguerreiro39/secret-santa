import type {
  CreateSecretSantaListInput,
  ListsRepositoryPort,
  SecretSantaListRecord,
  UpdateSecretSantaListInput,
} from "@/core/ports/lists-repository";
import type { AppDatabase } from "@/infra/db/client";
import { eq } from "drizzle-orm";

import { normalizeDbError } from "@/infra/db/errors";
import { secretSantaLists } from "@/infra/db/schema/secret-santa-lists";

export class DrizzleListsRepository implements ListsRepositoryPort {
  constructor(private readonly db: AppDatabase) {}

  async create(input: CreateSecretSantaListInput): Promise<SecretSantaListRecord> {
    try {
      const [created] = await this.db
        .insert(secretSantaLists)
        .values({
          name: input.name,
          exchangeDate: input.exchangeDate ?? null,
          budget: input.budget ?? null,
          description: input.description ?? null,
          passphraseHash: input.passphraseHash,
          passphraseSalt: input.passphraseSalt,
        })
        .returning();

      return created;
    }
    catch (err) {
      throw normalizeDbError(err);
    }
  }

  async findById(id: string): Promise<SecretSantaListRecord | null> {
    const [row] = await this.db
      .select()
      .from(secretSantaLists)
      .where(eq(secretSantaLists.id, id))
      .limit(1);

    return row ?? null;
  }

  async update(
    id: string,
    patch: UpdateSecretSantaListInput,
  ): Promise<SecretSantaListRecord | null> {
    const updates: Partial<typeof secretSantaLists.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (patch.name !== undefined) {
      updates.name = patch.name;
    }
    if (patch.exchangeDate !== undefined) {
      updates.exchangeDate = patch.exchangeDate;
    }
    if (patch.budget !== undefined) {
      updates.budget = patch.budget;
    }
    if (patch.description !== undefined) {
      updates.description = patch.description;
    }

    try {
      const [updated] = await this.db
        .update(secretSantaLists)
        .set(updates)
        .where(eq(secretSantaLists.id, id))
        .returning();

      return updated ?? null;
    }
    catch (err) {
      throw normalizeDbError(err);
    }
  }

  async delete(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(secretSantaLists)
      .where(eq(secretSantaLists.id, id))
      .returning({ id: secretSantaLists.id });

    return deleted.length > 0;
  }
}
