import type {
  createListRoute,
  deleteListRoute,
  getListRoute,
  lockListRoute,
  unlockListRoute,
  updateListRoute,
} from "./lists.routes";
import type { SecretSantaListResponse } from "./lists.schema";
import type { ListsRepositoryPort, SecretSantaListRecord } from "@/core/ports/lists-repository";
import type { OrganizerAuthPort } from "@/core/ports/organizer-auth";
import type { RateLimiterPort } from "@/core/ports/rate-limit";
import type { AppRouteHandler } from "@/core/types";
import type { Env } from "@/env";

import {
  clearOrganizerSessionCookie,
  readOrganizerSessionToken,
  setOrganizerSessionCookie,
} from "@/core/auth";
import { NotFoundError, UnauthorizedError } from "@/core/errors";

export interface ListsModuleDeps {
  env: Pick<Env, "NODE_ENV" | "RATE_LIMIT_ENABLED" | "TRUST_PROXY">;
  organizerAuth: OrganizerAuthPort;
  listsRepo: ListsRepositoryPort;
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

function toPublicList(record: SecretSantaListRecord): SecretSantaListResponse {
  return {
    id: record.id,
    name: record.name,
    exchangeDate: record.exchangeDate,
    budget: record.budget,
    description: record.description,
    status: record.status,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export function createListsHandlers(deps: ListsModuleDeps) {
  const isProduction = deps.env.NODE_ENV === "production";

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

    const currentToken = readOrganizerSessionToken(c);
    const { token } = deps.organizerAuth.unlockList(currentToken, created.id);
    setOrganizerSessionCookie(c, token, isProduction);
    c.header("Cache-Control", "private, no-store");

    return c.json(toPublicList(created), 201);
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

    const currentToken = readOrganizerSessionToken(c);
    const { token } = deps.organizerAuth.unlockList(currentToken, list.id);
    setOrganizerSessionCookie(c, token, isProduction);
    c.header("Cache-Control", "private, no-store");

    return c.json(toPublicList(list), 200);
  };

  const lockList: AppRouteHandler<typeof lockListRoute> = (c) => {
    const { id } = c.req.valid("param");
    const currentToken = readOrganizerSessionToken(c);
    const { token } = deps.organizerAuth.lockList(currentToken, id);

    if (token) {
      setOrganizerSessionCookie(c, token, isProduction);
    }
    else {
      clearOrganizerSessionCookie(c, isProduction);
    }

    c.header("Cache-Control", "private, no-store");
    return c.json({ locked: true as const }, 200);
  };

  const getList: AppRouteHandler<typeof getListRoute> = async (c) => {
    const { id } = c.req.valid("param");
    const list = c.get("secretSantaList") ?? (await deps.listsRepo.findById(id));
    if (!list) {
      throw new NotFoundError("Secret Santa List not found");
    }

    c.header("Cache-Control", "private, no-store");
    return c.json(toPublicList(list), 200);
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

    c.header("Cache-Control", "private, no-store");
    return c.json(toPublicList(updated), 200);
  };

  const deleteList: AppRouteHandler<typeof deleteListRoute> = async (c) => {
    const { id } = c.req.valid("param");
    const deleted = await deps.listsRepo.delete(id);
    if (!deleted) {
      throw new NotFoundError("Secret Santa List not found");
    }

    const currentToken = readOrganizerSessionToken(c);
    const { token } = deps.organizerAuth.lockList(currentToken, id);
    if (token) {
      setOrganizerSessionCookie(c, token, isProduction);
    }
    else {
      clearOrganizerSessionCookie(c, isProduction);
    }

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
  };
}
