/* eslint-disable node/no-process-env */
import { existsSync } from "node:fs";
import path from "node:path";
import { config as loadDotenv } from "dotenv";
import { expand as expandDotenv } from "dotenv-expand";
import { z } from "zod";

const NodeEnvSchema = z.enum(["development", "test", "production"]);
const LogLevelSchema = z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]);
const EmailProviderSchema = z.enum(["memory", "console", "smtp"]);

export type EmailProvider = z.infer<typeof EmailProviderSchema>;

const ALLOWED_DB_PROTOCOLS = new Set(["postgres:", "postgresql:"]);
const ALLOWED_REDIS_PROTOCOLS = new Set(["redis:", "rediss:"]);
const DEFAULT_DEV_DATABASE_URL = "postgresql://santa:santa@localhost:5432/secret_santa";
const DEFAULT_DEV_APP_SECRET = "dev-only-secret-santa-app-secret-change-in-production";

const DEFAULT_LOG_LEVEL_BY_ENV: Record<z.infer<typeof NodeEnvSchema>, z.infer<typeof LogLevelSchema>> = {
  development: "debug",
  test: "silent",
  production: "info",
};

function isValidRedisUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return ALLOWED_REDIS_PROTOCOLS.has(parsed.protocol) && parsed.hostname.length > 0;
  }
  catch {
    return false;
  }
}

function isValidDatabaseUrl(value: string): boolean {
  if (value === ":memory:") {
    return true;
  }
  try {
    const parsed = new URL(value);
    return ALLOWED_DB_PROTOCOLS.has(parsed.protocol) && parsed.hostname.length > 0;
  }
  catch {
    return false;
  }
}

function emptyToUndefined(value: unknown): unknown {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return value;
}

function parseBooleanEnv(value: unknown): unknown {
  const normalized = emptyToUndefined(value);
  if (normalized === undefined || typeof normalized === "boolean") {
    return normalized;
  }
  if (typeof normalized === "string") {
    const lower = normalized.trim().toLowerCase();
    if (lower === "true" || lower === "1") {
      return true;
    }
    if (lower === "false" || lower === "0") {
      return false;
    }
  }
  return normalized;
}

function normalizeOrigin(value: string): string | null {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  }
  catch {
    return null;
  }
}

const RawEnvSchema = z.object({
  NODE_ENV: z.preprocess(emptyToUndefined, NodeEnvSchema.default("development")),
  APP_NAME: z.preprocess(emptyToUndefined, z.string().trim().min(1).default("Secret Santa API")),
  PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).max(65535).default(9999)),
  LOG_LEVEL: z.preprocess(emptyToUndefined, LogLevelSchema.optional()),
  DATABASE_URL: z.preprocess(
    emptyToUndefined,
    z.string().trim().refine(isValidDatabaseUrl, {
      message: "Must be ':memory:' or a valid postgres:// or postgresql:// URL",
    }).optional(),
  ),
  APP_SECRET: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  APP_PUBLIC_URL: z.preprocess(
    emptyToUndefined,
    z.string().trim().refine(value => normalizeOrigin(value) !== null, {
      message: "Must be a valid http:// or https:// URL",
    }).optional(),
  ),
  CORS_ORIGINS: z.union([z.string(), z.array(z.string())]).optional(),
  READINESS_TIMEOUT_MS: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(2000)),
  METRICS_ENABLED: z.preprocess(parseBooleanEnv, z.boolean().default(true)),
  METRICS_TOKEN: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  WORKER_METRICS_PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).max(65535).optional()),
  WORKER_EMBEDDED: z.preprocess(parseBooleanEnv, z.boolean().default(false)),
  WORKER_CONCURRENCY: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(5)),
  WORKER_SHUTDOWN_TIMEOUT_MS: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(10_000)),
  SHUTDOWN_TIMEOUT_MS: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(10_000)),
  SHUTDOWN_DRAIN_DELAY_MS: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).default(0)),
  REDIS_URL: z.preprocess(
    emptyToUndefined,
    z.string().trim().refine(isValidRedisUrl, {
      message: "Must be a valid redis:// or rediss:// URL",
    }).optional(),
  ),
  CACHE_PREFIX: z.preprocess(emptyToUndefined, z.string().trim().min(1).default("secret-santa")),
  TRUST_PROXY: z.preprocess(parseBooleanEnv, z.boolean().default(false)),
  RATE_LIMIT_ENABLED: z.preprocess(parseBooleanEnv, z.boolean().optional()),
  MAX_SSE_CONNECTIONS: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).default(1000)),
  EMAIL_PROVIDER: z.preprocess(emptyToUndefined, EmailProviderSchema.optional()),
  SMTP_HOST: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  SMTP_PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(65535).default(1025)),
  SMTP_SECURE: z.preprocess(parseBooleanEnv, z.boolean().default(false)),
  SMTP_USER: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  SMTP_PASS: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  SMTP_FROM: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(1).default("Secret Santa <santa@northpole.local>"),
  ),
});

