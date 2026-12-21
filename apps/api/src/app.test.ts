import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Writable } from "node:stream";
import { createRoute, z } from "@hono/zod-openapi";
import { hc } from "hono/client";
import { requestId } from "hono/request-id";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createApp } from "@/app";
import { createErrorHandler } from "@/core/errors";
import { createRouter } from "@/core/http";
import { createLogger } from "@/core/logger";
import { AUTH_SECURITY } from "@/core/openapi";
import { createApiRateLimiter } from "@/core/rate-limit";
import { parseEnv } from "@/env";
import { CryptoOrganizerAuthAdapter } from "@/infra/auth/organizer-auth";
import { CryptoRevealTokenAdapter } from "@/infra/auth/reveal-token-crypto";
import { MemoryEmailAdapter } from "@/infra/email";
import { NoopMetricsAdapter, PromMetricsAdapter } from "@/infra/observability";
import { BullMQQueueAdapter, MemoryQueueAdapter } from "@/infra/queue";
import {
  MemoryPubSubAdapter,
  RedisPubSubAdapter,
} from "@/infra/realtime";
import {
  MemoryCacheAdapter,
  MemoryRateLimiterAdapter,
  RedisCacheAdapter,
  RedisRateLimiterAdapter,
} from "@/infra/redis";
import { createTestApp } from "../tests/helpers/test-app";

function collectTsFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTsFiles(fullPath));
    }
    else if (entry.isFile() && entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
      files.push(fullPath);
    }
  }
  return files;
}

