import type { MemoryQueueAdapter } from "@/infra/queue";
import type { MemoryPubSubAdapter } from "@/infra/realtime";
import { afterEach, describe, expect, it } from "vitest";

import { ORGANIZER_SESSION_COOKIE_NAME } from "@/core/ports/organizer-auth";
import { listRealtimeTopic } from "@/core/realtime/topics";
import { createSseReader } from "../../../tests/helpers/sse";
import { createTestApp } from "../../../tests/helpers/test-app";

function extractSessionCookieValue(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  expect(setCookie).toBeTruthy();
  const match = new RegExp(`${ORGANIZER_SESSION_COOKIE_NAME}=([^;]+)`).exec(setCookie ?? "");
  expect(match?.[1]).toBeTruthy();
  return match![1];
}

function extractTokenFromRevealUrl(revealUrl: string): string {
  const parts = revealUrl.split("/reveal/");
  expect(parts).toHaveLength(2);
  return parts[1]!;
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
  const cookieHeader = `${ORGANIZER_SESSION_COOKIE_NAME}=${extractSessionCookieValue(res)}`;
  const list = await res.json() as { id: string; name: string };
  return { list, cookieHeader };
}

describe("live SSE endpoint (GET /api/v1/lists/:id/live)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  it("enforces requireListAccess (401 LIST_LOCKED / 404 NOT_FOUND) without leaking SSE connections or metrics", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const listA = await createUnlockedList(ctx.app, "Private List A", "alpha-sse-pass");
    const listB = await createUnlockedList(ctx.app, "Private List B", "bravo-sse-pass");

    // Unauthenticated -> 401
    const unauth = await ctx.app.request(`/api/v1/lists/${listA.list.id}/live`);
    expect(unauth.status).toBe(401);
    expect(await unauth.json()).toMatchObject({ error: { code: "LIST_LOCKED" } });

    // Cross-list session -> 401
    const wrongList = await ctx.app.request(`/api/v1/lists/${listA.list.id}/live`, {
      headers: { Cookie: listB.cookieHeader },
    });
    expect(wrongList.status).toBe(401);
    expect(await wrongList.json()).toMatchObject({ error: { code: "LIST_LOCKED" } });

    // Unknown list -> 404
    const unknown = await ctx.app.request("/api/v1/lists/00000000-0000-4000-8000-000000000000/live", {
      headers: { Cookie: listA.cookieHeader },
    });
    expect(unknown.status).toBe(404);

    // Metrics active SSE gauge remains 0
    const metrics = await ctx.container.metrics.render();
    expect(metrics.body).toContain("sse_active_connections 0");
  });

  it("streams init snapshot, delivery_updated, participant_revealed, and list_updated with strict list isolation and clean disconnect metrics/pubsub cleanup", async () => {
    const ctx = await createTestApp({ APP_PUBLIC_URL: "https://santa.example.com" });
    cleanups.push(ctx.cleanup);

    const listA = await createUnlockedList(ctx.app, "Live Family A", "live-alpha-pass");
    const listB = await createUnlockedList(ctx.app, "Live Family B", "live-bravo-pass");

    for (const person of [
      { name: "Clara", email: "clara@example.com" },
      { name: "Mateus", email: "mateus@example.com" },
      { name: "Sofia", email: "sofia@example.com" },
    ]) {
      const addRes = await ctx.app.request(`/api/v1/lists/${listA.list.id}/participants`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Cookie": listA.cookieHeader },
        body: JSON.stringify(person),
      });
      expect(addRes.status).toBe(201);
    }

    const res = await ctx.app.request(`/api/v1/lists/${listA.list.id}/live`, {
      headers: { Cookie: listA.cookieHeader },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(res.headers.get("x-accel-buffering")).toBe("no");

    const sse = createSseReader(res);
    cleanups.push(() => sse.close());

    // 1. Initial snapshot
    const initEvt = await sse.next();
    expect(initEvt).toMatchObject({ event: "init", retry: 3000 });
    const initPayload = JSON.parse(initEvt!.data) as {
      v: number;
      list: { id: string; status: string; participants: Array<{ id: string }> };
    };
    expect(initPayload.v).toBe(1);
    expect(initPayload.list.id).toBe(listA.list.id);
    expect(initPayload.list.status).toBe("draft");
    expect(initPayload.list.participants).toHaveLength(3);

    const pubsub = ctx.container.pubsub as MemoryPubSubAdapter;
    expect(pubsub.listenerCount(listRealtimeTopic(listA.list.id))).toBe(1);
    expect((await ctx.container.metrics.render()).body).toContain("sse_active_connections 1");

    // Publish event on List B -> MUST NOT appear on List A stream!
    await ctx.app.request(`/api/v1/lists/${listB.list.id}/participants`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Cookie": listB.cookieHeader },
      body: JSON.stringify({ name: "Other Person", email: "other@example.com" }),
    });

    // 2. Draw List A -> list_updated event
    const drawRes = await ctx.app.request(`/api/v1/lists/${listA.list.id}/draw`, {
      method: "POST",
      headers: { Cookie: listA.cookieHeader },
    });
    expect(drawRes.status).toBe(200);
    const drawnList = await drawRes.json() as { participants: Array<{ id: string }> };

    const drawEvt = await sse.next();
    expect(drawEvt?.event).toBe("list_updated");
    expect(JSON.parse(drawEvt!.data)).toMatchObject({
      v: 1,
      listId: listA.list.id,
      reason: "draw",
    });

    // 3. Drain email queue -> 3 delivery_updated events
    const queue = ctx.container.queue as MemoryQueueAdapter;
    await queue.drain();

    const deliveryEvents = [await sse.next(), await sse.next(), await sse.next()];
    for (const ev of deliveryEvents) {
      expect(ev?.event).toBe("delivery_updated");
      expect(JSON.parse(ev!.data)).toMatchObject({
        v: 1,
        listId: listA.list.id,
        emailStatus: "sent",
      });
    }

    // 4. Unwrap one participant's reveal link -> participant_revealed event
    const firstParticipant = drawnList.participants[0]!;
    const linkRes = await ctx.app.request(
      `/api/v1/lists/${listA.list.id}/participants/${firstParticipant.id}/reveal-link`,
      { headers: { Cookie: listA.cookieHeader } },
    );
    const { revealUrl } = await linkRes.json() as { revealUrl: string };
    const unwrapRes = await ctx.app.request(
      `/api/v1/reveal/${extractTokenFromRevealUrl(revealUrl)}/unwrap`,
      { method: "POST" },
    );
    expect(unwrapRes.status).toBe(200);

    const revealEvt = await sse.next();
    expect(revealEvt?.event).toBe("participant_revealed");
    expect(JSON.parse(revealEvt!.data)).toMatchObject({
      v: 1,
      listId: listA.list.id,
      participantId: firstParticipant.id,
    });

    // 5. Disconnect -> cleans up metrics gauge and PubSub subscription
    await sse.close();
    await new Promise(resolve => setTimeout(resolve, 25));
    expect(pubsub.listenerCount(listRealtimeTopic(listA.list.id))).toBe(0);
    expect((await ctx.container.metrics.render()).body).toContain("sse_active_connections 0");
  });

  it("terminates active SSE connections cleanly on graceful shutdownSignal", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader } = await createUnlockedList(ctx.app, "Shutdown List", "shutdown-pass");
    const res = await ctx.app.request(`/api/v1/lists/${list.id}/live`, {
      headers: { Cookie: cookieHeader },
    });
    expect(res.status).toBe(200);

    const sse = createSseReader(res);
    cleanups.push(() => sse.close());

    const initEvt = await sse.next();
    expect(initEvt?.event).toBe("init");

    const pubsub = ctx.container.pubsub as MemoryPubSubAdapter;
    expect(pubsub.listenerCount(listRealtimeTopic(list.id))).toBe(1);

    ctx.container.abortShutdown();
    const afterShutdown = await sse.next(1000);
    expect(afterShutdown).toBeNull();

    await new Promise(resolve => setTimeout(resolve, 25));
    expect(pubsub.listenerCount(listRealtimeTopic(list.id))).toBe(0);
    expect((await ctx.container.metrics.render()).body).toContain("sse_active_connections 0");
  });
});
