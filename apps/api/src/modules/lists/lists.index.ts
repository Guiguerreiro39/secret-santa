import type { ListsModuleDeps } from "./lists.handlers";
import { $ } from "@hono/zod-openapi";

import { requireListAccess } from "@/core/auth";
import { createRouter } from "@/core/http";
import { createUnlockRateLimiter } from "@/core/rate-limit";
import { createListsHandlers } from "./lists.handlers";
import {
  createListRoute,
  deleteListRoute,
  getListRoute,
  lockListRoute,
  unlockListRoute,
  updateListRoute,
} from "./lists.routes";

export function createListsModule(deps: ListsModuleDeps) {
  const handlers = createListsHandlers(deps);
  const unlockRateLimiter = createUnlockRateLimiter(deps);
  const listAccess = requireListAccess(deps);

  const router = $(
    createRouter()
      .use("/:id/unlock", unlockRateLimiter)
      .use("/:id", listAccess),
  );

  return $(
    router
      .openapi(createListRoute, handlers.createList)
      .openapi(unlockListRoute, handlers.unlockList)
      .openapi(lockListRoute, handlers.lockList)
      .openapi(getListRoute, handlers.getList)
      .openapi(updateListRoute, handlers.updateList)
      .openapi(deleteListRoute, handlers.deleteList),
  );
}
