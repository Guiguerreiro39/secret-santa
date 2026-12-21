import { z } from "@hono/zod-openapi";

export const ListIdParamSchema = z.object({
  id: z.string().trim().min(1).max(128).openapi({
    param: {
      name: "id",
      in: "path",
    },
    example: "550e8400-e29b-41d4-a716-446655440000",
  }),
});

export const ParticipantIdParamSchema = ListIdParamSchema.extend({
  participantId: z.string().trim().min(1).max(128).openapi({
    param: {
      name: "participantId",
      in: "path",
    },
    example: "550e8400-e29b-41d4-a716-446655440001",
  }),
});

export const SecretSantaListStatusSchema = z.enum(["draft", "drawn"]);
export const AssignmentEmailStatusSchema = z.enum(["pending", "sent", "failed"]);
export const ResendScopeSchema = z.enum(["all", "unopened"]);

export const ParticipantAssignmentSummarySchema = z.object({
  recipientId: z.string(),
  recipientName: z.string(),
  emailStatus: AssignmentEmailStatusSchema,
  lastEmailSentAt: z.iso.datetime().nullable(),
  lastEmailError: z.string().nullable(),
  revealedAt: z.iso.datetime().nullable(),
});

export const ParticipantResponseSchema = z.object({
  id: z.string(),
  listId: z.string(),
  name: z.string(),
  email: z.string(),
  giftHint: z.string().nullable(),
  assignment: ParticipantAssignmentSummarySchema.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const SecretSantaListResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  exchangeDate: z.string().nullable(),
  budget: z.string().nullable(),
  description: z.string().nullable(),
  status: SecretSantaListStatusSchema,
  participants: z.array(ParticipantResponseSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const CreateListBodySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "List name is required")
    .max(120, "List name must be 120 characters or fewer"),
  exchangeDate: z.string().trim().max(64).nullable().optional(),
  budget: z.string().trim().max(64).nullable().optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  passphrase: z
    .string()
    .min(6, "List Passphrase must be at least 6 characters")
    .max(128, "List Passphrase must be 128 characters or fewer"),
});

export const UpdateListBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "List name cannot be empty")
      .max(120, "List name must be 120 characters or fewer")
      .optional(),
    exchangeDate: z.string().trim().max(64).nullable().optional(),
    budget: z.string().trim().max(64).nullable().optional(),
    description: z.string().trim().max(1000).nullable().optional(),
  })
  .refine(
    data =>
      data.name !== undefined
      || data.exchangeDate !== undefined
      || data.budget !== undefined
      || data.description !== undefined,
    { message: "At least one field must be provided to update" },
  );

export const UnlockListBodySchema = z.object({
  passphrase: z
    .string()
    .min(1, "List Passphrase is required")
    .max(128),
});

export const LockListResponseSchema = z.object({
  locked: z.literal(true),
});

export const CreateParticipantBodySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Participant name is required")
    .max(120, "Participant name must be 120 characters or fewer"),
  email: z
    .string()
    .trim()
    .min(1, "Email address is required")
    .max(254, "Email address must be 254 characters or fewer")
    .email("Enter a valid email address"),
  giftHint: z
    .string()
    .trim()
    .max(500, "Gift hint must be 500 characters or fewer")
    .nullable()
    .optional(),
});

export const UpdateParticipantBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Participant name cannot be empty")
      .max(120, "Participant name must be 120 characters or fewer")
      .optional(),
    email: z
      .string()
      .trim()
      .min(1, "Email address cannot be empty")
      .max(254, "Email address must be 254 characters or fewer")
      .email("Enter a valid email address")
      .optional(),
    giftHint: z
      .string()
      .trim()
      .max(500, "Gift hint must be 500 characters or fewer")
      .nullable()
      .optional(),
  })
  .refine(
    data =>
      data.name !== undefined
      || data.email !== undefined
      || data.giftHint !== undefined,
    { message: "At least one field must be provided to update" },
  );

export const AffectedGiverSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  wasRevealed: z.boolean(),
});

export const CreateParticipantResponseSchema = ParticipantResponseSchema.extend({
  affectedGiver: AffectedGiverSummarySchema.nullable(),
});

export const DeleteParticipantResponseSchema = z.object({
  deletedParticipantId: z.string(),
  affectedGiver: AffectedGiverSummarySchema.nullable(),
});

export const ResendListBodySchema = z.object({
  scope: ResendScopeSchema,
});

export const ResendListResponseSchema = z.object({
  queuedCount: z.number().int().min(0),
  skippedCooldownCount: z.number().int().min(0),
});

export const RevealLinkResponseSchema = z.object({
  revealUrl: z.string().url(),
});

export type AffectedGiverSummary = z.infer<typeof AffectedGiverSummarySchema>;
export type CreateParticipantResponse = z.infer<typeof CreateParticipantResponseSchema>;
export type DeleteParticipantResponse = z.infer<typeof DeleteParticipantResponseSchema>;
export type ParticipantAssignmentSummary = z.infer<typeof ParticipantAssignmentSummarySchema>;
export type ParticipantResponse = z.infer<typeof ParticipantResponseSchema>;
export type SecretSantaListResponse = z.infer<typeof SecretSantaListResponseSchema>;
export type ResendListResponse = z.infer<typeof ResendListResponseSchema>;
export type RevealLinkResponse = z.infer<typeof RevealLinkResponseSchema>;
