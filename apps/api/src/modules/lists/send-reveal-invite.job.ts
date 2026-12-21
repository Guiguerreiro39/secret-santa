import type {
  AssignmentsRepositoryPort,
  CompleteDeliveryInput,
} from "@/core/ports/assignments-repository";
import type { EmailPort } from "@/core/ports/email";
import type { ListsRepositoryPort } from "@/core/ports/lists-repository";
import type { ParticipantsRepositoryPort } from "@/core/ports/participants-repository";
import type { PubSubPort } from "@/core/ports/pubsub";
import type { JobContext, QueuePort } from "@/core/ports/queue";
import type { RevealTokenCryptoPort } from "@/core/ports/reveal-token-crypto";
import type { Env } from "@/env";
import { z } from "zod";

import { buildRevealUrl, renderRevealInviteEmail } from "@/core/email/templates";
import { defineJob } from "@/core/ports/queue";
import { listRealtimeTopic } from "@/core/realtime/topics";

const MAX_ERROR_MESSAGE_LENGTH = 300;

export const SendRevealInvitePayloadSchema = z.object({
  v: z.literal(1).default(1),
  assignmentId: z.string().min(1).optional(),
  listId: z.string().min(1),
  participantId: z.string().min(1),
  deliveryVersion: z.number().int().min(1),
  noticeType: z.enum(["initial", "updated"]),
});

export type SendRevealInvitePayload = z.output<typeof SendRevealInvitePayloadSchema>;

export const SEND_REVEAL_INVITE_JOB = defineJob({
  name: "emails.sendRevealInvite",
  schema: SendRevealInvitePayloadSchema,
});

export interface DeliveryUpdatedEventPayload {
  readonly v: 1;
  readonly listId: string;
  readonly participantId: string;
  readonly deliveryVersion: number;
  readonly emailStatus: "sent" | "failed";
  readonly lastEmailSentAt: string | null;
  readonly lastEmailError: string | null;
}

class UnrecoverableEmailDeliveryError extends Error {
  readonly isUnrecoverable = true;

  constructor(message: string, cause: unknown) {
    super(message, { cause });
    this.name = "UnrecoverableError";
  }
}

function sanitizeEmailError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const singleLine = raw.replace(/\s+/g, " ").trim();
  if (singleLine.length === 0) {
    return "Email delivery failed";
  }
  return singleLine.slice(0, MAX_ERROR_MESSAGE_LENGTH);
}

export interface SendRevealInviteJobDeps {
  env: Pick<Env, "APP_PUBLIC_URL">;
  queue: QueuePort;
  email: EmailPort;
  pubsub: PubSubPort;
  listsRepo: ListsRepositoryPort;
  participantsRepo: ParticipantsRepositoryPort;
  assignmentsRepo: AssignmentsRepositoryPort;
  revealTokenCrypto: RevealTokenCryptoPort;
}

async function finalizeAndBroadcastDelivery(
  deps: Pick<SendRevealInviteJobDeps, "assignmentsRepo" | "pubsub">,
  ctx: Pick<JobContext, "logger">,
  input: CompleteDeliveryInput,
  previousLastEmailSentAt: Date | null,
): Promise<boolean> {
  const updated = await deps.assignmentsRepo.completeDeliveryOptimistic(input);
  if (!updated) {
    ctx.logger.info(
      {
        listId: input.listId,
        participantId: input.participantId,
        deliveryVersion: input.deliveryVersion,
        attemptedStatus: input.status,
      },
      "Superseded reveal invite update ignored; skipping realtime broadcast",
    );
    return false;
  }

  const timestamp = input.status === "sent" ? input.sentAt : input.failedAt;
  const eventPayload: DeliveryUpdatedEventPayload = {
    v: 1,
    listId: input.listId,
    participantId: input.participantId,
    deliveryVersion: input.deliveryVersion,
    emailStatus: input.status,
    lastEmailSentAt: input.status === "sent"
      ? input.sentAt.toISOString()
      : previousLastEmailSentAt?.toISOString() ?? null,
    lastEmailError: input.status === "failed" ? input.error : null,
  };

  await deps.pubsub.publish(listRealtimeTopic(input.listId), {
    action: "delivery_updated",
    data: eventPayload,
    timestamp: timestamp.getTime(),
  });

  return true;
}