export interface Env {
  NODE_ENV: z.infer<typeof NodeEnvSchema>;
  APP_NAME: string;
  PORT: number;
  LOG_LEVEL: z.infer<typeof LogLevelSchema>;
  DATABASE_URL: string;
  APP_SECRET: string;
  APP_PUBLIC_URL: string;
  CORS_ORIGINS: string[];
  READINESS_TIMEOUT_MS: number;
  METRICS_ENABLED: boolean;
  METRICS_TOKEN?: string;
  WORKER_METRICS_PORT?: number;
  WORKER_EMBEDDED: boolean;
  WORKER_CONCURRENCY: number;
  WORKER_SHUTDOWN_TIMEOUT_MS: number;
  SHUTDOWN_TIMEOUT_MS: number;
  SHUTDOWN_DRAIN_DELAY_MS: number;
  REDIS_URL?: string;
  CACHE_PREFIX: string;
  TRUST_PROXY: boolean;
  RATE_LIMIT_ENABLED: boolean;
  MAX_SSE_CONNECTIONS: number;
  EMAIL_PROVIDER: EmailProvider;
  SMTP_HOST?: string;
  SMTP_PORT: number;
  SMTP_SECURE: boolean;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  SMTP_FROM: string;
}

export interface EnvOverrides extends Partial<Record<keyof Env, string | number | boolean | string[] | undefined>> {}

export const EnvSchema = RawEnvSchema.transform((input, ctx): Env => {
  const logLevel = input.LOG_LEVEL ?? DEFAULT_LOG_LEVEL_BY_ENV[input.NODE_ENV];
  const databaseUrl = input.DATABASE_URL
    ?? (input.NODE_ENV === "test"
      ? ":memory:"
      : input.NODE_ENV === "development"
        ? DEFAULT_DEV_DATABASE_URL
        : undefined);

  if (!databaseUrl) {
    ctx.addIssue({
      code: "custom",
      path: ["DATABASE_URL"],
      message: "DATABASE_URL is required when NODE_ENV is 'production'",
    });
    return z.NEVER;
  }

  const appSecret = input.APP_SECRET
    ?? (input.NODE_ENV === "production" ? undefined : DEFAULT_DEV_APP_SECRET);

  if (!appSecret) {
    ctx.addIssue({
      code: "custom",
      path: ["APP_SECRET"],
      message: "APP_SECRET is required when NODE_ENV is 'production'",
    });
    return z.NEVER;
  }

  if (appSecret.length < 32) {
    ctx.addIssue({
      code: "custom",
      path: ["APP_SECRET"],
      message: "APP_SECRET must be at least 32 characters",
    });
    return z.NEVER;
  }

  if (input.NODE_ENV === "production" && appSecret === DEFAULT_DEV_APP_SECRET) {
    ctx.addIssue({
      code: "custom",
      path: ["APP_SECRET"],
      message: "APP_SECRET must not use the development default in 'production'",
    });
    return z.NEVER;
  }

  const appPublicUrl = input.APP_PUBLIC_URL
    ?? (input.NODE_ENV === "production" ? undefined : "http://localhost:3000");

  if (!appPublicUrl) {
    ctx.addIssue({
      code: "custom",
      path: ["APP_PUBLIC_URL"],
      message: "APP_PUBLIC_URL is required when NODE_ENV is 'production'",
    });
    return z.NEVER;
  }

  if (input.NODE_ENV === "production" && !input.REDIS_URL) {
    ctx.addIssue({
      code: "custom",
      path: ["REDIS_URL"],
      message: "REDIS_URL is required when NODE_ENV is 'production'",
    });
    return z.NEVER;
  }

  const rateLimitEnabled = input.RATE_LIMIT_ENABLED ?? (input.NODE_ENV !== "test");

  let corsOrigins: string[];
  if (input.CORS_ORIGINS === undefined) {
    corsOrigins = input.NODE_ENV === "production" ? [] : ["http://localhost:3000"];
  }
  else {
    const rawItems = Array.isArray(input.CORS_ORIGINS)
      ? input.CORS_ORIGINS
      : input.CORS_ORIGINS.split(",");
    const normalized: string[] = [];
    for (const item of rawItems) {
      const trimmed = item.trim();
      if (trimmed.length === 0) {
        continue;
      }
      const origin = normalizeOrigin(trimmed);
      if (!origin) {
        ctx.addIssue({
          code: "custom",
          path: ["CORS_ORIGINS"],
          message: `Invalid CORS origin: '${trimmed}'`,
        });
        return z.NEVER;
      }
      normalized.push(origin);
    }
    corsOrigins = normalized;
  }

  const emailProvider: EmailProvider = input.EMAIL_PROVIDER
    ?? (input.NODE_ENV === "test"
      ? "memory"
      : input.NODE_ENV === "production"
        ? "smtp"
        : input.SMTP_HOST
          ? "smtp"
          : "console");

  if (emailProvider === "smtp" && !input.SMTP_HOST) {
    ctx.addIssue({
      code: "custom",
      path: ["SMTP_HOST"],
      message: "SMTP_HOST is required when EMAIL_PROVIDER is 'smtp'",
    });
    return z.NEVER;
  }

  const hasSmtpUser = input.SMTP_USER !== undefined;
  const hasSmtpPass = input.SMTP_PASS !== undefined;
  if (hasSmtpUser !== hasSmtpPass) {
    ctx.addIssue({
      code: "custom",
      path: [hasSmtpUser ? "SMTP_PASS" : "SMTP_USER"],
      message: "SMTP_USER and SMTP_PASS must both be set or both be omitted",
    });
    return z.NEVER;
  }

  return {
    NODE_ENV: input.NODE_ENV,
    APP_NAME: input.APP_NAME,
    PORT: input.PORT,
    LOG_LEVEL: logLevel,
    DATABASE_URL: databaseUrl,
    APP_SECRET: appSecret,
    APP_PUBLIC_URL: appPublicUrl,
    CORS_ORIGINS: corsOrigins,
    READINESS_TIMEOUT_MS: input.READINESS_TIMEOUT_MS,
    METRICS_ENABLED: input.METRICS_ENABLED,
    METRICS_TOKEN: input.METRICS_TOKEN,
    WORKER_METRICS_PORT: input.WORKER_METRICS_PORT,
    WORKER_EMBEDDED: input.WORKER_EMBEDDED,
    WORKER_CONCURRENCY: input.WORKER_CONCURRENCY,
    WORKER_SHUTDOWN_TIMEOUT_MS: input.WORKER_SHUTDOWN_TIMEOUT_MS,
    SHUTDOWN_TIMEOUT_MS: input.SHUTDOWN_TIMEOUT_MS,
    SHUTDOWN_DRAIN_DELAY_MS: input.SHUTDOWN_DRAIN_DELAY_MS,
    REDIS_URL: input.REDIS_URL,
    CACHE_PREFIX: input.CACHE_PREFIX,
    TRUST_PROXY: input.TRUST_PROXY,
    RATE_LIMIT_ENABLED: rateLimitEnabled,
    MAX_SSE_CONNECTIONS: input.MAX_SSE_CONNECTIONS,
    EMAIL_PROVIDER: emailProvider,
    SMTP_HOST: input.SMTP_HOST,
    SMTP_PORT: input.SMTP_PORT,
    SMTP_SECURE: input.SMTP_SECURE,
    SMTP_USER: input.SMTP_USER,
    SMTP_PASS: input.SMTP_PASS,
    SMTP_FROM: input.SMTP_FROM,
  };
});

