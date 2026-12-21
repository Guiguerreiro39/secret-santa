import type { AssignmentsRepositoryPort } from "@/core/ports/assignments-repository";
import type { CachePort, ScopedCache } from "@/core/ports/cache";
import type { EmailPort } from "@/core/ports/email";
import type { ListsRepositoryPort } from "@/core/ports/lists-repository";
import type { MetricsPort } from "@/core/ports/metrics";
import type { OrganizerAuthPort } from "@/core/ports/organizer-auth";
import type { ParticipantsRepositoryPort } from "@/core/ports/participants-repository";
import type { PubSubPort } from "@/core/ports/pubsub";
import type { QueuePort } from "@/core/ports/queue";
import type { RateLimiterPort } from "@/core/ports/rate-limit";
import type { RevealTokenCryptoPort } from "@/core/ports/reveal-token-crypto";
import type { PlatformDeps } from "@/core/types";

import { createApp } from "@/app";
import { isDirectCliInvocation } from "@/core/cli";
import { createLogger } from "@/core/logger";
import { EnvSchema } from "@/env";

export interface OpenAPIDocument {
  openapi: string;
  info: {
    title: string;
    version: string;
    [key: string]: unknown;
  };
  paths: Record<string, Record<string, unknown>>;
  components?: {
    securitySchemes?: Record<string, unknown>;
    schemas?: Record<string, unknown>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

function unsupportedStub(name: string): never {
  throw new Error(`Stub '${name}' is not available during OpenAPI Contract Dump`);
}

function createInertMetrics(): MetricsPort {
  return {
    recordHttpRequest: () => {},
    incSseConnection: () => {},
    decSseConnection: () => {},
    recordJob: () => {},
    recordCacheOp: () => {},
    recordRateLimit: () => {},
    render: async () => ({
      body: "",
      contentType: "text/plain; version=0.0.4; charset=utf-8",
    }),
  };
}

function createInertScopedCache(namespace: string): ScopedCache {
  return {
    get: async () => unsupportedStub(`cache(${namespace}).get`),
    set: async () => unsupportedStub(`cache(${namespace}).set`),
    del: async () => unsupportedStub(`cache(${namespace}).del`),
    getOrSet: async () => unsupportedStub(`cache(${namespace}).getOrSet`),
    invalidate: async () => unsupportedStub(`cache(${namespace}).invalidate`),
  };
}

function createInertCache(): CachePort {
  return {
    get: async () => unsupportedStub("cache.get"),
    set: async () => unsupportedStub("cache.set"),
    del: async () => unsupportedStub("cache.del"),
    getOrSet: async () => unsupportedStub("cache.getOrSet"),
    invalidateNamespace: async () => unsupportedStub("cache.invalidateNamespace"),
    ping: async () => unsupportedStub("cache.ping"),
    scoped: namespace => createInertScopedCache(namespace),
  };
}

function createInertRateLimiter(): RateLimiterPort {
  return {
    consume: async () => unsupportedStub("rateLimiter.consume"),
    middleware: () => async (_c, next) => {
      await next();
    },
    resetKey: async () => unsupportedStub("rateLimiter.resetKey"),
    close: async () => {},
  };
}

function createInertQueue(): QueuePort {
  return {
    enqueue: (async () => unsupportedStub("queue.enqueue")) as QueuePort["enqueue"],
    registerHandler: (() => unsupportedStub("queue.registerHandler")) as QueuePort["registerHandler"],
    upsertSchedule: (async () => unsupportedStub("queue.upsertSchedule")) as QueuePort["upsertSchedule"],
    removeSchedule: async () => unsupportedStub("queue.removeSchedule"),
    ping: async () => unsupportedStub("queue.ping"),
    close: async () => {},
  };
}

function createInertPubSub(): PubSubPort {
  return {
    publish: async () => unsupportedStub("pubsub.publish"),
    subscribe: async () => unsupportedStub("pubsub.subscribe"),
    close: async () => {},
  };
}

function createInertOrganizerAuth(): OrganizerAuthPort {
  return {
    hashPassphrase: async () => unsupportedStub("organizerAuth.hashPassphrase"),
    verifyPassphrase: async () => unsupportedStub("organizerAuth.verifyPassphrase"),
    signSession: () => unsupportedStub("organizerAuth.signSession"),
    verifySession: () => unsupportedStub("organizerAuth.verifySession"),
    hasListAccess: () => unsupportedStub("organizerAuth.hasListAccess"),
    unlockList: () => unsupportedStub("organizerAuth.unlockList"),
    lockList: () => unsupportedStub("organizerAuth.lockList"),
  };
}

function createInertListsRepo(): ListsRepositoryPort {
  return {
    create: async () => unsupportedStub("listsRepo.create"),
    findById: async () => unsupportedStub("listsRepo.findById"),
    update: async () => unsupportedStub("listsRepo.update"),
    delete: async () => unsupportedStub("listsRepo.delete"),
  };
}

function createInertParticipantsRepo(): ParticipantsRepositoryPort {
  return {
    listByListId: async () => unsupportedStub("participantsRepo.listByListId"),
    findById: async () => unsupportedStub("participantsRepo.findById"),
    create: async () => unsupportedStub("participantsRepo.create"),
    update: async () => unsupportedStub("participantsRepo.update"),
    delete: async () => unsupportedStub("participantsRepo.delete"),
  };
}

function createInertAssignmentsRepo(): AssignmentsRepositoryPort {
  return {
    listByListId: async () => unsupportedStub("assignmentsRepo.listByListId"),
    findByGiver: async () => unsupportedStub("assignmentsRepo.findByGiver"),
    findRevealContextByTokenHash: async () => unsupportedStub("assignmentsRepo.findRevealContextByTokenHash"),
    markRevealedByTokenHash: async () => unsupportedStub("assignmentsRepo.markRevealedByTokenHash"),
    drawList: async () => unsupportedStub("assignmentsRepo.drawList"),
    spliceParticipant: async () => unsupportedStub("assignmentsRepo.spliceParticipant"),
    collapseParticipant: async () => unsupportedStub("assignmentsRepo.collapseParticipant"),
    updateParticipantInDrawnList: async () => unsupportedStub("assignmentsRepo.updateParticipantInDrawnList"),
    redrawList: async () => unsupportedStub("assignmentsRepo.redrawList"),
    resetListToDraft: async () => unsupportedStub("assignmentsRepo.resetListToDraft"),
    prepareParticipantResend: async () => unsupportedStub("assignmentsRepo.prepareParticipantResend"),
    prepareBulkResend: async () => unsupportedStub("assignmentsRepo.prepareBulkResend"),
    completeDeliveryOptimistic: async () => unsupportedStub("assignmentsRepo.completeDeliveryOptimistic"),
  };
}

function createInertEmail(): EmailPort {
  return {
    send: async () => unsupportedStub("email.send"),
  };
}

function createInertRevealTokenCrypto(): RevealTokenCryptoPort {
  return {
    generateToken: () => unsupportedStub("revealTokenCrypto.generateToken"),
    hashToken: () => unsupportedStub("revealTokenCrypto.hashToken"),
    encryptToken: () => unsupportedStub("revealTokenCrypto.encryptToken"),
    decryptToken: () => unsupportedStub("revealTokenCrypto.decryptToken"),
  };
}

function createStubPlatformDeps(): PlatformDeps {
  const env = EnvSchema.parse({
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
  });

  return {
    env,
    logger: createLogger(env),
    metrics: createInertMetrics(),
    cache: createInertCache(),
    rateLimiter: createInertRateLimiter(),
    queue: createInertQueue(),
    pubsub: createInertPubSub(),
    email: createInertEmail(),
    organizerAuth: createInertOrganizerAuth(),
    revealTokenCrypto: createInertRevealTokenCrypto(),
    listsRepo: createInertListsRepo(),
    participantsRepo: createInertParticipantsRepo(),
    assignmentsRepo: createInertAssignmentsRepo(),
    checkDb: async () => unsupportedStub("checkDb"),
  };
}

export async function dumpOpenAPISpec(): Promise<OpenAPIDocument> {
  const app = createApp(createStubPlatformDeps());
  const response = await app.request("/doc");

  if (!response.ok) {
    throw new Error(`OpenAPI Contract Dump failed with HTTP ${response.status}`);
  }

  return await response.json() as OpenAPIDocument;
}

if (isDirectCliInvocation(import.meta.url)) {
  process.stdout.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EPIPE") {
      return;
    }
    throw err;
  });

  try {
    const document = await dumpOpenAPISpec();
    process.stdout.write(`${JSON.stringify(document, null, 2)}\n`);
  }
  catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  }
}
