import type { Context, MiddlewareHandler } from "hono";

import type { ListsRepositoryPort } from "@/core/ports/lists-repository";
import type { OrganizerAuthPort } from "@/core/ports/organizer-auth";
import type { AppBindings } from "@/core/types";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";

import { NotFoundError, UnauthorizedError } from "@/core/errors";
import {
  ORGANIZER_SESSION_COOKIE_NAME,
  ORGANIZER_SESSION_TTL_SECONDS,
} from "@/core/ports/organizer-auth";

const BEARER_PREFIX = /^Bearer\s+(\S+)$/i;

export function readOrganizerSessionToken(c: Context<AppBindings>): string | undefined {
  const authHeader = c.req.header("authorization")?.trim();
  if (authHeader) {
    const match = BEARER_PREFIX.exec(authHeader);
    if (match?.[1]) {
      return match[1];
    }
    return undefined;
  }

  return getCookie(c, ORGANIZER_SESSION_COOKIE_NAME);
}

export function setOrganizerSessionCookie(
  c: Context<AppBindings>,
  token: string,
  isProduction: boolean,
): void {
  setCookie(c, ORGANIZER_SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    secure: isProduction,
    maxAge: ORGANIZER_SESSION_TTL_SECONDS,
  });
}

export function clearOrganizerSessionCookie(
  c: Context<AppBindings>,
  isProduction: boolean,
): void {
  deleteCookie(c, ORGANIZER_SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    secure: isProduction,
  });
}

export interface RequireListAccessDeps {
  organizerAuth: OrganizerAuthPort;
  listsRepo: ListsRepositoryPort;
}

export function requireListAccess(deps: RequireListAccessDeps): MiddlewareHandler<AppBindings> {
  return async (c, next) => {
    const listId = c.req.param("id");
    if (!listId) {
      throw new NotFoundError("Secret Santa List not found");
    }

    const list = await deps.listsRepo.findById(listId);
    if (!list) {
      throw new NotFoundError("Secret Santa List not found");
    }

    const token = readOrganizerSessionToken(c);
    if (!deps.organizerAuth.hasListAccess(token, list.id)) {
      throw new UnauthorizedError("List is locked. Enter the List Passphrase to unlock.", {
        code: "LIST_LOCKED",
      });
    }

    c.set("secretSantaList", list);
    await next();
  };
}