describe("createApp global middleware stack", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    vi.useRealTimers();
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  it("propagates valid X-Request-Id, replaces invalid ones, and enforces secureHeaders + CORS", async () => {
    const ctx = await createTestApp({
      CORS_ORIGINS: "http://localhost:3000,https://allowed.example.com",
    });
    cleanups.push(ctx.cleanup);

    const validRes = await ctx.app.request("/health", {
      headers: {
        "X-Request-Id": "valid-req_123",
        "Origin": "https://allowed.example.com",
      },
    });
    expect(validRes.status).toBe(200);
    expect(validRes.headers.get("X-Request-Id")).toBe("valid-req_123");
    expect(validRes.headers.get("Access-Control-Allow-Origin")).toBe("https://allowed.example.com");
    expect(validRes.headers.get("Access-Control-Allow-Credentials")).toBe("true");
    expect(validRes.headers.get("X-Content-Type-Options")).toBe("nosniff");

    const invalidIdRes = await ctx.app.request("/missing-route", {
      headers: {
        "X-Request-Id": "bad id with spaces!",
        "Origin": "https://evil.example.com",
      },
    });
    expect(invalidIdRes.status).toBe(404);
    const generatedId = invalidIdRes.headers.get("X-Request-Id");
    expect(generatedId).toBeTruthy();
    expect(generatedId).not.toBe("bad id with spaces!");
    expect(invalidIdRes.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(await invalidIdRes.json()).toEqual({
      error: {
        code: "NOT_FOUND",
        message: "Not found",
        requestId: generatedId,
      },
    });
  });

  it("rejects request bodies larger than 1 MB with 413 canonical error envelope", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const oversizedBody = "x".repeat(1024 * 1024 + 1);
    const res = await ctx.app.request("/not-found-post", {
      method: "POST",
      headers: {
        "Content-Type": "text/plain",
        "X-Request-Id": "req-too-large",
      },
      body: oversizedBody,
    });

    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request body exceeds 1 MB limit",
        requestId: "req-too-large",
      },
    });
  });

  it("times out slow requests at 30s with 408 canonical error envelope", async () => {
    vi.useFakeTimers();

    const env = parseEnv({ NODE_ENV: "test", READINESS_TIMEOUT_MS: 60_000 });
    const ac = new AbortController();
    const app = createApp({
      env,
      logger: createLogger(env),
      metrics: new NoopMetricsAdapter(),
      cache: new MemoryCacheAdapter(),
      rateLimiter: new MemoryRateLimiterAdapter(),
      queue: new MemoryQueueAdapter({ logger: createLogger(env) }),
      pubsub: new MemoryPubSubAdapter(),
      email: new MemoryEmailAdapter({ from: env.SMTP_FROM }),
      organizerAuth: new CryptoOrganizerAuthAdapter({ appSecret: env.APP_SECRET }),
      revealTokenCrypto: new CryptoRevealTokenAdapter({ appSecret: env.APP_SECRET }),
      listsRepo: {
        create: async () => { throw new Error("unused"); },
        findById: async () => null,
        update: async () => null,
        delete: async () => false,
      },
      participantsRepo: {
        listByListId: async () => [],
        findById: async () => null,
        create: async () => { throw new Error("unused"); },
        update: async () => null,
        delete: async () => false,
      },
      assignmentsRepo: {
        listByListId: async () => [],
        findByGiver: async () => null,
        findRevealContextByTokenHash: async () => null,
        markRevealedByTokenHash: async () => null,
        drawList: async () => { throw new Error("unused"); },
        spliceParticipant: async () => { throw new Error("unused"); },
        collapseParticipant: async () => { throw new Error("unused"); },
        updateParticipantInDrawnList: async () => { throw new Error("unused"); },
        redrawList: async () => { throw new Error("unused"); },
        resetListToDraft: async () => { throw new Error("unused"); },
        prepareParticipantResend: async () => { throw new Error("unused"); },
        prepareBulkResend: async () => { throw new Error("unused"); },
        completeDeliveryOptimistic: async () => false,
      },
      checkDb: () => new Promise(() => {}),
      isShuttingDown: () => false,
      shutdownSignal: ac.signal,
    });
    cleanups.push(async () => {
      ac.abort();
    });

    const responsePromise = app.request("/ready", {
      headers: { "X-Request-Id": "req-timeout" },
    });

    await vi.advanceTimersByTimeAsync(30_000);
    const res = await responsePromise;

    expect(res.status).toBe(408);
    expect(await res.json()).toEqual({
      error: {
        code: "REQUEST_TIMEOUT",
        message: "Request timeout",
        requestId: "req-timeout",
      },
    });
  });

  it("preserves AppType inference for hc<AppType> and exports typed AUTH_SECURITY", async () => {
    expect(AUTH_SECURITY).toEqual([
      { bearerAuth: [] },
      { cookieAuth: [] },
    ]);

    const protectedRoute = createRoute({
      method: "get",
      path: "/protected",
      security: AUTH_SECURITY,
      responses: {
        200: {
          description: "OK",
          content: { "application/json": { schema: z.object({ ok: z.boolean() }) } },
        },
      },
    });
    expect(protectedRoute.security).toEqual(AUTH_SECURITY);

    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const client = hc<typeof ctx.app>("http://localhost", {
      fetch: (input: RequestInfo | URL, init?: RequestInit) => ctx.app.request(input, init),
    });

    const res = await client.health.$get();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
  });

  it("correlates requestId and traceparent into HTTP logs and records metrics", async () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk, _encoding, callback) {
        lines.push(chunk.toString("utf8"));
        callback();
      },
    });
    const env = parseEnv({ NODE_ENV: "test", LOG_LEVEL: "info" });
    const logger = createLogger(env, sink);
    const metrics = new PromMetricsAdapter({ collectDefaultMetrics: false });
    const ac = new AbortController();
    cleanups.push(async () => {
      ac.abort();
    });

    const app = createApp({
      env,
      logger,
      metrics,
      cache: new MemoryCacheAdapter(),
      rateLimiter: new MemoryRateLimiterAdapter(),
      queue: new MemoryQueueAdapter({ logger: createLogger(env) }),
      pubsub: new MemoryPubSubAdapter(),
      email: new MemoryEmailAdapter({ from: env.SMTP_FROM }),
      organizerAuth: new CryptoOrganizerAuthAdapter({ appSecret: env.APP_SECRET }),
      revealTokenCrypto: new CryptoRevealTokenAdapter({ appSecret: env.APP_SECRET }),
      listsRepo: {
        create: async () => { throw new Error("unused"); },
        findById: async () => null,
        update: async () => null,
        delete: async () => false,
      },
      participantsRepo: {
        listByListId: async () => [],
        findById: async () => null,
        create: async () => { throw new Error("unused"); },
        update: async () => null,
        delete: async () => false,
      },
      assignmentsRepo: {
        listByListId: async () => [],
        findByGiver: async () => null,
        findRevealContextByTokenHash: async () => null,
        markRevealedByTokenHash: async () => null,
        drawList: async () => { throw new Error("unused"); },
        spliceParticipant: async () => { throw new Error("unused"); },
        collapseParticipant: async () => { throw new Error("unused"); },
        updateParticipantInDrawnList: async () => { throw new Error("unused"); },
        redrawList: async () => { throw new Error("unused"); },
        resetListToDraft: async () => { throw new Error("unused"); },
        prepareParticipantResend: async () => { throw new Error("unused"); },
        prepareBulkResend: async () => { throw new Error("unused"); },
        completeDeliveryOptimistic: async () => false,
      },
      checkDb: async () => {},
      isShuttingDown: () => false,
      shutdownSignal: ac.signal,
    });

    const traceId = "4bf92f3577b34da6a3ce929d0e0e4736";
    const rootRes = await app.request("/", {
      headers: {
        "X-Request-Id": "req-app-trace",
        "traceparent": `00-${traceId}-00f067aa0ba902b7-01`,
      },
    });

    expect(rootRes.status).toBe(200);
    expect(rootRes.headers.get("X-Request-Id")).toBe("req-app-trace");
    expect(rootRes.headers.get("traceparent")).toBeNull();

    const badTraceRes = await app.request("/missing", {
      headers: {
        traceparent: "bad-header",
      },
    });
    expect(badTraceRes.status).toBe(404);

    const entries = lines
      .join("")
      .trim()
      .split("\n")
      .filter(Boolean)
      .map(line => JSON.parse(line) as Record<string, unknown>);

    expect(entries).toHaveLength(2);
    expect(entries[0].reqId).toBe("req-app-trace");
    expect(entries[0].trace_id).toBe(traceId);
    expect(entries[0].span_id).toMatch(/^[0-9a-f]{16}$/);

    expect(entries[1].trace_id).toMatch(/^[0-9a-f]{32}$/);
    expect(entries[1].span_id).toMatch(/^[0-9a-f]{16}$/);

    const metricsRes = await app.request("/metrics");
    const metricsBody = await metricsRes.text();
    expect(metricsBody).toContain("http_requests_total{method=\"GET\",route=\"/\",status=\"200\"} 1");
    expect(metricsBody).toContain("http_requests_total{method=\"GET\",route=\"__unmatched__\",status=\"404\"} 1");
  });

  it("keeps src/core and src/modules free of concrete infra imports", () => {
    const rootDir = process.cwd();
    const checkedFiles = [
      ...collectTsFiles(path.join(rootDir, "src/core")),
      ...collectTsFiles(path.join(rootDir, "src/modules")),
    ];

    expect(checkedFiles.length).toBeGreaterThan(0);
    for (const filePath of checkedFiles) {
      const source = readFileSync(filePath, "utf8");
      expect(source).not.toMatch(/\bfrom\s+["'](?:@\/infra|ioredis|bullmq|hono-rate-limiter|pg|drizzle-orm)/);
      expect(source).not.toMatch(/\bimport\s*\(\s*["'](?:@\/infra|ioredis|bullmq|hono-rate-limiter|pg|drizzle-orm)/);
    }
  });

  it("wires Memory adapters when REDIS_URL is unset and Redis/BullMQ adapters when REDIS_URL is set", async () => {
    const memCtx = await createTestApp();
    cleanups.push(memCtx.cleanup);
    expect(memCtx.container.cache).toBeInstanceOf(MemoryCacheAdapter);
    expect(memCtx.container.rateLimiter).toBeInstanceOf(MemoryRateLimiterAdapter);
    expect(memCtx.container.queue).toBeInstanceOf(MemoryQueueAdapter);
    expect(memCtx.container.pubsub).toBeInstanceOf(MemoryPubSubAdapter);
    expect(memCtx.container.checkRedis).toBeUndefined();

    const redisCtx = await createTestApp({ REDIS_URL: "redis://127.0.0.1:6399" });
    cleanups.push(redisCtx.cleanup);
    expect(redisCtx.container.cache).toBeInstanceOf(RedisCacheAdapter);
    expect(redisCtx.container.rateLimiter).toBeInstanceOf(RedisRateLimiterAdapter);
    expect(redisCtx.container.queue).toBeInstanceOf(BullMQQueueAdapter);
    expect(redisCtx.container.pubsub).toBeInstanceOf(RedisPubSubAdapter);
    expect(typeof redisCtx.container.checkRedis).toBe("function");
  });

  it("enforces IP rate limits and exemptions when RATE_LIMIT_ENABLED=true", async () => {
    const ctx = await createTestApp({
      RATE_LIMIT_ENABLED: true,
      TRUST_PROXY: true,
    });
    cleanups.push(ctx.cleanup);

    const exemptPaths = ["/health", "/ready", "/metrics", "/doc", "/reference"];
    for (const exemptPath of exemptPaths) {
      const res = await ctx.app.request(exemptPath);
      expect(res.status).toBe(200);
      expect(res.headers.get("RateLimit")).toBeNull();
    }

    const probeRouter = createRouter()
      .use("*", requestId())
      .onError(createErrorHandler())
      .get("/api/v1/probe", createApiRateLimiter(ctx.container), c => c.json({ ok: true }, 200));

    for (let i = 0; i < 100; i++) {
      const res = await probeRouter.request("/api/v1/probe", {
        headers: { "x-forwarded-for": "198.51.100.10" },
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("RateLimit-Policy")).toBe("100;w=60");
    }

    const blocked = await probeRouter.request("/api/v1/probe", {
      headers: {
        "x-forwarded-for": "198.51.100.10",
        "X-Request-Id": "req-ip-429",
      },
    });
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({
      error: {
        code: "RATE_LIMIT_EXCEEDED",
        message: "Too many requests",
        requestId: "req-ip-429",
      },
    });

    const otherIp = await probeRouter.request("/api/v1/probe", {
      headers: { "x-forwarded-for": "198.51.100.20" },
    });
    expect(otherIp.status).toBe(200);
  });
});
