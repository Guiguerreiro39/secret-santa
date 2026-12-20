import type { OpenAPIHono, RouteConfig, RouteHandler } from "@hono/zod-openapi";
import type { Schema } from "hono";
import type { PinoLogger } from "hono-pino";
import type { Logger } from "pino";

import type { CachePort } from "@/core/ports/cache";
import type { ListsRepositoryPort, SecretSantaListRecord } from "@/core/ports/lists-repository";
import type { MetricsPort } from "@/core/ports/metrics";
import type { OrganizerAuthPort } from "@/core/ports/organizer-auth";
import type { ParticipantsRepositoryPort } from "@/core/ports/participants-repository";
import type { PubSubPort } from "@/core/ports/pubsub";
import type { QueuePort } from "@/core/ports/queue";
import type { RateLimiterPort } from "@/core/ports/rate-limit";
import type { Env } from "@/env";

export interface PlatformDeps {
  env: Env;
  logger: Logger;
  metrics: MetricsPort;
  cache: CachePort;
  rateLimiter: RateLimiterPort;
  queue: QueuePort;
  pubsub: PubSubPort;
  organizerAuth: OrganizerAuthPort;
  listsRepo: ListsRepositoryPort;
  participantsRepo: ParticipantsRepositoryPort;
  checkDb: () => Promise<void>;
  checkRedis?: () => Promise<void>;
  isShuttingDown?: () => boolean;
  shutdownSignal?: AbortSignal;
}

export interface AppBindings {
  Variables: {
    requestId: string;
    logger: PinoLogger;
    secretSantaList?: SecretSantaListRecord;
  };
}

// eslint-disable-next-line ts/no-empty-object-type
export type AppOpenAPI<S extends Schema = {}> = OpenAPIHono<AppBindings, S>;
export type AppRouteHandler<R extends RouteConfig> = RouteHandler<R, AppBindings>;
