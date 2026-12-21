import type { SecretSantaListRecord } from "./lists-repository";
import type { ParticipantRecord } from "./participants-repository";

export type AssignmentEmailStatus = "pending" | "sent" | "failed";
export type ResendScope = "all" | "unopened";

export interface AssignmentRecord {
  id: string;
  listId: string;
  giverId: string;
  recipientId: string;
  revealTokenHash: string;
  revealTokenEncrypted: string;
  revealedAt: Date | null;
  deliveryVersion: number;
  emailStatus: AssignmentEmailStatus;
  lastEmailSentAt: Date | null;
  lastEmailError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewAssignmentData {
  giverId: string;
  recipientId: string;
  revealTokenHash: string;
  revealTokenEncrypted: string;
}

export interface DrawListInput {
  listId: string;
  buildAssignments: (participants: readonly ParticipantRecord[]) => NewAssignmentData[];
}

export interface DrawListResult {
  list: SecretSantaListRecord;
  participants: ParticipantRecord[];
  assignments: AssignmentRecord[];
}

export interface PrepareParticipantResendInput {
  listId: string;
  participantId: string;
  now: Date;
  cooldownMs: number;
}

export type PrepareParticipantResendResult
  = | {
    readonly status: "queued";
    readonly assignment: AssignmentRecord;
  }
  | {
    readonly status: "cooldown";
    readonly retryAfterSeconds: number;
  };

export interface PrepareBulkResendInput {
  listId: string;
  scope: ResendScope;
  now: Date;
  cooldownMs: number;
}

export interface PrepareBulkResendResult {
  readonly queued: AssignmentRecord[];
  readonly skippedCooldownCount: number;
}

export type CompleteDeliveryInput
  = | {
    readonly assignmentId?: string;
    readonly listId: string;
    readonly participantId: string;
    readonly deliveryVersion: number;
    readonly status: "sent";
    readonly sentAt: Date;
  }
  | {
    readonly assignmentId?: string;
    readonly listId: string;
    readonly participantId: string;
    readonly deliveryVersion: number;
    readonly status: "failed";
    readonly failedAt: Date;
    readonly error: string;
  };

export interface RevealContextRecord {
  readonly assignmentId: string;
  readonly listId: string;
  readonly listName: string;
  readonly exchangeDate: string | null;
  readonly budget: string | null;
  readonly description: string | null;
  readonly giverId: string;
  readonly giverName: string;
  readonly recipientId: string;
  readonly recipientName: string;
  readonly recipientGiftHint: string | null;
  readonly revealedAt: Date | null;
}

export interface MarkRevealedResult {
  readonly context: RevealContextRecord & { readonly revealedAt: Date };
  readonly justRevealed: boolean;
}

export interface GeneratedTokenPair {
  readonly tokenHash: string;
  readonly tokenEncrypted: string;
}

export interface AffectedGiverInfo {
  readonly id: string;
  readonly name: string;
  readonly wasRevealed: boolean;
}

export interface SpliceParticipantInput {
  readonly listId: string;
  readonly participant: {
    readonly name: string;
    readonly email: string;
    readonly giftHint: string | null;
  };
  readonly planSplice: (
    assignments: readonly AssignmentRecord[],
    newParticipantId: string,
  ) => {
    readonly affectedGiverId: string;
    readonly newParticipantRecipientId: string;
    readonly affectedGiverToken: GeneratedTokenPair;
    readonly newParticipantToken: GeneratedTokenPair;
  };
}

export interface SpliceParticipantResult {
  readonly participant: ParticipantRecord;
  readonly newAssignment: AssignmentRecord;
  readonly affectedGiverAssignment: AssignmentRecord;
  readonly affectedGiver: AffectedGiverInfo;
  readonly participants: ParticipantRecord[];
}

export interface CollapseParticipantInput {
  readonly listId: string;
  readonly participantId: string;
  readonly planCollapse: (
    assignments: readonly AssignmentRecord[],
    removedParticipantId: string,
  ) => {
    readonly affectedGiverId: string;
    readonly newRecipientId: string;
    readonly affectedGiverToken: GeneratedTokenPair;
  };
}

export interface CollapseParticipantResult {
  readonly deletedParticipantId: string;
  readonly affectedGiverAssignment: AssignmentRecord;
  readonly affectedGiver: AffectedGiverInfo;
}

export interface UpdateDrawnParticipantInput {
  readonly listId: string;
  readonly participantId: string;
  readonly patch: {
    readonly name?: string;
    readonly email?: string;
    readonly giftHint?: string | null;
  };
  readonly generateToken: () => GeneratedTokenPair;
}

export interface UpdateDrawnParticipantResult {
  readonly participant: ParticipantRecord;
  readonly assignment: AssignmentRecord | null;
  readonly emailRotated: boolean;
  readonly participants: ParticipantRecord[];
}

export interface RedrawListInput {
  readonly listId: string;
  readonly buildAssignments: (participants: readonly ParticipantRecord[]) => NewAssignmentData[];
}

export interface ResetListResult {
  readonly list: SecretSantaListRecord;
  readonly participants: ParticipantRecord[];
}

export interface AssignmentsRepositoryPort {
  listByListId: (listId: string) => Promise<AssignmentRecord[]>;
  findByGiver: (listId: string, participantId: string) => Promise<AssignmentRecord | null>;
  findRevealContextByTokenHash: (tokenHash: string) => Promise<RevealContextRecord | null>;
  markRevealedByTokenHash: (tokenHash: string, revealedAt: Date) => Promise<MarkRevealedResult | null>;
  drawList: (input: DrawListInput) => Promise<DrawListResult>;
  spliceParticipant: (input: SpliceParticipantInput) => Promise<SpliceParticipantResult>;
  collapseParticipant: (input: CollapseParticipantInput) => Promise<CollapseParticipantResult>;
  updateParticipantInDrawnList: (
    input: UpdateDrawnParticipantInput,
  ) => Promise<UpdateDrawnParticipantResult>;
  redrawList: (input: RedrawListInput) => Promise<DrawListResult>;
  resetListToDraft: (listId: string) => Promise<ResetListResult>;
  prepareParticipantResend: (
    input: PrepareParticipantResendInput,
  ) => Promise<PrepareParticipantResendResult>;
  prepareBulkResend: (input: PrepareBulkResendInput) => Promise<PrepareBulkResendResult>;
  completeDeliveryOptimistic: (input: CompleteDeliveryInput) => Promise<boolean>;
}
