import type { getRevealRoute, unwrapRevealRoute } from "./reveal.routes";
import type { RevealResponse, UnwrapRevealResponse } from "./reveal.schema";
import type {
  AssignmentsRepositoryPort,
  RevealContextRecord,
} from "@/core/ports/assignments-repository";
import type { PubSubPort } from "@/core/ports/pubsub";
import type { RateLimiterPort } from "@/core/ports/rate-limit";
import type { RevealTokenCryptoPort } from "@/core/ports/reveal-token-crypto";
import type { AppRouteHandler } from "@/core/types";
import type { Env } from "@/env";

import { NotFoundError } from "@/core/errors";
import { listRealtimeTopic } from "@/core/realtime/topics";

export interface ParticipantRevealedEventPayload {
  readonly v: 1;
  readonly listId: string;
  readonly participantId: string;
  readonly revealedAt: string;
}

export interface RevealModuleDeps {
  env: Pick<Env, "RATE_LIMIT_ENABLED" | "TRUST_PROXY">;
  revealTokenCrypto: RevealTokenCryptoPort;
  assignmentsRepo: AssignmentsRepositoryPort;
  pubsub: PubSubPort;
  rateLimiter: RateLimiterPort;
}

function toRevealResponse(context: RevealContextRecord): RevealResponse {
  const revealed = context.revealedAt !== null;
  return {
    listName: context.listName,
    exchangeDate: context.exchangeDate,
    budget: context.budget,
    description: context.description,
    giverName: context.giverName,
    revealed,
    revealedAt: context.revealedAt ? context.revealedAt.toISOString() : null,
    recipientName: revealed ? context.recipientName : null,
    recipientGiftHint: revealed ? context.recipientGiftHint : null,
  };
}

function toUnwrapRevealResponse(
  context: RevealContextRecord & { readonly revealedAt: Date },
): UnwrapRevealResponse {
  return {
    listName: context.listName,
    exchangeDate: context.exchangeDate,
    budget: context.budget,
    description: context.description,
    giverName: context.giverName,
    revealed: true,
    revealedAt: context.revealedAt.toISOString(),
    recipientName: context.recipientName,
    recipientGiftHint: context.recipientGiftHint,
  };
}

export function createRevealHandlers(deps: RevealModuleDeps) {
  const getReveal: AppRouteHandler<typeof getRevealRoute> = async (c) => {
    const { token } = c.req.valid("param");
    const tokenHash = deps.revealTokenCrypto.hashToken(token);
    const context = await deps.assignmentsRepo.findRevealContextByTokenHash(tokenHash);
    if (!context) {
      throw new NotFoundError("This Reveal Link is no longer active");
    }

    c.header("Cache-Control", "private, no-store");
    c.header("X-Robots-Tag", "noindex, nofollow");
    return c.json(toRevealResponse(context), 200);
  };

  const unwrapReveal: AppRouteHandler<typeof unwrapRevealRoute> = async (c) => {
    const { token } = c.req.valid("param");
    const tokenHash = deps.revealTokenCrypto.hashToken(token);
    const result = await deps.assignmentsRepo.markRevealedByTokenHash(tokenHash, new Date());
    if (!result) {
      throw new NotFoundError("This Reveal Link is no longer active");
    }

    if (result.justRevealed) {
      const eventPayload: ParticipantRevealedEventPayload = {
        v: 1,
        listId: result.context.listId,
        participantId: result.context.giverId,
        revealedAt: result.context.revealedAt.toISOString(),
      };

      await deps.pubsub.publish(listRealtimeTopic(result.context.listId), {
        action: "participant_revealed",
        data: eventPayload,
        timestamp: result.context.revealedAt.getTime(),
      });
    }

    c.header("Cache-Control", "private, no-store");
    c.header("X-Robots-Tag", "noindex, nofollow");
    return c.json(toUnwrapRevealResponse(result.context), 200);
  };

  return {
    getReveal,
    unwrapReveal,
  };
}
