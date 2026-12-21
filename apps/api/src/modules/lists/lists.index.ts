import type { ListsModuleDeps } from "./lists.handlers";
import { $ } from "@hono/zod-openapi";

import { requireListAccess } from "@/core/auth";
import { createRouter } from "@/core/http";
import { createUnlockRateLimiter } from "@/core/rate-limit";
import { createListsHandlers } from "./lists.handlers";
import {
  createListRoute,
  createParticipantRoute,
  deleteListRoute,
  deleteParticipantRoute,
  drawListRoute,
  getListRoute,
  getParticipantRevealLinkRoute,
  liveListRoute,
  lockListRoute,
  redrawListRoute,
  resendListEmailsRoute,
  resendParticipantEmailRoute,
  resetListRoute,
  unlockListRoute,
  updateListRoute,
  updateParticipantRoute,
} from "./lists.routes";

export function createListsModule(deps: ListsModuleDeps) {
  const handlers = createListsHandlers(deps);
  const unlockRateLimiter = createUnlockRateLimiter(deps);
  const listAccess = requireListAccess(deps);

  const router = $(
    createRouter()
      .use("/:id/unlock", unlockRateLimiter)
      .use("/:id", listAccess)
      .use("/:id/draw", listAccess)
      .use("/:id/redraw", listAccess)
      .use("/:id/reset", listAccess)
      .use("/:id/resend", listAccess)
      .use("/:id/live", listAccess)
      .use("/:id/participants", listAccess)
      .use("/:id/participants/*", listAccess),
  );

  return $(
    router
      .openapi(createListRoute, handlers.createList)
      .openapi(unlockListRoute, handlers.unlockList)
      .openapi(lockListRoute, handlers.lockList)
      .openapi(getListRoute, handlers.getList)
      .openapi(updateListRoute, handlers.updateList)
      .openapi(deleteListRoute, handlers.deleteList)
      .openapi(drawListRoute, handlers.drawList)
      .openapi(redrawListRoute, handlers.redrawList)
      .openapi(resetListRoute, handlers.resetList)
      .openapi(resendListEmailsRoute, handlers.resendListEmails)
      .openapi(liveListRoute, handlers.liveList)
      .openapi(createParticipantRoute, handlers.createParticipant)
      .openapi(updateParticipantRoute, handlers.updateParticipant)
      .openapi(deleteParticipantRoute, handlers.deleteParticipant)
      .openapi(resendParticipantEmailRoute, handlers.resendParticipantEmail)
      .openapi(getParticipantRevealLinkRoute, handlers.getParticipantRevealLink),
  );
}
