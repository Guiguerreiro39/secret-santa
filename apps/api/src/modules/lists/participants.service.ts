import type { SecretSantaListRecord } from "@/core/ports/lists-repository";
import type {
  ParticipantRecord,
  ParticipantsRepositoryPort,
} from "@/core/ports/participants-repository";

import { ConflictError, NotFoundError } from "@/core/errors";

export interface AddParticipantDraftInput {
  name: string;
  email: string;
  giftHint?: string | null;
}

export interface UpdateParticipantDraftInput {
  name?: string;
  email?: string;
  giftHint?: string | null;
}

export function normalizeParticipantEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeOptionalText(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function assertDraftList(list: SecretSantaListRecord): void {
  if (list.status !== "draft") {
    throw new ConflictError(
      "Draft participant CRUD requires a Draft Secret Santa List.",
      { code: "LIST_ALREADY_DRAWN" },
    );
  }
}

/**
 * Domain service seam for Draft-state participant CRUD on a Secret Santa List.
 * Fails closed when `list.status !== "draft"`; Drawn-state mutations (Cycle
 * Splice, Cycle Collapse, email rotation) execute atomically via
 * `AssignmentsRepositoryPort`.
 */
export function createParticipantsService(participantsRepo: ParticipantsRepositoryPort) {
  return {
    listForList: (listId: string): Promise<ParticipantRecord[]> =>
      participantsRepo.listByListId(listId),

    addParticipant: async (
      list: SecretSantaListRecord,
      input: AddParticipantDraftInput,
    ): Promise<ParticipantRecord> => {
      assertDraftList(list);
      return participantsRepo.create({
        listId: list.id,
        name: input.name.trim(),
        email: normalizeParticipantEmail(input.email),
        giftHint: normalizeOptionalText(input.giftHint) ?? null,
      });
    },

    updateParticipant: async (
      list: SecretSantaListRecord,
      participantId: string,
      input: UpdateParticipantDraftInput,
    ): Promise<ParticipantRecord> => {
      assertDraftList(list);
      const updated = await participantsRepo.update(list.id, participantId, {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.email !== undefined ? { email: normalizeParticipantEmail(input.email) } : {}),
        ...(input.giftHint !== undefined
          ? { giftHint: normalizeOptionalText(input.giftHint) ?? null }
          : {}),
      });

      if (!updated) {
        throw new NotFoundError("Participant not found on this Secret Santa List");
      }

      return updated;
    },

    removeParticipant: async (
      list: SecretSantaListRecord,
      participantId: string,
    ): Promise<void> => {
      assertDraftList(list);
      const deleted = await participantsRepo.delete(list.id, participantId);
      if (!deleted) {
        throw new NotFoundError("Participant not found on this Secret Santa List");
      }
    },
  };
}
