import { createRoute, z } from "@hono/zod-openapi";

import { createErrorResponses } from "@/core/errors";
import { AUTH_SECURITY } from "@/core/openapi";
import {
  CreateListBodySchema,
  CreateParticipantBodySchema,
  CreateParticipantResponseSchema,
  DeleteParticipantResponseSchema,
  ListIdParamSchema,
  LockListResponseSchema,
  ParticipantIdParamSchema,
  ParticipantResponseSchema,
  ResendListBodySchema,
  ResendListResponseSchema,
  RevealLinkResponseSchema,
  SecretSantaListResponseSchema,
  UnlockListBodySchema,
  UpdateListBodySchema,
  UpdateParticipantBodySchema,
} from "./lists.schema";

export const createListRoute = createRoute({
  operationId: "createList",
  method: "post",
  path: "/",
  tags: ["Lists"],
  summary: "Create a new Secret Santa List",
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: CreateListBodySchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Secret Santa List created and unlocked for the caller",
      content: {
        "application/json": {
          schema: SecretSantaListResponseSchema,
        },
      },
    },
    ...createErrorResponses(400, 422, 429),
  },
});

export const unlockListRoute = createRoute({
  operationId: "unlockList",
  method: "post",
  path: "/{id}/unlock",
  tags: ["Lists"],
  summary: "Unlock a Secret Santa List with its List Passphrase",
  request: {
    params: ListIdParamSchema,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: UnlockListBodySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Secret Santa List unlocked and session cookie issued",
      content: {
        "application/json": {
          schema: SecretSantaListResponseSchema,
        },
      },
    },
    ...createErrorResponses(401, 404, 422, 429),
  },
});

export const lockListRoute = createRoute({
  operationId: "lockList",
  method: "post",
  path: "/{id}/lock",
  tags: ["Lists"],
  summary: "Lock a Secret Santa List on this browser session",
  request: {
    params: ListIdParamSchema,
  },
  responses: {
    200: {
      description: "Secret Santa List locked for the current session",
      content: {
        "application/json": {
          schema: LockListResponseSchema,
        },
      },
    },
    ...createErrorResponses(422, 429),
  },
});

export const getListRoute = createRoute({
  operationId: "getList",
  method: "get",
  path: "/{id}",
  tags: ["Lists"],
  summary: "Get an unlocked Secret Santa List",
  security: AUTH_SECURITY,
  request: {
    params: ListIdParamSchema,
  },
  responses: {
    200: {
      description: "Unlocked Secret Santa List details and Participant roster",
      content: {
        "application/json": {
          schema: SecretSantaListResponseSchema,
        },
      },
    },
    ...createErrorResponses(401, 404, 422, 429),
  },
});

export const updateListRoute = createRoute({
  operationId: "updateList",
  method: "patch",
  path: "/{id}",
  tags: ["Lists"],
  summary: "Update Secret Santa List details",
  security: AUTH_SECURITY,
  request: {
    params: ListIdParamSchema,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: UpdateListBodySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Updated Secret Santa List details",
      content: {
        "application/json": {
          schema: SecretSantaListResponseSchema,
        },
      },
    },
    ...createErrorResponses(400, 401, 404, 422, 429),
  },
});

export const deleteListRoute = createRoute({
  operationId: "deleteList",
  method: "delete",
  path: "/{id}",
  tags: ["Lists"],
  summary: "Permanently delete a Secret Santa List",
  security: AUTH_SECURITY,
  request: {
    params: ListIdParamSchema,
  },
  responses: {
    204: {
      description: "Secret Santa List permanently deleted",
    },
    ...createErrorResponses(401, 404, 422, 429),
  },
});

export const drawListRoute = createRoute({
  operationId: "drawList",
  method: "post",
  path: "/{id}/draw",
  tags: ["Lists"],
  summary: "Run the Secret Santa draw and enqueue initial invite emails",
  security: AUTH_SECURITY,
  request: {
    params: ListIdParamSchema,
  },
  responses: {
    200: {
      description: "Secret Santa draw completed and invite emails enqueued",
      content: {
        "application/json": {
          schema: SecretSantaListResponseSchema,
        },
      },
    },
    ...createErrorResponses(401, 404, 409, 422, 429),
  },
});

export const redrawListRoute = createRoute({
  operationId: "redrawList",
  method: "post",
  path: "/{id}/redraw",
  tags: ["Lists"],
  summary: "Redraw all Secret Santa Assignments with a fresh cycle and updated emails",
  security: AUTH_SECURITY,
  request: {
    params: ListIdParamSchema,
  },
  responses: {
    200: {
      description: "Secret Santa List redrawn and updated invite emails enqueued",
      content: {
        "application/json": {
          schema: SecretSantaListResponseSchema,
        },
      },
    },
    ...createErrorResponses(401, 404, 409, 422, 429),
  },
});

