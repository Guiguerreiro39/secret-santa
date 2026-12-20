import type { EnvOverrides } from "@/env";
import { testClient } from "hono/testing";

import { createApp } from "@/app";
import { parseEnv } from "@/env";
import { createContainer } from "@/infra/container";
import { migrateDatabase } from "@/infra/db/migrate";
import { registerModuleJobs } from "@/worker";

export async function createTestApp(
  envOverrides?: EnvOverrides,
  depsOverrides?: Partial<Parameters<typeof createApp>[0]>,
) {
  const env = parseEnv({
    NODE_ENV: "test",
    DATABASE_URL: ":memory:",
    LOG_LEVEL: "silent",
    ...envOverrides,
  });

  const container = createContainer(env);
  try {
    await migrateDatabase(container.db);
    registerModuleJobs(container);
  }
  catch (err) {
    await container.close();
    throw err;
  }

  const defaultShutdownController = new AbortController();
  const deps: Parameters<typeof createApp>[0] = {
    ...container,
    ...depsOverrides,
    isShuttingDown: depsOverrides?.isShuttingDown ?? container.isShuttingDown ?? (() => false),
    shutdownSignal: depsOverrides?.shutdownSignal ?? container.shutdownSignal ?? defaultShutdownController.signal,
  };

  const app = createApp(deps);
  const client = testClient(app);

  return {
    app,
    client,
    container,
    env,
    cleanup: async () => {
      await container.close();
    },
  };
}