export class EnvValidationError extends Error {
  readonly issues: z.core.$ZodIssue[];
  readonly fieldErrors: Record<string, string[] | undefined>;

  constructor(error: z.ZodError) {
    const flattened = z.flattenError(error);
    super(`Invalid environment variables: ${JSON.stringify(flattened.fieldErrors)}`);
    this.name = "EnvValidationError";
    this.issues = error.issues;
    this.fieldErrors = flattened.fieldErrors;
  }
}

function readEnvFile(nodeEnv: string | undefined): Record<string, string> {
  const filename = nodeEnv === "test" ? ".env.test" : ".env";
  const filePath = path.resolve(process.cwd(), filename);
  if (!existsSync(filePath)) {
    return {};
  }
  const target: Record<string, string> = {};
  const loaded = loadDotenv({
    path: filePath,
    processEnv: target,
    quiet: true,
  });
  if (loaded.parsed) {
    expandDotenv({
      processEnv: target,
      parsed: loaded.parsed,
    });
  }
  return target;
}

export function parseEnv(overrides?: EnvOverrides): Env {
  const fileEnv = overrides === undefined ? readEnvFile(process.env.NODE_ENV) : {};
  const candidate: Record<string, unknown> = {
    ...fileEnv,
    ...process.env,
    ...overrides,
  };

  const result = EnvSchema.safeParse(candidate);
  if (!result.success) {
    throw new EnvValidationError(result.error);
  }
  return result.data;
}

export interface LoadEnvOptions {
  overrides?: EnvOverrides;
  writeStderr?: (chunk: string) => void;
  exit?: (code: number) => never;
}

export function loadEnv(options?: LoadEnvOptions): Env {
  try {
    return parseEnv(options?.overrides);
  }
  catch (err) {
    const write = options?.writeStderr ?? (chunk => process.stderr.write(chunk));
    const exit = options?.exit ?? (code => process.exit(code));
    if (err instanceof EnvValidationError) {
      write(`Invalid environment configuration:\n${JSON.stringify(err.fieldErrors, null, 2)}\n`);
    }
    else {
      write(`Invalid environment configuration: ${err instanceof Error ? err.message : String(err)}\n`);
    }
    return exit(1);
  }
}