export function registerSendRevealInviteJob(deps: SendRevealInviteJobDeps): void {
  deps.queue.registerHandler(SEND_REVEAL_INVITE_JOB, async (payload, ctx) => {
    if (ctx.signal?.aborted) {
      throw new Error("Worker shutting down before email delivery started");
    }

    const list = await deps.listsRepo.findById(payload.listId);
    if (!list || list.status !== "drawn") {
      ctx.logger.info(
        { listId: payload.listId, participantId: payload.participantId },
        "Skipping reveal invite job because list is missing or no longer drawn",
      );
      return;
    }

    const assignment = await deps.assignmentsRepo.findByGiver(
      payload.listId,
      payload.participantId,
    );
    if (
      !assignment
      || (payload.assignmentId !== undefined && assignment.id !== payload.assignmentId)
      || assignment.deliveryVersion !== payload.deliveryVersion
      || assignment.emailStatus !== "pending"
    ) {
      ctx.logger.info(
        {
          listId: payload.listId,
          participantId: payload.participantId,
          expectedVersion: payload.deliveryVersion,
          currentVersion: assignment?.deliveryVersion,
          currentStatus: assignment?.emailStatus,
        },
        "Skipping superseded reveal invite job before send",
      );
      return;
    }

    const participant = await deps.participantsRepo.findById(
      payload.listId,
      payload.participantId,
    );
    if (!participant) {
      ctx.logger.info(
        { listId: payload.listId, participantId: payload.participantId },
        "Skipping reveal invite job because participant was removed",
      );
      return;
    }

    const plaintextToken = deps.revealTokenCrypto.decryptToken(assignment.revealTokenEncrypted);
    const revealUrl = buildRevealUrl(deps.env.APP_PUBLIC_URL, plaintextToken);
    const rendered = renderRevealInviteEmail({
      listName: list.name,
      giverName: participant.name,
      revealUrl,
      noticeType: payload.noticeType,
      exchangeDate: list.exchangeDate,
      budget: list.budget,
      description: list.description,
    });

    try {
      await deps.email.send(
        {
          to: participant.email,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
        },
        ctx.signal,
      );
    }
    catch (err) {
      if (ctx.signal?.aborted) {
        throw err;
      }

      const failedAt = new Date();
      const errorMessage = sanitizeEmailError(err);
      const updated = await finalizeAndBroadcastDelivery(
        deps,
        ctx,
        {
          ...(payload.assignmentId !== undefined ? { assignmentId: payload.assignmentId } : {}),
          listId: payload.listId,
          participantId: payload.participantId,
          deliveryVersion: payload.deliveryVersion,
          status: "failed",
          failedAt,
          error: errorMessage,
        },
        assignment.lastEmailSentAt,
      );

      if (updated) {
        ctx.logger.warn(
          {
            err,
            listId: payload.listId,
            participantId: payload.participantId,
            deliveryVersion: payload.deliveryVersion,
          },
          "Reveal invite delivery failed",
        );
        // Throw UnrecoverableError so adapter metrics accurately record `status="failed"`
        // without triggering blind retries after the assignment is marked failed.
        throw new UnrecoverableEmailDeliveryError(errorMessage, err);
      }
      return;
    }

    await finalizeAndBroadcastDelivery(
      deps,
      ctx,
      {
        ...(payload.assignmentId !== undefined ? { assignmentId: payload.assignmentId } : {}),
        listId: payload.listId,
        participantId: payload.participantId,
        deliveryVersion: payload.deliveryVersion,
        status: "sent",
        sentAt: new Date(),
      },
      assignment.lastEmailSentAt,
    );
  });
}
