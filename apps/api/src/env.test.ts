/* eslint-disable node/no-process-env */
import { readFileSync } from "node:fs";
import path from "node:path";
import { parse as parseDotenv } from "dotenv";
import { describe, expect, it } from "vitest";

import { createApp } from "@/app";
import { EnvSchema, EnvValidationError, loadEnv, parseEnv } from "@/env";
import { createContainer } from "@/infra/container";
import { migrateDatabase } from "@/infra/db/migrate";

describe("parseEnv", () => {
  it("applies safe test defaults without mutating process.env", () => {
    const beforeSnapshot = { ...process.env };

    const env = parseEnv({
      NODE_ENV: "test",
      DATABASE_URL: undefined,
      LOG_LEVEL: undefined,
      APP_NAME: undefined,
      APP_SECRET: undefined,
      APP_PUBLIC_URL: undefined,
      CORS_ORIGINS: undefined,
    });

    expect(env.NODE_ENV).toBe("test");
    expect(env.APP_NAME).toBe("Secret Santa API");
    expect(env.DATABASE_URL).toBe(":memory:");
    expect(env.LOG_LEVEL).toBe("silent");
    expect(env.PORT).toBe(9999);
    expect(env.APP_SECRET.length).toBeGreaterThanOrEqual(32);
    expect(env.APP_PUBLIC_URL).toBe("http://localhost:3000");
    expect(env.CORS_ORIGINS).toEqual(["http://localhost:3000"]);
    expect(env.READINESS_TIMEOUT_MS).toBe(2000);
    expect(env.METRICS_ENABLED).toBe(true);
    expect(env.METRICS_TOKEN).toBeUndefined();
    expect(env.WORKER_METRICS_PORT).toBeUndefined();
    expect(env.WORKER_EMBEDDED).toBe(false);
    expect(env.WORKER_CONCURRENCY).toBe(5);
    expect(env.WORKER_SHUTDOWN_TIMEOUT_MS).toBe(10_000);
    expect(env.REDIS_URL).toBeUndefined();
    expect(env.CACHE_PREFIX).toBe("secret-santa");
    expect(env.TRUST_PROXY).toBe(false);
    expect(env.RATE_LIMIT_ENABLED).toBe(false);
    expect(env.EMAIL_PROVIDER).toBe("memory");
    expect(env.SMTP_HOST).toBeUndefined();
    expect(env.SMTP_PORT).toBe(1025);
    expect(env.SMTP_SECURE).toBe(false);
    expect(env.SMTP_FROM).toBe("Secret Santa <santa@northpole.local>");
    expect(process.env).toEqual(beforeSnapshot);

    const defaultEnv = parseEnv();
    expect(defaultEnv.NODE_ENV).toBe("test");
    expect(defaultEnv.DATABASE_URL).toBe(":memory:");
    expect(defaultEnv.LOG_LEVEL).toBe("silent");
    expect(process.env).toEqual(beforeSnapshot);
  });

  it("parses and normalizes CORS_ORIGINS and rejects invalid origins", () => {
    const env = parseEnv({
      NODE_ENV: "development",
      CORS_ORIGINS: " http://localhost:3000/ , https://app.example.com:8443/path ",
    });

    expect(env.CORS_ORIGINS).toEqual([
      "http://localhost:3000",
      "https://app.example.com:8443",
    ]);
    expect(env.LOG_LEVEL).toBe("debug");
    expect(env.DATABASE_URL).toBe("postgresql://santa:santa@localhost:5432/secret_santa");

    expect(() => parseEnv({
      NODE_ENV: "test",
      CORS_ORIGINS: "not-a-valid-origin",
    })).toThrow(EnvValidationError);
  });

  it("validates PostgreSQL DATABASE_URL protocols, allows :memory:, and requires DATABASE_URL in production", () => {
    const validProd = {
      APP_SECRET: "a-very-long-and-secure-production-secret-32chars",
      APP_PUBLIC_URL: "https://santa.example.com",
      REDIS_URL: "redis://localhost:6379",
      SMTP_HOST: "smtp.example.com",
    };

    expect(() => parseEnv({
      NODE_ENV: "production",
      DATABASE_URL: undefined,
      ...validProd,
    })).toThrow(EnvValidationError);

    expect(() => parseEnv({
      NODE_ENV: "test",
      DATABASE_URL: "file:dev.db",
    })).toThrow(EnvValidationError);

    expect(() => parseEnv({
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://",
    })).toThrow(EnvValidationError);

    const postgresqlProd = parseEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://santa:secret@postgres.internal:5432/secret_santa",
      ...validProd,
    });
    expect(postgresqlProd.LOG_LEVEL).toBe("info");
    expect(postgresqlProd.CORS_ORIGINS).toEqual([]);
    expect(postgresqlProd.DATABASE_URL).toBe("postgresql://santa:secret@postgres.internal:5432/secret_santa");

    const postgresProd = parseEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://santa:secret@postgres.internal:5432/secret_santa?sslmode=require",
      ...validProd,
    });
    expect(postgresProd.DATABASE_URL).toBe("postgres://santa:secret@postgres.internal:5432/secret_santa?sslmode=require");
  });

  it("rejects weak or missing APP_SECRET and invalid APP_PUBLIC_URL in production", () => {
    const baseProd = {
      NODE_ENV: "production" as const,
      DATABASE_URL: "postgresql://santa:secret@postgres:5432/secret_santa",
      APP_SECRET: "a-very-long-and-secure-production-secret-32chars",
      APP_PUBLIC_URL: "https://santa.example.com",
      REDIS_URL: "redis://localhost:6379",
      SMTP_HOST: "smtp.example.com",
    };

    expect(() => parseEnv({
      ...baseProd,
      APP_SECRET: undefined,
    })).toThrow(EnvValidationError);

    expect(() => parseEnv({
      ...baseProd,
      APP_SECRET: "short-secret-under-32-chars",
    })).toThrow(EnvValidationError);

    expect(() => parseEnv({
      NODE_ENV: "test",
      APP_SECRET: "too-short",
    })).toThrow(EnvValidationError);

    expect(() => parseEnv({
      ...baseProd,
      APP_SECRET: "dev-only-secret-santa-app-secret-change-in-production",
    })).toThrow(EnvValidationError);

    expect(() => parseEnv({
      ...baseProd,
      APP_PUBLIC_URL: undefined,
    })).toThrow(EnvValidationError);

    expect(() => parseEnv({
      ...baseProd,
      APP_PUBLIC_URL: "ftp://santa.example.com",
    })).toThrow(EnvValidationError);

    const parsed = parseEnv(baseProd);
    expect(parsed.APP_SECRET).toBe(baseProd.APP_SECRET);
    expect(parsed.APP_PUBLIC_URL).toBe(baseProd.APP_PUBLIC_URL);
  });

  it("auto-selects EMAIL_PROVIDER by environment and validates SMTP host and credentials pair", () => {
    expect(parseEnv({ NODE_ENV: "test" }).EMAIL_PROVIDER).toBe("memory");
    expect(parseEnv({ NODE_ENV: "development", SMTP_HOST: undefined }).EMAIL_PROVIDER).toBe("console");
    expect(parseEnv({ NODE_ENV: "development", SMTP_HOST: "localhost" }).EMAIL_PROVIDER).toBe("smtp");

    expect(() => parseEnv({
      NODE_ENV: "test",
      EMAIL_PROVIDER: "smtp",
      SMTP_HOST: undefined,
    })).toThrow(EnvValidationError);

    expect(() => parseEnv({
      NODE_ENV: "test",
      EMAIL_PROVIDER: "smtp",
      SMTP_HOST: "localhost",
      SMTP_USER: "user-only",
      SMTP_PASS: undefined,
    })).toThrow(EnvValidationError);

    expect(() => parseEnv({
      NODE_ENV: "test",
      EMAIL_PROVIDER: "smtp",
      SMTP_HOST: "localhost",
      SMTP_USER: undefined,
      SMTP_PASS: "pass-only",
    })).toThrow(EnvValidationError);

    const smtpEnv = parseEnv({
      NODE_ENV: "test",
      EMAIL_PROVIDER: "smtp",
      SMTP_HOST: "mailpit",
      SMTP_PORT: "1025",
      SMTP_SECURE: "false",
      SMTP_USER: "santa",
      SMTP_PASS: "elves",
      SMTP_FROM: "North Pole <santa@example.com>",
    });
    expect(smtpEnv.EMAIL_PROVIDER).toBe("smtp");
    expect(smtpEnv.SMTP_HOST).toBe("mailpit");
    expect(smtpEnv.SMTP_PORT).toBe(1025);
    expect(smtpEnv.SMTP_SECURE).toBe(false);
    expect(smtpEnv.SMTP_USER).toBe("santa");
    expect(smtpEnv.SMTP_PASS).toBe("elves");
    expect(smtpEnv.SMTP_FROM).toBe("North Pole <santa@example.com>");
  });

  it("writes invalid startup errors to stderr and exits cleanly", () => {
    const stderrChunks: string[] = [];
    let exitCode: number | undefined;

    expect(() => loadEnv({
      overrides: {
        NODE_ENV: "production",
        DATABASE_URL: undefined,
      },
      writeStderr: chunk => stderrChunks.push(chunk),
      exit: (code) => {
        exitCode = code;
        throw new Error(`EXIT_${code}`);
      },
    })).toThrow("EXIT_1");

    expect(exitCode).toBe(1);
    expect(stderrChunks.join("")).toContain("DATABASE_URL");
  });

  it("validates REDIS_URL (required in production), METRICS_*, WORKER_*, and SHUTDOWN_*", () => {
    const prodBase = {
      NODE_ENV: "production" as const,
      DATABASE_URL: "postgresql://santa:secret@postgres:5432/secret_santa",
      APP_SECRET: "a-very-long-and-secure-production-secret-32chars",
      APP_PUBLIC_URL: "https://santa.example.com",
      SMTP_HOST: "smtp.example.com",
    };

    expect(() => parseEnv(prodBase)).toThrow(EnvValidationError);
    expect(() => parseEnv({ ...prodBase, REDIS_URL: "http://localhost:6379" })).toThrow(EnvValidationError);

    const configured = parseEnv({
      ...prodBase,
      REDIS_URL: "rediss://default:secret@cache.example.com:6380",
      CACHE_PREFIX: "prod-santa",
      TRUST_PROXY: "true",
      RATE_LIMIT_ENABLED: "false",
      METRICS_TOKEN: "scrape-secret",
      WORKER_METRICS_PORT: "9091",
      WORKER_EMBEDDED: "true",
      WORKER_CONCURRENCY: "8",
      SHUTDOWN_TIMEOUT_MS: "15000",
      SHUTDOWN_DRAIN_DELAY_MS: "2500",
      MAX_SSE_CONNECTIONS: "250",
    });

    expect(configured.REDIS_URL).toBe("rediss://default:secret@cache.example.com:6380");
    expect(configured.CACHE_PREFIX).toBe("prod-santa");
    expect(configured.TRUST_PROXY).toBe(true);
    expect(configured.RATE_LIMIT_ENABLED).toBe(false);
    expect(configured.METRICS_TOKEN).toBe("scrape-secret");
    expect(configured.WORKER_METRICS_PORT).toBe(9091);
    expect(configured.WORKER_EMBEDDED).toBe(true);
    expect(configured.WORKER_CONCURRENCY).toBe(8);
    expect(configured.SHUTDOWN_TIMEOUT_MS).toBe(15_000);
    expect(configured.SHUTDOWN_DRAIN_DELAY_MS).toBe(2500);
    expect(configured.MAX_SSE_CONNECTIONS).toBe(250);
  });

  it("parses .env.example cleanly via EnvSchema, covers all Env keys, and boots with zero external services", async () => {
    const repoRoot = path.resolve(__dirname, "..");
    const rawExample = readFileSync(path.join(repoRoot, ".env.example"), "utf8");
    const parsedExample = parseDotenv(rawExample);
    const validated = EnvSchema.parse(parsedExample);

    expect(validated.NODE_ENV).toBe("development");
    expect(validated.APP_NAME).toBe("Secret Santa API");
    expect(validated.PORT).toBe(9999);
    expect(validated.LOG_LEVEL).toBe("debug");
    expect(validated.DATABASE_URL).toBe("postgresql://santa:santa@localhost:5432/secret_santa");
    expect(validated.REDIS_URL).toBeUndefined();
    expect(validated.EMAIL_PROVIDER).toBe("console");

    for (const key of Object.keys(validated)) {
      expect(rawExample, `.env.example should document ${key}`).toMatch(new RegExp(`^#?\\s*${key}=`, "m"));
    }

    const bootEnv = EnvSchema.parse({
      ...parsedExample,
      LOG_LEVEL: "silent",
      DATABASE_URL: ":memory:",
    });
    const container = createContainer(bootEnv);

    try {
      await migrateDatabase(container.db);
      const app = createApp(container);

      const healthRes = await app.request("/health");
      expect(healthRes.status).toBe(200);

      const readyRes = await app.request("/ready");
      expect(readyRes.status).toBe(200);
      expect(await readyRes.json()).toMatchObject({
        status: "ok",
        checks: {
          db: { status: "ok" },
          redis: { status: "skipped" },
        },
      });
    }
    finally {
      await container.close();
    }
  });
});
