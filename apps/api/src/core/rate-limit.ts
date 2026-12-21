import type { Context, MiddlewareHandler } from "hono";

import type { RateLimiterMiddlewareOptions, RateLimiterPort } from "@/core/ports/rate-limit";
import type { AppBindings, PlatformDeps } from "@/core/types";
import { getConnInfo } from "@hono/node-server/conninfo";

export const RATE_LIMIT_WINDOW_MS = 60_000;
export const UNLOCK_RATE_LIMIT = 10;
export const REVEAL_RATE_LIMIT = 20;
export const GENERAL_API_RATE_LIMIT = 100;

export const RATE_LIMIT_EXEMPT_PATHS = new Set([
  "/health",
  "/ready",
  "/metrics",
  "/doc",
  "/reference",
]);

export function normalizeRateLimitPath(path: string): string {
  if (path.length > 1 && path.endsWith("/")) {
    return path.slice(0, -1);
  }
  return path;
}

export function isExemptRateLimitPath(path: string): boolean {
  return RATE_LIMIT_EXEMPT_PATHS.has(normalizeRateLimitPath(path));
}

function readSocketIp(c: Context): string | undefined {
  try {
    return getConnInfo(c).remote.address;
  }
  catch {
    return undefined;
  }
}

export function resolveClientIp(c: Context, trustProxy: boolean): string {
  if (trustProxy) {
    const forwardedFor = c.req.header("x-forwarded-for");
    if (forwardedFor) {
      const clientIp = forwardedFor
        .split(",")
        .map(part => part.trim())
        .find(Boolean);
      if (clientIp) {
        return clientIp;
      }
    }

    const realIp = c.req.header("x-real-ip")?.trim();
    if (realIp) {
      return realIp;
    }
  }

  return readSocketIp(c) ?? "unknown";
}

export function rateLimitByIp(trustProxy: boolean): (c: Context<AppBindings>) => string {
  return c => `ip:${resolveClientIp(c, trustProxy)}`;
}

export interface CreateRateLimiterDeps {
  rateLimiter: RateLimiterPort;
  env: Pick<PlatformDeps["env"], "RATE_LIMIT_ENABLED">;
}

export function createRateLimiter(
  deps: CreateRateLimiterDeps,
  options: RateLimiterMiddlewareOptions,
): MiddlewareHandler<AppBindings> {
  return deps.rateLimiter.middleware({
    ...options,
    skip: async (c) => {
      if (!deps.env.RATE_LIMIT_ENABLED || isExemptRateLimitPath(c.req.path)) {
        return true;
      }
      if (options.skip) {
        return options.skip(c);
      }
      return false;
    },
  });
}

export function createApiRateLimiter(
  deps: Pick<PlatformDeps, "rateLimiter" | "env">,
  options?: { skip?: (c: Context<AppBindings>) => boolean | Promise<boolean> },
): MiddlewareHandler<AppBindings> {
  return createRateLimiter(deps, {
    tier: "api",
    limit: GENERAL_API_RATE_LIMIT,
    windowMs: RATE_LIMIT_WINDOW_MS,
    keyGenerator: rateLimitByIp(deps.env.TRUST_PROXY),
    skip: options?.skip,
  });
}

export interface CreateClientIpRateLimiterDeps {
  rateLimiter: RateLimiterPort;
  env: Pick<PlatformDeps["env"], "RATE_LIMIT_ENABLED" | "TRUST_PROXY">;
}

export function createUnlockRateLimiter(
  deps: CreateClientIpRateLimiterDeps,
): MiddlewareHandler<AppBindings> {
  return createRateLimiter(deps, {
    tier: "unlock",
    limit: UNLOCK_RATE_LIMIT,
    windowMs: RATE_LIMIT_WINDOW_MS,
    keyGenerator: c => `unlock:${resolveClientIp(c, deps.env.TRUST_PROXY)}:${c.req.param("id") ?? "unknown"}`,
  });
}

export function createRevealRateLimiter(
  deps: CreateClientIpRateLimiterDeps,
): MiddlewareHandler<AppBindings> {
  return createRateLimiter(deps, {
    tier: "reveal",
    limit: REVEAL_RATE_LIMIT,
    windowMs: RATE_LIMIT_WINDOW_MS,
    keyGenerator: c => `reveal:${resolveClientIp(c, deps.env.TRUST_PROXY)}`,
  });
}
