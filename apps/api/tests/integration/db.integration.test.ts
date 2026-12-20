import type { DatabaseConnection } from "@/infra/db/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { parseEnv } from "@/env";
import { createDb } from "@/infra/db/client";
import { migrateDatabase } from "@/infra/db/migrate";
import { getIntegrationEnv } from "./env";

const integrationEnv = getIntegrationEnv();
const DATABASE_URL = integrationEnv.DATABASE_URL;

let sharedConnection: DatabaseConnection | null = null;

beforeAll(async () => {
  const env = parseEnv({ NODE_ENV: "test", LOG_LEVEL: "silent", DATABASE_URL });
  const connection = createDb(env);

  try {
    await connection.ping();
    await migrateDatabase(connection.db);
    sharedConnection = connection;
  }
  catch (err) {
    await connection.close().catch(() => {});
    throw new Error(
      `PostgreSQL integration test requires a reachable PostgreSQL 17 server at ${DATABASE_URL}. Start it with "docker compose up -d --wait postgres".`,
      { cause: err },
    );
  }
});

afterAll(async () => {
  if (sharedConnection) {
    await sharedConnection.close();
    sharedConnection = null;
  }
});

describe("postgresql 17 node-postgres integration", () => {
  it("runs migrations and verifies PostgreSQL 17 server connectivity", async () => {
    const conn = sharedConnection!;
    await expect(conn.ping()).resolves.toBeUndefined();

    const version = await conn.client.query<{ server_version_num: string }>(
      "SHOW server_version_num",
    );
    expect(Number(version.rows[0]?.server_version_num)).toBeGreaterThanOrEqual(170000);
  });
});
