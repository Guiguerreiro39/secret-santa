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

export const SecretSantaListStatusSchema = z.enum(["draft", "drawn"]);

export const SecretSantaListResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  exchangeDate: z.string().nullable(),
  budget: z.string().nullable(),
  description: z.string().nullable(),
  status: SecretSantaListStatusSchema,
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

export type SecretSantaListResponse = z.infer<typeof SecretSantaListResponseSchema>;
