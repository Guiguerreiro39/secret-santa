import { hc } from "hono/client";
import { afterEach, describe, expect, it } from "vitest";

import { ORGANIZER_SESSION_COOKIE_NAME } from "@/core/ports/organizer-auth";
import { createTestApp } from "../../../tests/helpers/test-app";

function extractSessionCookieValue(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  expect(setCookie).toBeTruthy();
  const match = new RegExp(`${ORGANIZER_SESSION_COOKIE_NAME}=([^;]+)`).exec(setCookie ?? "");
  expect(match?.[1]).toBeTruthy();
  return match![1];
}

async function createUnlockedList(
  app: { request: (input: RequestInfo | URL, init?: RequestInit) => Response | Promise<Response> },
  name: string,
  passphrase: string,
) {
  const res = await app.request("/api/v1/lists", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, passphrase }),
  });
  expect(res.status).toBe(201);
  const token = extractSessionCookieValue(res);
  const list = await res.json() as { id: string; name: string; participants: unknown[] };
  return {
    list,
    token,
    cookieHeader: `${ORGANIZER_SESSION_COOKIE_NAME}=${token}`,
  };
}

describe("participants routes (/api/v1/lists/:id/participants)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  it("supports full Draft Participant CRUD, deterministic ordering, email normalization, and hc RPC inference", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader } = await createUnlockedList(
      ctx.app,
      "Guerreiro Family 2026",
      "snowy-morning-secret",
    );
    expect(list.participants).toEqual([]);

    const rpc = hc<typeof ctx.app>("http://localhost", {
      fetch: (input: RequestInfo | URL, init?: RequestInit) => ctx.app.request(input, init),
    });

    // Add first participant with mixed-case email & padded giftHint
    const addFirst = await rpc.api.v1.lists[":id"].participants.$post(
      {
        param: { id: list.id },
        json: {
          name: "  Clara Guerreiro  ",
          email: "  Clara.Santa@Example.COM ",
          giftHint: "  Wool socks & peppermint tea  ",
        },
      },
      { headers: { Cookie: cookieHeader } },
    );
    expect(addFirst.status).toBe(201);
    expect(addFirst.headers.get("cache-control")).toBe("private, no-store");
    if (addFirst.status !== 201) {
      throw new Error(`Expected 201, got ${addFirst.status}`);
    }
    const clara = await addFirst.json();
    expect(clara.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(clara.listId).toBe(list.id);
    expect(clara.name).toBe("Clara Guerreiro");
    expect(clara.email).toBe("clara.santa@example.com");
    expect(clara.giftHint).toBe("Wool socks & peppermint tea");

    // Add second participant with whitespace-only giftHint -> normalized to null
    const addSecond = await ctx.app.request(`/api/v1/lists/${list.id}/participants`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cookie": cookieHeader,
      },
      body: JSON.stringify({
        name: "Mateus",
        email: "mateus@example.com",
        giftHint: "   ",
      }),
    });
    expect(addSecond.status).toBe(201);
    const mateus = await addSecond.json() as { id: string; giftHint: string | null; createdAt: string };
    expect(mateus.giftHint).toBeNull();

    // Add third participant omitting giftHint
    const addThird = await ctx.app.request(`/api/v1/lists/${list.id}/participants`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cookie": cookieHeader,
      },
      body: JSON.stringify({
        name: "Sofia",
        email: "SOFIA@EXAMPLE.COM",
      }),
    });
    expect(addThird.status).toBe(201);
    const sofia = await addThird.json() as { id: string; email: string; giftHint: string | null; createdAt: string };
    expect(sofia.email).toBe("sofia@example.com");
    expect(sofia.giftHint).toBeNull();

    // GET /api/v1/lists/:id returns participants in deterministic (createdAt, id) order
    const getRes = await rpc.api.v1.lists[":id"].$get(
      { param: { id: list.id } },
      { headers: { Cookie: cookieHeader } },
    );
    expect(getRes.status).toBe(200);
    if (getRes.status !== 200) {
      throw new Error(`Expected 200, got ${getRes.status}`);
    }
    const fetchedList = await getRes.json();
    const expectedOrder = [
      { id: clara.id, email: clara.email, createdAt: clara.createdAt },
      { id: mateus.id, email: "mateus@example.com", createdAt: mateus.createdAt },
      { id: sofia.id, email: sofia.email, createdAt: sofia.createdAt },
    ].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    expect(fetchedList.participants.map(p => p.email)).toEqual(
      expectedOrder.map(p => p.email),
    );

    // Unlock and PATCH list details also preserve participants array
    const unlockRes = await ctx.app.request(`/api/v1/lists/${list.id}/unlock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passphrase: "snowy-morning-secret" }),
    });
    expect(unlockRes.status).toBe(200);
    const unlockedPayload = await unlockRes.json() as { participants: Array<{ email: string }> };
    expect(unlockedPayload.participants).toHaveLength(3);

    const patchListRes = await ctx.app.request(`/api/v1/lists/${list.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "Cookie": cookieHeader,
      },
      body: JSON.stringify({ budget: "$50" }),
    });
    expect(patchListRes.status).toBe(200);
    const patchedList = await patchListRes.json() as { participants: Array<{ email: string }> };
    expect(patchedList.participants).toHaveLength(3);

    // PATCH participant preserves omitted fields, normalizes email, and can clear giftHint
    const patchClara = await rpc.api.v1.lists[":id"].participants[":participantId"].$patch(
      {
        param: { id: list.id, participantId: clara.id },
        json: {
          name: "Clara G.",
          email: "  CLARA.NEW@Example.org ",
        },
      },
      { headers: { Cookie: cookieHeader } },
    );
    expect(patchClara.status).toBe(200);
    if (patchClara.status !== 200) {
      throw new Error(`Expected 200, got ${patchClara.status}`);
    }
    const updatedClara = await patchClara.json();
    expect(updatedClara.name).toBe("Clara G.");
    expect(updatedClara.email).toBe("clara.new@example.org");
    expect(updatedClara.giftHint).toBe("Wool socks & peppermint tea");

    const clearHint = await ctx.app.request(`/api/v1/lists/${list.id}/participants/${clara.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "Cookie": cookieHeader,
      },
      body: JSON.stringify({ giftHint: null }),
    });
    expect(clearHint.status).toBe(200);
    expect((await clearHint.json() as { giftHint: string | null }).giftHint).toBeNull();

    // DELETE participant returns 204 and removes from list
    const deleteRes = await rpc.api.v1.lists[":id"].participants[":participantId"].$delete(
      { param: { id: list.id, participantId: mateus.id } },
      { headers: { Cookie: cookieHeader } },
    );
    expect(deleteRes.status).toBe(204);

    const afterDelete = await ctx.app.request(`/api/v1/lists/${list.id}`, {
      headers: { Cookie: cookieHeader },
    });
    const listAfterDelete = await afterDelete.json() as { participants: Array<{ id: string }> };
    const remainingIds = expectedOrder
      .filter(p => p.id !== mateus.id)
      .map(p => p.id);
    expect(listAfterDelete.participants.map(p => p.id)).toEqual(remainingIds);
  });

  it("orders participants deterministically by (createdAt ASC, id ASC) even when timestamps tie, and fails closed on Drawn lists", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader } = await createUnlockedList(
      ctx.app,
      "Deterministic Tie List",
      "tie-breaker-passphrase",
    );

    // Insert 3 rows with identical created_at timestamps in reverse ID order to test the id tie-breaker
    const fixedTs = "2026-12-20T12:00:00.000Z";
    await ctx.container.client.query(
      `INSERT INTO participants (id, list_id, name, email, gift_hint, created_at, updated_at)
       VALUES
         ('00000000-0000-4000-8000-000000000003', $1, 'Third', 'third@example.com', NULL, $2, $2),
         ('00000000-0000-4000-8000-000000000001', $1, 'First', 'first@example.com', NULL, $2, $2),
         ('00000000-0000-4000-8000-000000000002', $1, 'Second', 'second@example.com', NULL, $2, $2)`,
      [list.id, fixedTs],
    );

    const getRes = await ctx.app.request(`/api/v1/lists/${list.id}`, {
      headers: { Cookie: cookieHeader },
    });
    expect(getRes.status).toBe(200);
    const fetched = await getRes.json() as { participants: Array<{ id: string }> };
    expect(fetched.participants.map(p => p.id)).toEqual([
      "00000000-0000-4000-8000-000000000001",
      "00000000-0000-4000-8000-000000000002",
      "00000000-0000-4000-8000-000000000003",
    ]);

    // Transition list to 'drawn' directly to verify Draft-only service seam fails closed with 409
    await ctx.container.client.query(
      "UPDATE secret_santa_lists SET status = 'drawn' WHERE id = $1",
      [list.id],
    );

    const drawnPost = await ctx.app.request(`/api/v1/lists/${list.id}/participants`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cookie": cookieHeader,
      },
      body: JSON.stringify({ name: "Latecomer", email: "late@example.com" }),
    });
    expect(drawnPost.status).toBe(409);
    expect(await drawnPost.json()).toMatchObject({
      error: { code: "LIST_ALREADY_DRAWN" },
    });

    const drawnPatch = await ctx.app.request(
      `/api/v1/lists/${list.id}/participants/00000000-0000-4000-8000-000000000001`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Cookie": cookieHeader,
        },
        body: JSON.stringify({ name: "Mutated" }),
      },
    );
    expect(drawnPatch.status).toBe(409);
    expect(await drawnPatch.json()).toMatchObject({
      error: { code: "LIST_ALREADY_DRAWN" },
    });

    const drawnDelete = await ctx.app.request(
      `/api/v1/lists/${list.id}/participants/00000000-0000-4000-8000-000000000001`,
      {
        method: "DELETE",
        headers: { Cookie: cookieHeader },
      },
    );
    expect(drawnDelete.status).toBe(409);
    expect(await drawnDelete.json()).toMatchObject({
      error: { code: "LIST_ALREADY_DRAWN" },
    });
  });

  it("rejects duplicate normalized emails within the same list (409 DUPLICATE_EMAIL), allows same email in another list, and rejects empty PATCH {} (422)", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const listA = await createUnlockedList(ctx.app, "Family A", "alpha-passphrase");
    const listB = await createUnlockedList(ctx.app, "Family B", "bravo-passphrase");

    const createAlice = await ctx.app.request(`/api/v1/lists/${listA.list.id}/participants`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cookie": listA.cookieHeader,
      },
      body: JSON.stringify({ name: "Alice", email: "alice@example.com" }),
    });
    expect(createAlice.status).toBe(201);
    const alice = await createAlice.json() as { id: string };

    const createBob = await ctx.app.request(`/api/v1/lists/${listA.list.id}/participants`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cookie": listA.cookieHeader,
      },
      body: JSON.stringify({ name: "Bob", email: "bob@example.com" }),
    });
    expect(createBob.status).toBe(201);
    const bob = await createBob.json() as { id: string };

    // Duplicate email (different casing & spaces) on same list -> 409 DUPLICATE_EMAIL
    const dupPost = await ctx.app.request(`/api/v1/lists/${listA.list.id}/participants`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cookie": listA.cookieHeader,
      },
      body: JSON.stringify({ name: "Alice Clone", email: "  ALICE@Example.com " }),
    });
    expect(dupPost.status).toBe(409);
    expect(await dupPost.json()).toMatchObject({
      error: { code: "DUPLICATE_EMAIL" },
    });

    // Updating Bob's email to Alice's email (different casing) -> 409 DUPLICATE_EMAIL
    const dupPatch = await ctx.app.request(
      `/api/v1/lists/${listA.list.id}/participants/${bob.id}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Cookie": listA.cookieHeader,
        },
        body: JSON.stringify({ email: "ALICE@example.com" }),
      },
    );
    expect(dupPatch.status).toBe(409);
    expect(await dupPatch.json()).toMatchObject({
      error: { code: "DUPLICATE_EMAIL" },
    });

    // Updating Alice with her own email (different casing) succeeds cleanly
    const selfPatch = await ctx.app.request(
      `/api/v1/lists/${listA.list.id}/participants/${alice.id}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Cookie": listA.cookieHeader,
        },
        body: JSON.stringify({ name: "Alice Updated", email: "ALICE@EXAMPLE.COM" }),
      },
    );
    expect(selfPatch.status).toBe(200);

    // Same email on List B is allowed
    const otherListPost = await ctx.app.request(`/api/v1/lists/${listB.list.id}/participants`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cookie": listB.cookieHeader,
      },
      body: JSON.stringify({ name: "Alice in B", email: "alice@example.com" }),
    });
    expect(otherListPost.status).toBe(201);

    // Empty PATCH {} returns 422 VALIDATION_ERROR
    const emptyPatch = await ctx.app.request(
      `/api/v1/lists/${listA.list.id}/participants/${alice.id}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Cookie": listA.cookieHeader,
        },
        body: JSON.stringify({}),
      },
    );
    expect(emptyPatch.status).toBe(422);
    expect(await emptyPatch.json()).toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });

    // Invalid email on POST returns 422 VALIDATION_ERROR
    const invalidEmailPost = await ctx.app.request(`/api/v1/lists/${listA.list.id}/participants`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cookie": listA.cookieHeader,
      },
      body: JSON.stringify({ name: "Bad Email", email: "not-an-email" }),
    });
    expect(invalidEmailPost.status).toBe(422);
    expect(await invalidEmailPost.json()).toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });
  });

  it("enforces requireListAccess and strict list-scoped participant ownership (401/404)", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const listA = await createUnlockedList(ctx.app, "Private List A", "secret-alpha-1");
    const listB = await createUnlockedList(ctx.app, "Private List B", "secret-bravo-2");

    const createBParticipant = await ctx.app.request(
      `/api/v1/lists/${listB.list.id}/participants`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Cookie": listB.cookieHeader,
        },
        body: JSON.stringify({ name: "Bravo Person", email: "bravo@example.com" }),
      },
    );
    expect(createBParticipant.status).toBe(201);
    const bravoParticipant = await createBParticipant.json() as { id: string };

    // Unauthenticated POST/PATCH/DELETE -> 401 LIST_LOCKED
    const unauthPost = await ctx.app.request(`/api/v1/lists/${listA.list.id}/participants`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Sneaky", email: "sneaky@example.com" }),
    });
    expect(unauthPost.status).toBe(401);
    expect(await unauthPost.json()).toMatchObject({ error: { code: "LIST_LOCKED" } });

    const unauthPatch = await ctx.app.request(
      `/api/v1/lists/${listB.list.id}/participants/${bravoParticipant.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Hijacked" }),
      },
    );
    expect(unauthPatch.status).toBe(401);
    expect(await unauthPatch.json()).toMatchObject({ error: { code: "LIST_LOCKED" } });

    const unauthDelete = await ctx.app.request(
      `/api/v1/lists/${listB.list.id}/participants/${bravoParticipant.id}`,
      { method: "DELETE" },
    );
    expect(unauthDelete.status).toBe(401);
    expect(await unauthDelete.json()).toMatchObject({ error: { code: "LIST_LOCKED" } });

    // Session for List B cannot mutate List A -> 401 LIST_LOCKED
    const wrongSessionPost = await ctx.app.request(`/api/v1/lists/${listA.list.id}/participants`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cookie": listB.cookieHeader,
      },
      body: JSON.stringify({ name: "Cross Session", email: "cross@example.com" }),
    });
    expect(wrongSessionPost.status).toBe(401);
    expect(await wrongSessionPost.json()).toMatchObject({ error: { code: "LIST_LOCKED" } });

    // Unknown list ID -> 404 NOT_FOUND
    const unknownListPost = await ctx.app.request(
      "/api/v1/lists/00000000-0000-4000-8000-000000000000/participants",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Cookie": listA.cookieHeader,
        },
        body: JSON.stringify({ name: "Nobody", email: "nobody@example.com" }),
      },
    );
    expect(unknownListPost.status).toBe(404);

    // Authorized for List A, but trying to PATCH or DELETE a participant belonging to List B -> 404
    const crossListPatch = await ctx.app.request(
      `/api/v1/lists/${listA.list.id}/participants/${bravoParticipant.id}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Cookie": listA.cookieHeader,
        },
        body: JSON.stringify({ name: "Cross List Tamper" }),
      },
    );
    expect(crossListPatch.status).toBe(404);

    const crossListDelete = await ctx.app.request(
      `/api/v1/lists/${listA.list.id}/participants/${bravoParticipant.id}`,
      {
        method: "DELETE",
        headers: { Cookie: listA.cookieHeader },
      },
    );
    expect(crossListDelete.status).toBe(404);

    // Deleting List B cascades and deletes Bravo's participant rows cleanly
    const deleteListB = await ctx.app.request(`/api/v1/lists/${listB.list.id}`, {
      method: "DELETE",
      headers: { Cookie: listB.cookieHeader },
    });
    expect(deleteListB.status).toBe(204);

    const remainingParticipants = await ctx.container.participantsRepo.listByListId(listB.list.id);
    expect(remainingParticipants).toEqual([]);
  });
});
