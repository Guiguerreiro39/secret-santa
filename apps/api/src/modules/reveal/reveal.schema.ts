import { z } from "@hono/zod-openapi";

export const RevealTokenParamSchema = z.object({
  token: z.string().trim().min(1).max(256).openapi({
    param: {
      name: "token",
      in: "path",
    },
    example: "w8x3-9vL2pQ7rN5mK1jH4gF6dS0aZ8cX3bV2nM4kP7q",
  }),
});

export const RevealResponseSchema = z.object({
  listName: z.string(),
  exchangeDate: z.string().nullable(),
  budget: z.string().nullable(),
  description: z.string().nullable(),
  giverName: z.string(),
  revealed: z.boolean(),
  revealedAt: z.iso.datetime().nullable(),
  recipientName: z.string().nullable(),
  recipientGiftHint: z.string().nullable(),
});

export const UnwrapRevealResponseSchema = z.object({
  listName: z.string(),
  exchangeDate: z.string().nullable(),
  budget: z.string().nullable(),
  description: z.string().nullable(),
  giverName: z.string(),
  revealed: z.literal(true),
  revealedAt: z.iso.datetime(),
  recipientName: z.string(),
  recipientGiftHint: z.string().nullable(),
});

export type RevealResponse = z.infer<typeof RevealResponseSchema>;
export type UnwrapRevealResponse = z.infer<typeof UnwrapRevealResponseSchema>;
