import type { SecretSantaListRecord } from "@/core/ports/lists-repository";
import type {
  ParticipantRecord,
  ParticipantsRepositoryPort,
} from "@/core/ports/participants-repository";

import { NotFoundError } from "@/core/errors";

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

export function normalizeOptionalParticipantHint(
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

/**
 * Domain service seam for participant mutations on a Secret Santa List.
 * Draft CRUD lives here today; T6 (Cycle Splice, Cycle Collapse, drawn email edit)
 * branches cleanly on `list.status === "drawn"` without changing route/handler contracts.
 */
export function createParticipantsService(participantsRepo: ParticipantsRepositoryPort) {
  return {
    listForList: (listId: string): Promise<ParticipantRecord[]> =>
      participantsRepo.listByListId(listId),

    addParticipant: async (
      list: SecretSantaListRecord,
      input: AddParticipantDraftInput,
    ): Promise<ParticipantRecord> => {
      return participantsRepo.create({
        listId: list.id,
        name: input.name.trim(),
        email: normalizeParticipantEmail(input.email),
        giftHint: normalizeOptionalParticipantHint(input.giftHint) ?? null,
      });
    },

    updateParticipant: async (
      list: SecretSantaListRecord,
      participantId: string,
      input: UpdateParticipantDraftInput,
    ): Promise<ParticipantRecord> => {
      const updated = await participantsRepo.update(list.id, participantId, {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.email !== undefined ? { email: normalizeParticipantEmail(input.email) } : {}),
        ...(input.giftHint !== undefined
          ? { giftHint: normalizeOptionalParticipantHint(input.giftHint) ?? null }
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
      const deleted = await participantsRepo.delete(list.id, participantId);
      if (!deleted) {
        throw new NotFoundError("Participant not found on this Secret Santa List");
      }
    },
  };
}
