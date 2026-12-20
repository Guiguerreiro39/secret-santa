import type { Context } from "hono";
import type {
  createListRoute,
  createParticipantRoute,
  deleteListRoute,
  deleteParticipantRoute,
  getListRoute,
  lockListRoute,
  unlockListRoute,
  updateListRoute,
  updateParticipantRoute,
} from "./lists.routes";
import type { ParticipantResponse, SecretSantaListResponse } from "./lists.schema";
import type { ListsRepositoryPort, SecretSantaListRecord } from "@/core/ports/lists-repository";
import type { OrganizerAuthPort } from "@/core/ports/organizer-auth";
import type {
  ParticipantRecord,
  ParticipantsRepositoryPort,
} from "@/core/ports/participants-repository";
import type { RateLimiterPort } from "@/core/ports/rate-limit";
import type { AppBindings, AppRouteHandler } from "@/core/types";
import type { Env } from "@/env";

import {
  clearOrganizerSessionCookie,
  readOrganizerSessionToken,
  setOrganizerSessionCookie,
} from "@/core/auth";
import { NotFoundError, UnauthorizedError } from "@/core/errors";
import { createParticipantsService } from "./participants.service";

export interface ListsModuleDeps {
  env: Pick<Env, "NODE_ENV" | "RATE_LIMIT_ENABLED" | "TRUST_PROXY">;
  organizerAuth: OrganizerAuthPort;
  listsRepo: ListsRepositoryPort;
  participantsRepo: ParticipantsRepositoryPort;
  rateLimiter: RateLimiterPort;
}

function normalizeOptionalText(value: string | null | undefined): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toPublicParticipant(record: ParticipantRecord): ParticipantResponse {
  return {
    id: record.id,
    listId: record.listId,
    name: record.name,
    email: record.email,
    giftHint: record.giftHint,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toPublicList(
  record: SecretSantaListRecord,
  participants: readonly ParticipantRecord[],
): SecretSantaListResponse {
  return {
    id: record.id,
    name: record.name,
    exchangeDate: record.exchangeDate,
    budget: record.budget,
    description: record.description,
    status: record.status,
    participants: participants.map(toPublicParticipant),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export function createListsHandlers(deps: ListsModuleDeps) {
  const isProduction = deps.env.NODE_ENV === "production";
  const participantsService = createParticipantsService(deps.participantsRepo);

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

    return c.json(toPublicList(created, []), 201);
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

    const participants = await participantsService.listForList(list.id);

    grantListSession(c, list.id);
    c.header("Cache-Control", "private, no-store");

    return c.json(toPublicList(list, participants), 200);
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
    const participants = await participantsService.listForList(list.id);

    c.header("Cache-Control", "private, no-store");
    return c.json(toPublicList(list, participants), 200);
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

    const participants = await participantsService.listForList(updated.id);

    c.header("Cache-Control", "private, no-store");
    return c.json(toPublicList(updated, participants), 200);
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
    return c.json(toPublicParticipant(created), 201);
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
    return c.json(toPublicParticipant(updated), 200);
  };

  const deleteParticipant: AppRouteHandler<typeof deleteParticipantRoute> = async (c) => {
    const { id, participantId } = c.req.valid("param");
    const list = await requireResolvedList(c, id);

    await participantsService.removeParticipant(list, participantId);

    c.header("Cache-Control", "private, no-store");
    return c.body(null, 204);
  };

  return {
    createList,
    unlockList,
    lockList,
    getList,
    updateList,
    deleteList,
    createParticipant,
    updateParticipant,
    deleteParticipant,
  };
}
