import { createRoute } from "@hono/zod-openapi";

import { createErrorResponses } from "@/core/errors";
import {
  RevealResponseSchema,
  RevealTokenParamSchema,
  UnwrapRevealResponseSchema,
} from "./reveal.schema";

export const getRevealRoute = createRoute({
  operationId: "getReveal",
  method: "get",
  path: "/{token}",
  tags: ["Reveal"],
  summary: "Fetch non-spoiler Reveal Link metadata (never mutates revealed state)",
  request: {
    params: RevealTokenParamSchema,
  },
  responses: {
    200: {
      description: "Reveal Link metadata (omits recipient details until unwrapped)",
      content: {
        "application/json": {
          schema: RevealResponseSchema,
        },
      },
    },
    ...createErrorResponses(404, 422, 429),
  },
});

export const unwrapRevealRoute = createRoute({
  operationId: "unwrapReveal",
  method: "post",
  path: "/{token}/unwrap",
  tags: ["Reveal"],
  summary: "Explicitly unwrap a Reveal Link and reveal the assigned recipient",
  request: {
    params: RevealTokenParamSchema,
  },
  responses: {
    200: {
      description: "Unwrapped Secret Santa assignment details",
      content: {
        "application/json": {
          schema: UnwrapRevealResponseSchema,
        },
      },
    },
    ...createErrorResponses(404, 422, 429),
  },
});
