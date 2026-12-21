import type { RevealModuleDeps } from "./reveal.handlers";
import { $ } from "@hono/zod-openapi";

import { createRouter } from "@/core/http";
import { createRevealRateLimiter } from "@/core/rate-limit";
import { createRevealHandlers } from "./reveal.handlers";
import { getRevealRoute, unwrapRevealRoute } from "./reveal.routes";

export function createRevealModule(deps: RevealModuleDeps) {
  const handlers = createRevealHandlers(deps);
  const revealRateLimiter = createRevealRateLimiter(deps);

  const router = $(
    createRouter()
      .use("*", async (c, next) => {
        c.header("Cache-Control", "private, no-store");
        c.header("X-Robots-Tag", "noindex, nofollow");
        await next();
        c.res.headers.set("Cache-Control", "private, no-store");
        c.res.headers.set("X-Robots-Tag", "noindex, nofollow");
      })
      .use("/:token/unwrap", revealRateLimiter),
  );

  return $(
    router
      .openapi(getRevealRoute, handlers.getReveal)
      .openapi(unwrapRevealRoute, handlers.unwrapReveal),
  );
}
