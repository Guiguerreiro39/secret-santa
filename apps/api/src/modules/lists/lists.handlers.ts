import type { Context } from "hono";
import type {
  createListRoute,
  createParticipantRoute,
  deleteListRoute,
  deleteParticipantRoute,
  drawListRoute,
  getListRoute,
  getParticipantRevealLinkRoute,
  lockListRoute,
  resendListEmailsRoute,
  resendParticipantEmailRoute,
  unlockListRoute,
  updateListRoute,
  updateParticipantRoute,
} from "./lists.routes";
import type {
  ParticipantAssignmentSummary,
  ParticipantResponse,
  SecretSantaListResponse,
} from "./lists.schema";
import type {
  AssignmentRecord,
  AssignmentsRepositoryPort,
} from "@/core/ports/assignments-repository";
import type { ListsRepositoryPort, SecretSantaListRecord } from "@/core/ports/lists-repository";
import type { OrganizerAuthPort } from "@/core/ports/organizer-auth";
import type {
  ParticipantRecord,
  ParticipantsRepositoryPort,
} from "@/core/ports/participants-repository";
import type { QueuePort } from "@/core/ports/queue";
import type { RateLimiterPort } from "@/core/ports/rate-limit";
import type { RevealTokenCryptoPort } from "@/core/ports/reveal-token-crypto";
import type { AppBindings, AppRouteHandler } from "@/core/types";
import type { Env } from "@/env";

import {
  clearOrganizerSessionCookie,
  readOrganizerSessionToken,
  setOrganizerSessionCookie,
} from "@/core/auth";
import { buildRevealUrl } from "@/core/email/templates";
import {
  ConflictError,
  NotFoundError,
  RateLimitError,
  UnauthorizedError,
} from "@/core/errors";
import { drawCycle } from "./cycle-engine";
import { createParticipantsService, normalizeOptionalText } from "./participants.service";
import { SEND_REVEAL_INVITE_JOB } from "./send-reveal-invite.job";

export const RESEND_COOLDOWN_MS = 30_000;

export interface ListsModuleDeps {
  env: Pick<Env, "NODE_ENV" | "APP_PUBLIC_URL" | "RATE_LIMIT_ENABLED" | "TRUST_PROXY">;
  organizerAuth: OrganizerAuthPort;
  revealTokenCrypto: RevealTokenCryptoPort;
  listsRepo: ListsRepositoryPort;
  participantsRepo: ParticipantsRepositoryPort;
  assignmentsRepo: AssignmentsRepositoryPort;
  rateLimiter: RateLimiterPort;
  queue: QueuePort;
}

function toAssignmentSummary(
  assignment: AssignmentRecord,
  participantNamesById: ReadonlyMap<string, string>,
): ParticipantAssignmentSummary {
  return {
    recipientId: assignment.recipientId,
    recipientName: participantNamesById.get(assignment.recipientId) ?? "Unknown",
    emailStatus: assignment.emailStatus,
    lastEmailSentAt: assignment.lastEmailSentAt?.toISOString() ?? null,
    lastEmailError: assignment.lastEmailError,
    revealedAt: assignment.revealedAt?.toISOString() ?? null,
  };
}

