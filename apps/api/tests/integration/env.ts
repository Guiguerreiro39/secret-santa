/* eslint-disable node/no-process-env */

/**
 * Default environment variables pointing at the local Docker Compose
 * `postgres` (`localhost:5432`), `redis` (`localhost:6379`), and `mailpit`
 * (`localhost:1025`) services.
 *
 * Compatible with `parseEnv(overrides?)` and `createTestApp(overrides?)` while
 * keeping `.env.test` free of external service settings for isolated unit tests.
 */
export const INTEGRATION_ENV_DEFAULTS = {
  DATABASE_URL: "postgresql://santa:santa@localhost:5432/secret_santa",
  REDIS_URL: "redis://localhost:6379",
  EMAIL_PROVIDER: "smtp",
  SMTP_HOST: "localhost",
  SMTP_PORT: "1025",
  SMTP_SECURE: "false",
  SMTP_FROM: "Secret Santa <santa@northpole.local>",
} as const;

export type IntegrationEnvKey = keyof typeof INTEGRATION_ENV_DEFAULTS;
export type IntegrationEnv = Record<IntegrationEnvKey, string> & Record<string, string | undefined>;

/**
 * Builds integration environment overrides compatible with `parseEnv(overrides?)`.
 * Priority: explicit `overrides` > `baseEnv` (defaults to `process.env`) > `INTEGRATION_ENV_DEFAULTS`.
 */
export function getIntegrationEnv(
  overrides: Record<string, string | undefined> = {},
  baseEnv: Record<string, string | undefined> = process.env,
): IntegrationEnv {
  const resolved: Record<string, string | undefined> = { ...INTEGRATION_ENV_DEFAULTS };

  for (const key of Object.keys(INTEGRATION_ENV_DEFAULTS) as IntegrationEnvKey[]) {
    const value = baseEnv[key];
    if (typeof value === "string" && value.length > 0) {
      resolved[key] = value;
    }
  }

  for (const [key, value] of Object.entries(overrides)) {
    resolved[key] = value;
  }

  return resolved as IntegrationEnv;
}
