import { createRoute } from "@hono/zod-openapi";

import { createErrorResponses } from "@/core/errors";
import { AUTH_SECURITY } from "@/core/openapi";
import {
  CreateListBodySchema,
  CreateParticipantBodySchema,
  ListIdParamSchema,
  LockListResponseSchema,
  ParticipantIdParamSchema,
  ParticipantResponseSchema,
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
      description: "Participant added to the Secret Santa List",
      content: {
        "application/json": {
          schema: ParticipantResponseSchema,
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
    204: {
      description: "Participant removed from the Secret Santa List",
    },
    ...createErrorResponses(401, 404, 409, 422, 429),
  },
});
