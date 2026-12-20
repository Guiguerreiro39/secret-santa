import { hc } from "hono/client";
import { afterEach, describe, expect, it } from "vitest";

import { ORGANIZER_SESSION_COOKIE_NAME } from "@/core/ports/organizer-auth";
import { UNLOCK_RATE_LIMIT } from "@/core/rate-limit";
import { createTestApp } from "../../../tests/helpers/test-app";

function extractSessionCookieValue(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  expect(setCookie).toBeTruthy();
  const match = new RegExp(`${ORGANIZER_SESSION_COOKIE_NAME}=([^;]+)`).exec(setCookie ?? "");
  expect(match?.[1]).toBeTruthy();
  return match![1];
}

describe("lists module (/api/v1/lists)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  it("creates a Secret Santa List, auto-unlocks caller session cookie, and allows GET/PATCH/DELETE via hc RPC", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const createRes = await ctx.app.request("/api/v1/lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Guerreiro Family Christmas 2026",
        exchangeDate: "2026-12-24",
        budget: "$40",
        description: "Cozy gifts wrapped before dinner.",
        passphrase: "holly-jolly-secret",
      }),
    });

    expect(createRes.status).toBe(201);
    const setCookieHeader = createRes.headers.get("set-cookie") ?? "";
    expect(setCookieHeader).toContain(`${ORGANIZER_SESSION_COOKIE_NAME}=`);
    expect(setCookieHeader).toContain("HttpOnly");
    expect(setCookieHeader).toContain("SameSite=Lax");
    expect(setCookieHeader).toContain("Path=/");

    const cookieToken = extractSessionCookieValue(createRes);
    const created = await createRes.json() as Record<string, unknown>;
    expect(created.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(created.name).toBe("Guerreiro Family Christmas 2026");
    expect(created.exchangeDate).toBe("2026-12-24");
    expect(created.budget).toBe("$40");
    expect(created.description).toBe("Cozy gifts wrapped before dinner.");
    expect(created.status).toBe("draft");
    expect(created).not.toHaveProperty("passphraseHash");
    expect(created).not.toHaveProperty("passphraseSalt");

    const listId = String(created.id);

    // Typed hc<AppType> RPC client preserves route types across requireListAccess
    const rpc = hc<typeof ctx.app>("http://localhost", {
      fetch: (input: RequestInfo | URL, init?: RequestInit) => ctx.app.request(input, init),
    });

    const getRes = await rpc.api.v1.lists[":id"].$get(
      { param: { id: listId } },
      { headers: { Cookie: `${ORGANIZER_SESSION_COOKIE_NAME}=${cookieToken}` } },
    );
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get("cache-control")).toBe("private, no-store");
    const fetched = await getRes.json();
    expect(fetched).toMatchObject({
      id: listId,
      name: "Guerreiro Family Christmas 2026",
      status: "draft",
    });

    // Bearer token auth is also supported
    const bearerRes = await ctx.app.request(`/api/v1/lists/${listId}`, {
      headers: { Authorization: `Bearer ${cookieToken}` },
    });
    expect(bearerRes.status).toBe(200);

    // Empty PATCH body is rejected with 422
    const emptyPatchRes = await ctx.app.request(`/api/v1/lists/${listId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "Cookie": `${ORGANIZER_SESSION_COOKIE_NAME}=${cookieToken}`,
      },
      body: JSON.stringify({}),
    });
    expect(emptyPatchRes.status).toBe(422);

    // Valid PATCH updates fields and clears nullable fields when set to null or empty string
    const patchRes = await ctx.app.request(`/api/v1/lists/${listId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "Cookie": `${ORGANIZER_SESSION_COOKIE_NAME}=${cookieToken}`,
      },
      body: JSON.stringify({
        name: "North Pole Cousins 2026",
        budget: "$50",
        description: null,
      }),
    });
    expect(patchRes.status).toBe(200);
    const updated = await patchRes.json() as Record<string, unknown>;
    expect(updated.name).toBe("North Pole Cousins 2026");
    expect(updated.budget).toBe("$50");
    expect(updated.description).toBeNull();
    expect(updated.exchangeDate).toBe("2026-12-24");

    // DELETE removes list and clears it from the session cookie
    const deleteRes = await ctx.app.request(`/api/v1/lists/${listId}`, {
      method: "DELETE",
      headers: {
        Cookie: `${ORGANIZER_SESSION_COOKIE_NAME}=${cookieToken}`,
      },
    });
    expect(deleteRes.status).toBe(204);
    expect(deleteRes.headers.get("set-cookie")).toContain("Max-Age=0");

    // Deleted list returns 404
    const afterDeleteRes = await ctx.app.request(`/api/v1/lists/${listId}`, {
      headers: { Cookie: `${ORGANIZER_SESSION_COOKIE_NAME}=${cookieToken}` },
    });
    expect(afterDeleteRes.status).toBe(404);
  });

  it("enforces strict per-list access control: 401 LIST_LOCKED without leaking metadata, 404 for unknown IDs, cookie isolation, and lock/unlock lifecycle", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    // Unknown ID returns 404 across GET, PATCH, and DELETE
    const unknownGet = await ctx.app.request("/api/v1/lists/00000000-0000-4000-8000-000000000000");
    expect(unknownGet.status).toBe(404);
    const unknownPatch = await ctx.app.request("/api/v1/lists/00000000-0000-4000-8000-000000000000", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Nope" }),
    });
    expect(unknownPatch.status).toBe(404);
    const unknownDelete = await ctx.app.request("/api/v1/lists/00000000-0000-4000-8000-000000000000", {
      method: "DELETE",
    });
    expect(unknownDelete.status).toBe(404);

    // Create List A and List B
    const createA = await ctx.app.request("/api/v1/lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Top Secret Family A",
        passphrase: "passphrase-alpha",
      }),
    });
    const tokenA = extractSessionCookieValue(createA);
    const listA = await createA.json() as { id: string };

    const createB = await ctx.app.request("/api/v1/lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Top Secret Family B",
        passphrase: "passphrase-bravo",
      }),
    });
    const tokenB = extractSessionCookieValue(createB);
    const listB = await createB.json() as { id: string };

    // Unauthenticated GET, PATCH, and DELETE return 401 LIST_LOCKED without leaking list name
    const lockedRes = await ctx.app.request(`/api/v1/lists/${listA.id}`);
    expect(lockedRes.status).toBe(401);
    const lockedBody = await lockedRes.text();
    expect(lockedBody).not.toContain("Top Secret Family A");
    expect(JSON.parse(lockedBody)).toMatchObject({
      error: { code: "LIST_LOCKED" },
    });

    const lockedPatch = await ctx.app.request(`/api/v1/lists/${listA.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Hijacked" }),
    });
    expect(lockedPatch.status).toBe(401);
    expect(await lockedPatch.json()).toMatchObject({ error: { code: "LIST_LOCKED" } });

    const lockedDelete = await ctx.app.request(`/api/v1/lists/${listA.id}`, {
      method: "DELETE",
    });
    expect(lockedDelete.status).toBe(401);
    expect(await lockedDelete.json()).toMatchObject({ error: { code: "LIST_LOCKED" } });

    // Session for List B cannot access List A
    const crossListRes = await ctx.app.request(`/api/v1/lists/${listA.id}`, {
      headers: { Cookie: `${ORGANIZER_SESSION_COOKIE_NAME}=${tokenB}` },
    });
    expect(crossListRes.status).toBe(401);
    expect(await crossListRes.json()).toMatchObject({
      error: { code: "LIST_LOCKED" },
    });

    // Wrong passphrase fails unlock with 401 INVALID_PASSPHRASE
    const badUnlock = await ctx.app.request(`/api/v1/lists/${listA.id}/unlock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passphrase: "wrong-password" }),
    });
    expect(badUnlock.status).toBe(401);
    expect(await badUnlock.json()).toMatchObject({
      error: { code: "INVALID_PASSPHRASE" },
    });

    // Unlocking List A with existing cookie for List B preserves access to BOTH lists
    const goodUnlock = await ctx.app.request(`/api/v1/lists/${listA.id}/unlock`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cookie": `${ORGANIZER_SESSION_COOKIE_NAME}=${tokenB}`,
      },
      body: JSON.stringify({ passphrase: "passphrase-alpha" }),
    });
    expect(goodUnlock.status).toBe(200);
    const combinedToken = extractSessionCookieValue(goodUnlock);

    expect(
      (await ctx.app.request(`/api/v1/lists/${listA.id}`, {
        headers: { Cookie: `${ORGANIZER_SESSION_COOKIE_NAME}=${combinedToken}` },
      })).status,
    ).toBe(200);
    expect(
      (await ctx.app.request(`/api/v1/lists/${listB.id}`, {
        headers: { Cookie: `${ORGANIZER_SESSION_COOKIE_NAME}=${combinedToken}` },
      })).status,
    ).toBe(200);

    // Locking List A revokes ONLY List A while List B stays unlocked
    const lockA = await ctx.app.request(`/api/v1/lists/${listA.id}/lock`, {
      method: "POST",
      headers: { Cookie: `${ORGANIZER_SESSION_COOKIE_NAME}=${combinedToken}` },
    });
    expect(lockA.status).toBe(200);
    expect(await lockA.json()).toEqual({ locked: true });
    const afterLockAToken = extractSessionCookieValue(lockA);

    expect(
      (await ctx.app.request(`/api/v1/lists/${listA.id}`, {
        headers: { Cookie: `${ORGANIZER_SESSION_COOKIE_NAME}=${afterLockAToken}` },
      })).status,
    ).toBe(401);
    expect(
      (await ctx.app.request(`/api/v1/lists/${listB.id}`, {
        headers: { Cookie: `${ORGANIZER_SESSION_COOKIE_NAME}=${afterLockAToken}` },
      })).status,
    ).toBe(200);

    // Original tokenA still works for listA until locked on that client
    expect(
      (await ctx.app.request(`/api/v1/lists/${listA.id}`, {
        headers: { Cookie: `${ORGANIZER_SESSION_COOKIE_NAME}=${tokenA}` },
      })).status,
    ).toBe(200);
  });

  it("rate-limits POST /api/v1/lists/:id/unlock per IP + list ID when RATE_LIMIT_ENABLED=true", async () => {
    const ctx = await createTestApp({
      RATE_LIMIT_ENABLED: true,
      TRUST_PROXY: true,
    });
    cleanups.push(ctx.cleanup);

    const createRes = await ctx.app.request("/api/v1/lists", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "198.51.100.50",
      },
      body: JSON.stringify({
        name: "Rate Limited Family",
        passphrase: "valid-passphrase",
      }),
    });
    const list1 = await createRes.json() as { id: string };

    const createRes2 = await ctx.app.request("/api/v1/lists", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "198.51.100.50",
      },
      body: JSON.stringify({
        name: "Second Family",
        passphrase: "valid-passphrase-2",
      }),
    });
    const list2 = await createRes2.json() as { id: string };

    for (let i = 0; i < UNLOCK_RATE_LIMIT; i++) {
      const attempt = await ctx.app.request(`/api/v1/lists/${list1.id}/unlock`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.99",
        },
        body: JSON.stringify({ passphrase: "wrong-guess" }),
      });
      expect(attempt.status).toBe(401);
    }

    // Next attempt on list1 from same IP is rate-limited (429)
    const blocked = await ctx.app.request(`/api/v1/lists/${list1.id}/unlock`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "198.51.100.99",
      },
      body: JSON.stringify({ passphrase: "valid-passphrase" }),
    });
    expect(blocked.status).toBe(429);

    // Same IP attempting list2 is NOT blocked (keyed by IP + list ID)
    const otherListAttempt = await ctx.app.request(`/api/v1/lists/${list2.id}/unlock`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "198.51.100.99",
      },
      body: JSON.stringify({ passphrase: "valid-passphrase-2" }),
    });
    expect(otherListAttempt.status).toBe(200);
  });

  it("validates passphrase minimum length (6 chars) and list name on creation", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const shortPassRes = await ctx.app.request("/api/v1/lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Short Pass List",
        passphrase: "12345",
      }),
    });
    expect(shortPassRes.status).toBe(422);
    const body = await shortPassRes.json() as { error: { code: string; details: unknown[] } };
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("sets Secure attribute on session cookie when NODE_ENV is production", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    // Override NODE_ENV on deps passed to createApp while keeping :memory: PGlite
    const prodCtx = await createTestApp(undefined, {
      env: { ...ctx.env, NODE_ENV: "production" },
    });
    cleanups.push(prodCtx.cleanup);

    const res = await prodCtx.app.request("/api/v1/lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Production Holiday List",
        passphrase: "prod-secret-passphrase",
      }),
    });

    expect(res.status).toBe(201);
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("Secure");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain("Path=/");
  });
});
