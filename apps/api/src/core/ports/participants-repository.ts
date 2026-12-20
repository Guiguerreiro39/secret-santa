export interface ParticipantRecord {
  id: string;
  listId: string;
  name: string;
  email: string;
  giftHint: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateParticipantInput {
  listId: string;
  name: string;
  email: string;
  giftHint?: string | null;
}

export interface UpdateParticipantInput {
  name?: string;
  email?: string;
  giftHint?: string | null;
}

export interface ParticipantsRepositoryPort {
  listByListId: (listId: string) => Promise<ParticipantRecord[]>;
  findByIdInList: (listId: string, participantId: string) => Promise<ParticipantRecord | null>;
  create: (input: CreateParticipantInput) => Promise<ParticipantRecord>;
  update: (
    listId: string,
    participantId: string,
    patch: UpdateParticipantInput,
  ) => Promise<ParticipantRecord | null>;
  delete: (listId: string, participantId: string) => Promise<boolean>;
}