export const resetListRoute = createRoute({
  operationId: "resetList",
  method: "post",
  path: "/{id}/reset",
  tags: ["Lists"],
  summary: "Reset a Drawn Secret Santa List back to Draft and revoke all Reveal Links",
  security: AUTH_SECURITY,
  request: {
    params: ListIdParamSchema,
  },
  responses: {
    200: {
      description: "Secret Santa List reset to Draft with all Assignments cleared",
      content: {
        "application/json": {
          schema: SecretSantaListResponseSchema,
        },
      },
    },
    ...createErrorResponses(401, 404, 409, 422, 429),
  },
});

export const resendListEmailsRoute = createRoute({
  operationId: "resendListEmails",
  method: "post",
  path: "/{id}/resend",
  tags: ["Lists"],
  summary: "Resend reveal invite emails to all or unopened Participants",
  security: AUTH_SECURITY,
  request: {
    params: ListIdParamSchema,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: ResendListBodySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Eligible invite emails queued for redelivery",
      content: {
        "application/json": {
          schema: ResendListResponseSchema,
        },
      },
    },
    ...createErrorResponses(400, 401, 404, 409, 422, 429),
  },
});

export const createParticipantRoute = createRoute({
  operationId: "createParticipant",
  method: "post",
  path: "/{id}/participants",
  tags: ["Participants"],
  summary: "Add a Participant to a Secret Santa List",
  security: AUTH_SECURITY,
  request: {
    params: ListIdParamSchema,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: CreateParticipantBodySchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Participant added to the Secret Santa List (Cycle Splice when Drawn)",
      content: {
        "application/json": {
          schema: CreateParticipantResponseSchema,
        },
      },
    },
    ...createErrorResponses(400, 401, 404, 409, 422, 429),
  },
});

export const updateParticipantRoute = createRoute({
  operationId: "updateParticipant",
  method: "patch",
  path: "/{id}/participants/{participantId}",
  tags: ["Participants"],
  summary: "Update a Participant on a Secret Santa List",
  security: AUTH_SECURITY,
  request: {
    params: ParticipantIdParamSchema,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: UpdateParticipantBodySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Updated Participant details",
      content: {
        "application/json": {
          schema: ParticipantResponseSchema,
        },
      },
    },
    ...createErrorResponses(400, 401, 404, 409, 422, 429),
  },
});

export const deleteParticipantRoute = createRoute({
  operationId: "deleteParticipant",
  method: "delete",
  path: "/{id}/participants/{participantId}",
  tags: ["Participants"],
  summary: "Remove a Participant from a Secret Santa List",
  security: AUTH_SECURITY,
  request: {
    params: ParticipantIdParamSchema,
  },
  responses: {
    200: {
      description: "Participant removed from the Secret Santa List (Cycle Collapse when Drawn)",
      content: {
        "application/json": {
          schema: DeleteParticipantResponseSchema,
        },
      },
    },
    ...createErrorResponses(401, 404, 409, 422, 429),
  },
});

export const resendParticipantEmailRoute = createRoute({
  operationId: "resendParticipantEmail",
  method: "post",
  path: "/{id}/participants/{participantId}/resend",
  tags: ["Participants"],
  summary: "Resend a Participant's current Reveal Link email",
  security: AUTH_SECURITY,
  request: {
    params: ParticipantIdParamSchema,
  },
  responses: {
    200: {
      description: "Participant reveal invite email queued for redelivery",
      content: {
        "application/json": {
          schema: ParticipantResponseSchema,
        },
      },
    },
    ...createErrorResponses(401, 404, 409, 422, 429),
  },
});

export const liveListRoute = createRoute({
  operationId: "liveList",
  method: "get",
  path: "/{id}/live",
  tags: ["Lists"],
  summary: "Subscribe to live Secret Santa List status updates via SSE",
  security: AUTH_SECURITY,
  request: {
    params: ListIdParamSchema,
  },
  responses: {
    200: {
      description: "Server-Sent Events stream for list delivery, reveal, and mutation updates",
      content: {
        "text/event-stream": {
          schema: z.string(),
        },
      },
    },
    ...createErrorResponses(401, 404, 422, 429, 503),
  },
});

export const getParticipantRevealLinkRoute = createRoute({
  operationId: "getParticipantRevealLink",
  method: "get",
  path: "/{id}/participants/{participantId}/reveal-link",
  tags: ["Participants"],
  summary: "Get a Participant's private Reveal Link URL (Organizer only)",
  security: AUTH_SECURITY,
  request: {
    params: ParticipantIdParamSchema,
  },
  responses: {
    200: {
      description: "Current Reveal Link URL for the Participant",
      content: {
        "application/json": {
          schema: RevealLinkResponseSchema,
        },
      },
    },
    ...createErrorResponses(401, 404, 409, 422, 429),
  },
});
