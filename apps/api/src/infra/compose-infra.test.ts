import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { parseEnv } from "@/env";
import { getIntegrationEnv } from "../../tests/integration/env";

const API_ROOT = path.resolve(__dirname, "../..");
const WORKSPACE_ROOT = path.resolve(API_ROOT, "../..");

function extractServiceBlock(composeYaml: string, serviceName: string): string {
  const lines = composeYaml.split(/\r?\n/);
  let inServices = false;
  let capturing = false;
  const block: string[] = [];

  for (const line of lines) {
    if (!inServices) {
      if (line === "services:") {
        inServices = true;
      }
      continue;
    }

    if (/^\S/.test(line)) {
      break;
    }

    const serviceHeader = line.match(/^ {2}([\w-]+):$/);
    if (serviceHeader) {
      if (capturing) {
        break;
      }
      if (serviceHeader[1] === serviceName) {
        capturing = true;
        block.push(line);
      }
      continue;
    }

    if (capturing) {
      block.push(line);
    }
  }

  return block.join("\n");
}

describe("integration env defaults", () => {
  it("provides local Compose PostgreSQL, Redis, and Mailpit SMTP defaults without S3", () => {
    const env = getIntegrationEnv({}, {});

    expect(env).toEqual({
      DATABASE_URL: "postgresql://santa:santa@localhost:5432/secret_santa",
      REDIS_URL: "redis://localhost:6379",
      EMAIL_PROVIDER: "smtp",
      SMTP_HOST: "localhost",
      SMTP_PORT: "1025",
      SMTP_SECURE: "false",
      SMTP_FROM: "Secret Santa <santa@northpole.local>",
    });
  });

  it("layers baseEnv and explicit overrides without mutating inputs", () => {
    const baseEnv: Record<string, string | undefined> = {
      REDIS_URL: "redis://ci-redis:6379",
      SMTP_HOST: "",
      UNRELATED_SHELL_VAR: "ignored",
    };
    const overrides: Record<string, string | undefined> = {
      SMTP_HOST: "custom-smtp",
      CACHE_PREFIX: "int-test",
    };

    const env = getIntegrationEnv(overrides, baseEnv);

    expect(env.REDIS_URL).toBe("redis://ci-redis:6379");
    expect(env.SMTP_HOST).toBe("custom-smtp");
    expect(env.CACHE_PREFIX).toBe("int-test");
    expect(env).not.toHaveProperty("UNRELATED_SHELL_VAR");
    expect(baseEnv.SMTP_HOST).toBe("");
  });
});

describe("unified monorepo compose infra scaffold", () => {
  it("keeps .env.test isolated without REDIS_URL or SMTP_HOST", () => {
    const envTest = readFileSync(path.join(API_ROOT, ".env.test"), "utf8");

    expect(envTest).not.toMatch(/^REDIS_URL=/m);
    expect(envTest).not.toMatch(/^SMTP_HOST=/m);
    expect(envTest).not.toMatch(/^S3_BUCKET=/m);
    expect(envTest).not.toMatch(/^BETTER_AUTH_SECRET=/m);
  });

  it("defines postgres 17, redis, and mailpit (with zero rustfs/s3 services) in root docker-compose.yml", () => {
    const composeYaml = readFileSync(path.join(WORKSPACE_ROOT, "docker-compose.yml"), "utf8");

    expect(composeYaml).not.toContain("rustfs");
    expect(composeYaml).not.toContain("s3-init");
    expect(composeYaml).not.toContain("BETTER_AUTH_SECRET");

    const postgresBlock = extractServiceBlock(composeYaml, "postgres");
    expect(postgresBlock).toContain("image: postgres:17");
    expect(postgresBlock).toContain("5432:5432");
    expect(postgresBlock).toContain("pg_isready");

    const redisBlock = extractServiceBlock(composeYaml, "redis");
    expect(redisBlock).toContain("image: redis:");
    expect(redisBlock).toContain("6379:6379");
    expect(redisBlock).toContain("redis-cli");

    const mailpitBlock = extractServiceBlock(composeYaml, "mailpit");
    expect(mailpitBlock).toContain("image: axllent/mailpit");
    expect(mailpitBlock).toContain("1025:1025");
    expect(mailpitBlock).toContain("8025:8025");

    const secretFallbackMatch = composeYaml.match(/APP_SECRET:\s*\$\{APP_SECRET:-([^}]+)\}/);
    expect(secretFallbackMatch?.[1]).toBeDefined();
    expect(secretFallbackMatch![1].length).toBeGreaterThanOrEqual(32);

    const parsedProdEnv = parseEnv({
      NODE_ENV: "production",
      PORT: "9999",
      DATABASE_URL: "postgresql://santa:santa@postgres:5432/secret_santa",
      REDIS_URL: "redis://redis:6379",
      APP_SECRET: secretFallbackMatch![1],
      APP_PUBLIC_URL: "http://localhost:3000",
      EMAIL_PROVIDER: "smtp",
      SMTP_HOST: "mailpit",
      SMTP_PORT: "1025",
      SMTP_SECURE: "false",
      SMTP_FROM: "Secret Santa <santa@northpole.local>",
    });
    expect(parsedProdEnv.NODE_ENV).toBe("production");
    expect(parsedProdEnv.EMAIL_PROVIDER).toBe("smtp");
  });
});
