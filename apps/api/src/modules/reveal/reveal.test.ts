import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";

import { ORGANIZER_SESSION_COOKIE_NAME } from "@/core/ports/organizer-auth";
import { REVEAL_RATE_LIMIT } from "@/core/rate-limit";
import { assignments as assignmentsTable } from "@/infra/db/schema/assignments";
import { listRealtimeTopic } from "@/modules/lists/send-reveal-invite.job";
import { createTestApp } from "../../../tests/helpers/test-app";

interface PublicParticipant {
  id: string;
  name: string;
  email: string;
  giftHint: string | null;
  assignment: {
    recipientId: string;
    recipientName: string;
    revealedAt: string | null;
  } | null;
}

interface PublicList {
  id: string;
  name: string;
  exchangeDate: string | null;
  budget: string | null;
  description: string | null;
  status: "draft" | "drawn";
  participants: PublicParticipant[];
}

interface RevealPayload {
  listName: string;
  exchangeDate: string | null;
  budget: string | null;
  description: string | null;
  giverName: string;
  revealed: boolean;
  revealedAt: string | null;
  recipientName: string | null;
  recipientGiftHint: string | null;
}

function extractSessionCookieValue(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  expect(setCookie).toBeTruthy();
  const match = new RegExp(`${ORGANIZER_SESSION_COOKIE_NAME}=([^;]+)`).exec(setCookie ?? "");
  expect(match?.[1]).toBeTruthy();
  return match![1];
}

function extractRevealTokenFromUrl(revealUrl: string): string {
  const parsed = new URL(revealUrl);
  const parts = parsed.pathname.split("/").filter(Boolean);
  expect(parts[0]).toBe("reveal");
  expect(parts[1]).toBeTruthy();
  return parts[1]!;
}

async function createDrawnListFixture(
  app: { request: (input: RequestInfo | URL, init?: RequestInit) => Response | Promise<Response> },
) {
  const createRes = await app.request("/api/v1/lists", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Guerreiro Christmas 2026",
      exchangeDate: "2026-12-24",
      budget: "$40",
      description: "Bring cocoa and holiday cheer!",
      passphrase: "holly-jolly-passphrase",
    }),
  });
  expect(createRes.status).toBe(201);
  const cookieHeader = `${ORGANIZER_SESSION_COOKIE_NAME}=${extractSessionCookieValue(createRes)}`;
  const list = await createRes.json() as PublicList;

  const people = [
    { name: "Clara", email: "clara@example.com", giftHint: "Warm merino wool socks" },
    { name: "Mateus", email: "mateus@example.com", giftHint: "Pour-over coffee beans" },
    { name: "Sofia", email: "sofia@example.com", giftHint: "Board games or puzzle books" },
  ];

  for (const person of people) {
    const res = await app.request(`/api/v1/lists/${list.id}/participants`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cookie": cookieHeader,
      },
      body: JSON.stringify(person),
    });
    expect(res.status).toBe(201);
  }

  const drawRes = await app.request(`/api/v1/lists/${list.id}/draw`, {
    method: "POST",
    headers: { Cookie: cookieHeader },
  });
  expect(drawRes.status).toBe(200);
  const drawnList = await drawRes.json() as PublicList;

  const clara = drawnList.participants.find(p => p.name === "Clara")!;
  const recipient = drawnList.participants.find(p => p.id === clara.assignment!.recipientId)!;

  const linkRes = await app.request(
    `/api/v1/lists/${list.id}/participants/${clara.id}/reveal-link`,
    { headers: { Cookie: cookieHeader } },
  );
  expect(linkRes.status).toBe(200);
  const { revealUrl } = await linkRes.json() as { revealUrl: string };
  const token = extractRevealTokenFromUrl(revealUrl);

  return { list: drawnList, cookieHeader, giver: clara, recipient, token };
}

