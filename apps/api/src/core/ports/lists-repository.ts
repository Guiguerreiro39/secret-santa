export type SecretSantaListStatus = "draft" | "drawn";

export interface SecretSantaListRecord {
  id: string;
  name: string;
  exchangeDate: string | null;
  budget: string | null;
  description: string | null;
  passphraseHash: string;
  passphraseSalt: string;
  status: SecretSantaListStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateSecretSantaListInput {
  name: string;
  exchangeDate?: string | null;
  budget?: string | null;
  description?: string | null;
  passphraseHash: string;
  passphraseSalt: string;
}

export interface UpdateSecretSantaListInput {
  name?: string;
  exchangeDate?: string | null;
  budget?: string | null;
  description?: string | null;
}

export interface ListsRepositoryPort {
  create: (input: CreateSecretSantaListInput) => Promise<SecretSantaListRecord>;
  findById: (id: string) => Promise<SecretSantaListRecord | null>;
  update: (id: string, patch: UpdateSecretSantaListInput) => Promise<SecretSantaListRecord | null>;
  delete: (id: string) => Promise<boolean>;
}
