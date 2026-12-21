import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { createTestApp } from "../../tests/helpers/test-app";
import { dumpOpenAPISpec } from "./openapi-dump";

const API_ROOT = path.resolve(__dirname, "../..");

const EXPECTED_ROUTE_METHODS: Record<string, string[]> = {
  "/": ["get"],
  "/health": ["get"],
  "/ready": ["get"],
  "/api/v1/lists": ["post"],
  "/api/v1/lists/{id}": ["get", "patch", "delete"],
  "/api/v1/lists/{id}/draw": ["post"],
  "/api/v1/lists/{id}/redraw": ["post"],
  "/api/v1/lists/{id}/reset": ["post"],
  "/api/v1/lists/{id}/resend": ["post"],
  "/api/v1/lists/{id}/live": ["get"],
  "/api/v1/lists/{id}/unlock": ["post"],
  "/api/v1/lists/{id}/lock": ["post"],
  "/api/v1/lists/{id}/participants": ["post"],
  "/api/v1/lists/{id}/participants/{participantId}": ["patch", "delete"],
  "/api/v1/lists/{id}/participants/{participantId}/resend": ["post"],
  "/api/v1/lists/{id}/participants/{participantId}/reveal-link": ["get"],
  "/api/v1/reveal/{token}": ["get"],
  "/api/v1/reveal/{token}/unwrap": ["post"],
};

describe("openapi Contract Dump", () => {
  it("dumps valid OpenAPI 3.1.0 JSON matching the real Composition Root without DB, Redis, or listening ports", async () => {
    const dumped = await dumpOpenAPISpec();

    expect(dumped.openapi).toBe("3.1.0");
    expect(dumped.info).toEqual({
      title: "Secret Santa API",
      version: "1.0.0",
    });
    expect(dumped.components?.securitySchemes).toEqual({
      bearerAuth: { type: "http", scheme: "bearer" },
      cookieAuth: { type: "apiKey", in: "cookie", name: "secret_santa_session" },
    });

    const paths = dumped.paths ?? {};
    expect(Object.keys(paths).sort()).toEqual(Object.keys(EXPECTED_ROUTE_METHODS).sort());
    for (const [routePath, methods] of Object.entries(EXPECTED_ROUTE_METHODS)) {
      const pathItem = paths[routePath] as Record<string, unknown> | undefined;
      expect(pathItem).toBeDefined();
      for (const method of methods) {
        expect(pathItem).toHaveProperty(method);
      }
    }
    expect(paths).not.toHaveProperty("/metrics");
    expect(paths).not.toHaveProperty("/api/v1/tasks");
    expect(paths).not.toHaveProperty("/api/v1/files");
    expect(paths).not.toHaveProperty("/api/v1/me");

    const ctx = await createTestApp();
    try {
      const liveRes = await ctx.app.request("/doc");
      expect(liveRes.status).toBe(200);
      const liveDoc = await liveRes.json();
      expect(dumped).toEqual(liveDoc);
    }
    finally {
      await ctx.cleanup();
    }
  });

  it("exposes package.json openapi:dump script that emits formatted OpenAPI 3.1.0 JSON on stdout even under hostile production env vars", () => {
    const pkg = JSON.parse(readFileSync(path.join(API_ROOT, "package.json"), "utf8")) as {
      scripts?: Record<string, string>;
    };
    expect(pkg.scripts?.["openapi:dump"]).toBe("tsx src/scripts/openapi-dump.ts");
    expect(existsSync(path.join(API_ROOT, "openapi.json"))).toBe(false);

    const tsxBin = path.join(API_ROOT, "node_modules/.bin/tsx");
    const result = spawnSync(tsxBin, ["src/scripts/openapi-dump.ts"], {
      cwd: API_ROOT,
      encoding: "utf8",
      env: {
        // eslint-disable-next-line node/no-process-env -- pass minimal PATH while overriding app env vars to hostile values
        PATH: process.env.PATH,
        NODE_ENV: "production",
        APP_NAME: "Ambient Override Must Not Leak",
        DATABASE_URL: "not-a-valid-url",
        REDIS_URL: "redis://127.0.0.1:1",
        APP_SECRET: "short",
      },
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout.endsWith("\n")).toBe(true);
    expect(result.stdout).toContain("\n  \"openapi\": \"3.1.0\",");

    const parsed = JSON.parse(result.stdout) as {
      openapi: string;
      info: { title: string; version: string };
      paths: Record<string, Record<string, unknown>>;
      components?: { securitySchemes?: Record<string, unknown> };
    };
    expect(parsed.openapi).toBe("3.1.0");
    expect(parsed.info.title).toBe("Secret Santa API");
    expect(parsed.components?.securitySchemes).toHaveProperty("cookieAuth");
    expect(parsed.components?.securitySchemes).toHaveProperty("bearerAuth");
    expect(Object.keys(parsed.paths).sort()).toEqual(Object.keys(EXPECTED_ROUTE_METHODS).sort());
    expect(result.stdout).toBe(`${JSON.stringify(parsed, null, 2)}\n`);
  });
});