describe("public reveal endpoints (GET /api/v1/reveal/:token & POST /api/v1/reveal/:token/unwrap)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  it("anti-prefetch GET never mutates revealed_at or leaks recipient details before explicit POST unwrap", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader, giver, recipient, token } = await createDrawnListFixture(ctx.app);

    const publishedEvents: Array<{ action: string; data?: unknown; timestamp?: number }> = [];
    const unsubscribe = await ctx.container.pubsub.subscribe(
      listRealtimeTopic(list.id),
      (event) => {
        publishedEvents.push(event);
      },
    );

    // Repeated GET calls (simulating email scanners & chat link preview crawlers)
    for (let i = 0; i < 2; i += 1) {
      const res = await ctx.app.request(`/api/v1/reveal/${token}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
      expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");

      const rawText = await res.text();
      expect(rawText).not.toContain(recipient.name);
      if (recipient.giftHint) {
        expect(rawText).not.toContain(recipient.giftHint);
      }

      const payload = JSON.parse(rawText) as RevealPayload;
      expect(payload).toEqual({
        listName: "Guerreiro Christmas 2026",
        exchangeDate: "2026-12-24",
        budget: "$40",
        description: "Bring cocoa and holiday cheer!",
        giverName: giver.name,
        revealed: false,
        revealedAt: null,
        recipientName: null,
        recipientGiftHint: null,
      });
    }

    // No PubSub events emitted on GET, and organizer list view still shows revealedAt: null
    expect(publishedEvents).toHaveLength(0);
    const listRes = await ctx.app.request(`/api/v1/lists/${list.id}`, {
      headers: { Cookie: cookieHeader },
    });
    const listAfterGet = await listRes.json() as PublicList;
    const giverAfterGet = listAfterGet.participants.find(p => p.id === giver.id)!;
    expect(giverAfterGet.assignment?.revealedAt).toBeNull();

    await unsubscribe();
  });

  it("unwraps idempotently via POST, stamps revealed_at once, publishes participant_revealed once, and exposes recipient on revisit GET", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader, giver, recipient, token } = await createDrawnListFixture(ctx.app);

    const publishedEvents: Array<{ action: string; data?: unknown; timestamp?: number }> = [];
    const unsubscribe = await ctx.container.pubsub.subscribe(
      listRealtimeTopic(list.id),
      (event) => {
        publishedEvents.push(event);
      },
    );

    // Concurrent first unwraps must stamp revealed_at atomically and publish exactly ONE event
    const [firstRes, concurrentRes] = await Promise.all([
      ctx.app.request(`/api/v1/reveal/${token}/unwrap`, { method: "POST" }),
      ctx.app.request(`/api/v1/reveal/${token}/unwrap`, { method: "POST" }),
    ]);

    expect(firstRes.status).toBe(200);
    expect(concurrentRes.status).toBe(200);
    expect(firstRes.headers.get("cache-control")).toBe("private, no-store");
    expect(firstRes.headers.get("x-robots-tag")).toBe("noindex, nofollow");

    const firstPayload = await firstRes.json() as RevealPayload;
    const concurrentPayload = await concurrentRes.json() as RevealPayload;

    expect(firstPayload.revealed).toBe(true);
    expect(firstPayload.revealedAt).toBeTruthy();
    expect(firstPayload.giverName).toBe(giver.name);
    expect(firstPayload.recipientName).toBe(recipient.name);
    expect(firstPayload.recipientGiftHint).toBe(recipient.giftHint);
    expect(firstPayload.listName).toBe("Guerreiro Christmas 2026");
    expect(firstPayload.exchangeDate).toBe("2026-12-24");
    expect(firstPayload.budget).toBe("$40");
    expect(firstPayload.description).toBe("Bring cocoa and holiday cheer!");
    expect(concurrentPayload).toEqual(firstPayload);

    // Sequential repeat unwrap is also idempotent and does not publish a duplicate event
    const repeatRes = await ctx.app.request(`/api/v1/reveal/${token}/unwrap`, { method: "POST" });
    expect(repeatRes.status).toBe(200);
    expect(await repeatRes.json()).toEqual(firstPayload);

    const revealedEvents = publishedEvents.filter(e => e.action === "participant_revealed");
    expect(revealedEvents).toHaveLength(1);
    expect(revealedEvents[0]!.data).toEqual({
      v: 1,
      listId: list.id,
      participantId: giver.id,
      revealedAt: firstPayload.revealedAt,
    });

    // Revisit GET now returns the revealed payload directly
    const revisitRes = await ctx.app.request(`/api/v1/reveal/${token}`);
    expect(revisitRes.status).toBe(200);
    expect(revisitRes.headers.get("cache-control")).toBe("private, no-store");
    expect(revisitRes.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(await revisitRes.json()).toEqual(firstPayload);

    // Organizer list view reflects revealedAt
    const listRes = await ctx.app.request(`/api/v1/lists/${list.id}`, {
      headers: { Cookie: cookieHeader },
    });
    const listAfterUnwrap = await listRes.json() as PublicList;
    const giverAfterUnwrap = listAfterUnwrap.participants.find(p => p.id === giver.id)!;
    expect(giverAfterUnwrap.assignment?.revealedAt).toBe(firstPayload.revealedAt);

    await unsubscribe();
  });

  it("returns 404 with security headers for unknown or revoked reveal tokens", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const { giver, token } = await createDrawnListFixture(ctx.app);

    const unknownGet = await ctx.app.request("/api/v1/reveal/nonexistent-token-123");
    expect(unknownGet.status).toBe(404);
    expect(unknownGet.headers.get("cache-control")).toBe("private, no-store");
    expect(unknownGet.headers.get("x-robots-tag")).toBe("noindex, nofollow");

    const unknownUnwrap = await ctx.app.request("/api/v1/reveal/nonexistent-token-123/unwrap", {
      method: "POST",
    });
    expect(unknownUnwrap.status).toBe(404);
    expect(unknownUnwrap.headers.get("cache-control")).toBe("private, no-store");
    expect(unknownUnwrap.headers.get("x-robots-tag")).toBe("noindex, nofollow");

    // Simulate token rotation / revocation (as in Cycle Splice, Redraw, or email edit)
    const rotated = ctx.container.revealTokenCrypto.generateToken();
    await ctx.container.db
      .update(assignmentsTable)
      .set({
        revealTokenHash: rotated.tokenHash,
        revealTokenEncrypted: rotated.tokenEncrypted,
        revealedAt: null,
      })
      .where(eq(assignmentsTable.giverId, giver.id));

    const revokedGet = await ctx.app.request(`/api/v1/reveal/${token}`);
    expect(revokedGet.status).toBe(404);
    expect(revokedGet.headers.get("cache-control")).toBe("private, no-store");
    expect(revokedGet.headers.get("x-robots-tag")).toBe("noindex, nofollow");

    const revokedUnwrap = await ctx.app.request(`/api/v1/reveal/${token}/unwrap`, {
      method: "POST",
    });
    expect(revokedUnwrap.status).toBe(404);
    expect(revokedUnwrap.headers.get("cache-control")).toBe("private, no-store");
    expect(revokedUnwrap.headers.get("x-robots-tag")).toBe("noindex, nofollow");

    // New rotated token works cleanly in sealed state
    const rotatedGet = await ctx.app.request(`/api/v1/reveal/${rotated.token}`);
    expect(rotatedGet.status).toBe(200);
    const rotatedPayload = await rotatedGet.json() as RevealPayload;
    expect(rotatedPayload.revealed).toBe(false);
    expect(rotatedPayload.recipientName).toBeNull();
  });

  it("enforces RateLimiterPort on POST /api/v1/reveal/:token/unwrap per IP", async () => {
    const ctx = await createTestApp({
      RATE_LIMIT_ENABLED: true,
      TRUST_PROXY: true,
    });
    cleanups.push(ctx.cleanup);

    const { token } = await createDrawnListFixture(ctx.app);

    for (let i = 0; i < REVEAL_RATE_LIMIT; i += 1) {
      const res = await ctx.app.request(`/api/v1/reveal/${token}/unwrap`, {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.10" },
      });
      expect(res.status).toBe(200);
    }

    const limitedRes = await ctx.app.request(`/api/v1/reveal/${token}/unwrap`, {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.10" },
    });
    expect(limitedRes.status).toBe(429);
    expect(limitedRes.headers.get("cache-control")).toBe("private, no-store");
    expect(limitedRes.headers.get("x-robots-tag")).toBe("noindex, nofollow");

    // Different client IP is not affected by the first IP's rate limit bucket
    const otherIpRes = await ctx.app.request(`/api/v1/reveal/${token}/unwrap`, {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.11" },
    });
    expect(otherIpRes.status).toBe(200);
  });
});