function toPublicParticipant(
  record: ParticipantRecord,
  assignment: ParticipantAssignmentSummary | null = null,
): ParticipantResponse {
  return {
    id: record.id,
    listId: record.listId,
    name: record.name,
    email: record.email,
    giftHint: record.giftHint,
    assignment,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toPublicList(
  record: SecretSantaListRecord,
  participants: readonly ParticipantRecord[],
  assignments: readonly AssignmentRecord[] = [],
): SecretSantaListResponse {
  const namesById = new Map<string, string>(participants.map(p => [p.id, p.name]));
  const assignmentsByGiver = new Map<string, AssignmentRecord>(
    assignments.map(a => [a.giverId, a]),
  );

  return {
    id: record.id,
    name: record.name,
    exchangeDate: record.exchangeDate,
    budget: record.budget,
    description: record.description,
    status: record.status,
    participants: participants.map((participant) => {
      const assignment = record.status === "drawn"
        ? assignmentsByGiver.get(participant.id)
        : undefined;
      return toPublicParticipant(
        participant,
        assignment ? toAssignmentSummary(assignment, namesById) : null,
      );
    }),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export function createListsHandlers(deps: ListsModuleDeps) {
  const isProduction = deps.env.NODE_ENV === "production";
  const participantsService = createParticipantsService(deps.participantsRepo);

  const loadListSnapshot = async (list: SecretSantaListRecord): Promise<SecretSantaListResponse> => {
    const participants = await participantsService.listForList(list.id);
    const assignments = list.status === "drawn"
      ? await deps.assignmentsRepo.listByListId(list.id)
      : [];
    return toPublicList(list, participants, assignments);
  };

  const requireResolvedList = async (c: Context<AppBindings>, id: string) => {
    const list = c.get("secretSantaList") ?? (await deps.listsRepo.findById(id));
    if (!list) {
      throw new NotFoundError("Secret Santa List not found");
    }
    return list;
  };

  const grantListSession = (c: Context<AppBindings>, listId: string) => {
    const currentToken = readOrganizerSessionToken(c);
    const { token } = deps.organizerAuth.unlockList(currentToken, listId);
    setOrganizerSessionCookie(c, token, isProduction);
  };

  const revokeListSession = (c: Context<AppBindings>, listId: string) => {
    const currentToken = readOrganizerSessionToken(c);
    const { token } = deps.organizerAuth.lockList(currentToken, listId);
    if (token) {
      setOrganizerSessionCookie(c, token, isProduction);
    }
    else {
      clearOrganizerSessionCookie(c, isProduction);
    }
  };

  const createList: AppRouteHandler<typeof createListRoute> = async (c) => {
    const body = c.req.valid("json");
    const { hash, salt } = await deps.organizerAuth.hashPassphrase(body.passphrase);

    const created = await deps.listsRepo.create({
      name: body.name,
      exchangeDate: normalizeOptionalText(body.exchangeDate) ?? null,
      budget: normalizeOptionalText(body.budget) ?? null,
      description: normalizeOptionalText(body.description) ?? null,
      passphraseHash: hash,
      passphraseSalt: salt,
    });

    grantListSession(c, created.id);
    c.header("Cache-Control", "private, no-store");

    return c.json(toPublicList(created, [], []), 201);
  };

  const unlockList: AppRouteHandler<typeof unlockListRoute> = async (c) => {
    const { id } = c.req.valid("param");
    const { passphrase } = c.req.valid("json");

    const list = await deps.listsRepo.findById(id);
    if (!list) {
      throw new NotFoundError("Secret Santa List not found");
    }

    const valid = await deps.organizerAuth.verifyPassphrase(
      passphrase,
      list.passphraseHash,
      list.passphraseSalt,
    );
    if (!valid) {
      throw new UnauthorizedError("Incorrect List Passphrase. Please try again.", {
        code: "INVALID_PASSPHRASE",
      });
    }

    const snapshot = await loadListSnapshot(list);

    grantListSession(c, list.id);
    c.header("Cache-Control", "private, no-store");

    return c.json(snapshot, 200);
  };

  const lockList: AppRouteHandler<typeof lockListRoute> = (c) => {
    const { id } = c.req.valid("param");
    revokeListSession(c, id);

    c.header("Cache-Control", "private, no-store");
    return c.json({ locked: true as const }, 200);
  };

  const getList: AppRouteHandler<typeof getListRoute> = async (c) => {
    const { id } = c.req.valid("param");
    const list = await requireResolvedList(c, id);
    const snapshot = await loadListSnapshot(list);

    c.header("Cache-Control", "private, no-store");
    return c.json(snapshot, 200);
  };

  const updateList: AppRouteHandler<typeof updateListRoute> = async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");

    const updated = await deps.listsRepo.update(id, {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.exchangeDate !== undefined
        ? { exchangeDate: normalizeOptionalText(body.exchangeDate) ?? null }
        : {}),
      ...(body.budget !== undefined
        ? { budget: normalizeOptionalText(body.budget) ?? null }
        : {}),
      ...(body.description !== undefined
        ? { description: normalizeOptionalText(body.description) ?? null }
        : {}),
    });

    if (!updated) {
      throw new NotFoundError("Secret Santa List not found");
    }

    const snapshot = await loadListSnapshot(updated);

    c.header("Cache-Control", "private, no-store");
    return c.json(snapshot, 200);
  };

  const deleteList: AppRouteHandler<typeof deleteListRoute> = async (c) => {
    const { id } = c.req.valid("param");
    const deleted = await deps.listsRepo.delete(id);
    if (!deleted) {
      throw new NotFoundError("Secret Santa List not found");
    }

    revokeListSession(c, id);

    c.header("Cache-Control", "private, no-store");
    return c.body(null, 204);
  };

  const enqueueRevealInvites = async (
    listId: string,
    targets: ReadonlyArray<Pick<AssignmentRecord, "giverId" | "deliveryVersion">>,
    noticeType: "initial" | "updated",
  ): Promise<void> => {
    for (let i = 0; i < targets.length; i++) {
      const assignment = targets[i]!;
      try {
        await deps.queue.enqueue(SEND_REVEAL_INVITE_JOB, {
          listId,
          participantId: assignment.giverId,
          deliveryVersion: assignment.deliveryVersion,
          noticeType,
        });
      }
      catch (err) {
        // Compensate pending rows that were not enqueued so they never remain stuck in `pending`.
        const failedAt = new Date();
        for (let j = i; j < targets.length; j++) {
          const stranded = targets[j]!;
          await deps.assignmentsRepo.completeDeliveryOptimistic({
            listId,
            participantId: stranded.giverId,
            deliveryVersion: stranded.deliveryVersion,
            status: "failed",
            failedAt,
            error: "Could not enqueue invite email for delivery. Try resending.",
          }).catch(() => {});
        }
        throw err;
      }
    }
  };

  const drawList: AppRouteHandler<typeof drawListRoute> = async (c) => {
    const { id } = c.req.valid("param");
    const list = await requireResolvedList(c, id);

    if (list.status !== "draft") {
      throw new ConflictError("This Secret Santa List has already been drawn.", {
        code: "LIST_ALREADY_DRAWN",
      });
    }

    const result = await deps.assignmentsRepo.drawList({
      listId: list.id,
      buildAssignments: (roster) => {
        const edges = drawCycle(roster.map(p => p.id));
        return edges.map((edge) => {
          const generated = deps.revealTokenCrypto.generateToken();
          return {
            giverId: edge.giverId,
            recipientId: edge.recipientId,
            revealTokenHash: generated.tokenHash,
            revealTokenEncrypted: generated.tokenEncrypted,
          };
        });
      },
    });

    await enqueueRevealInvites(result.list.id, result.assignments, "initial");

    c.header("Cache-Control", "private, no-store");
    return c.json(toPublicList(result.list, result.participants, result.assignments), 200);
  };

  const resendListEmails: AppRouteHandler<typeof resendListEmailsRoute> = async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const list = await requireResolvedList(c, id);

    const prepared = await deps.assignmentsRepo.prepareBulkResend({
      listId: list.id,
      scope: body.scope,
      now: new Date(),
      cooldownMs: RESEND_COOLDOWN_MS,
    });

    await enqueueRevealInvites(list.id, prepared.queued, "initial");

    c.header("Cache-Control", "private, no-store");
    return c.json(
      {
        queuedCount: prepared.queued.length,
        skippedCooldownCount: prepared.skippedCooldownCount,
      },
      200,
    );
  };

  const createParticipant: AppRouteHandler<typeof createParticipantRoute> = async (c) => {
    const { id } = c.req.valid("param");
    const body = c.req.valid("json");
    const list = await requireResolvedList(c, id);

    const created = await participantsService.addParticipant(list, {
      name: body.name,
      email: body.email,
      ...(body.giftHint !== undefined ? { giftHint: body.giftHint } : {}),
    });

    c.header("Cache-Control", "private, no-store");
    return c.json(toPublicParticipant(created, null), 201);
  };

  const updateParticipant: AppRouteHandler<typeof updateParticipantRoute> = async (c) => {
    const { id, participantId } = c.req.valid("param");
    const body = c.req.valid("json");
    const list = await requireResolvedList(c, id);

    const updated = await participantsService.updateParticipant(list, participantId, {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.email !== undefined ? { email: body.email } : {}),
      ...(body.giftHint !== undefined ? { giftHint: body.giftHint } : {}),
    });

    c.header("Cache-Control", "private, no-store");
    return c.json(toPublicParticipant(updated, null), 200);
  };

  const deleteParticipant: AppRouteHandler<typeof deleteParticipantRoute> = async (c) => {
    const { id, participantId } = c.req.valid("param");
    const list = await requireResolvedList(c, id);

    await participantsService.removeParticipant(list, participantId);

    c.header("Cache-Control", "private, no-store");
    return c.body(null, 204);
  };

  const resendParticipantEmail: AppRouteHandler<typeof resendParticipantEmailRoute> = async (c) => {
    const { id, participantId } = c.req.valid("param");
    const list = await requireResolvedList(c, id);

    const prepared = await deps.assignmentsRepo.prepareParticipantResend({
      listId: list.id,
      participantId,
      now: new Date(),
      cooldownMs: RESEND_COOLDOWN_MS,
    });

    if (prepared.status === "cooldown") {
      c.header("Retry-After", String(prepared.retryAfterSeconds));
      c.header("Cache-Control", "private, no-store");
      throw new RateLimitError(
        `Please wait ${prepared.retryAfterSeconds}s before resending this invite email.`,
        {
          code: "RESEND_COOLDOWN",
          details: { retryAfterSeconds: prepared.retryAfterSeconds },
        },
      );
    }

    await enqueueRevealInvites(list.id, [prepared.assignment], "initial");

    const participants = await participantsService.listForList(list.id);
    const participant = participants.find(p => p.id === participantId);
    if (!participant) {
      throw new NotFoundError("Participant not found on this Secret Santa List");
    }

    const namesById = new Map<string, string>(participants.map(p => [p.id, p.name]));

    c.header("Cache-Control", "private, no-store");
    return c.json(
      toPublicParticipant(participant, toAssignmentSummary(prepared.assignment, namesById)),
      200,
    );
  };

  const getParticipantRevealLink: AppRouteHandler<typeof getParticipantRevealLinkRoute> = async (c) => {
    const { id, participantId } = c.req.valid("param");
    const list = await requireResolvedList(c, id);

    if (list.status !== "drawn") {
      throw new ConflictError("Run the Secret Santa draw before copying a Reveal Link.", {
        code: "LIST_NOT_DRAWN",
      });
    }

    const assignment = await deps.assignmentsRepo.findByGiver(list.id, participantId);
    if (!assignment) {
      throw new NotFoundError("Participant assignment not found on this Secret Santa List");
    }

    const plaintextToken = deps.revealTokenCrypto.decryptToken(assignment.revealTokenEncrypted);
    const revealUrl = buildRevealUrl(deps.env.APP_PUBLIC_URL, plaintextToken);

    c.header("Cache-Control", "private, no-store");
    return c.json({ revealUrl }, 200);
  };

  return {
    createList,
    unlockList,
    lockList,
    getList,
    updateList,
    deleteList,
    drawList,
    resendListEmails,
    createParticipant,
    updateParticipant,
    deleteParticipant,
    resendParticipantEmail,
    getParticipantRevealLink,
  };
}
