import type { MemoryEmailAdapter } from "@/infra/email";
import type { MemoryQueueAdapter } from "@/infra/queue";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ORGANIZER_SESSION_COOKIE_NAME } from "@/core/ports/organizer-auth";
import { listRealtimeTopic } from "@/core/realtime/topics";
import { assignments as assignmentsTable } from "@/infra/db/schema/assignments";
import { createTestApp } from "../../../tests/helpers/test-app";
import { SEND_REVEAL_INVITE_JOB } from "./send-reveal-invite.job";

interface PublicAssignmentSummary {
  recipientId: string;
  recipientName: string;
  emailStatus: "pending" | "sent" | "failed";
  lastEmailSentAt: string | null;
  lastEmailError: string | null;
  revealedAt: string | null;
}

interface PublicParticipant {
  id: string;
  listId: string;
  name: string;
  email: string;
  giftHint: string | null;
  assignment: PublicAssignmentSummary | null;
  createdAt: string;
  updatedAt: string;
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

function extractSessionCookieValue(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  expect(setCookie).toBeTruthy();
  const match = new RegExp(`${ORGANIZER_SESSION_COOKIE_NAME}=([^;]+)`).exec(setCookie ?? "");
  expect(match?.[1]).toBeTruthy();
  return match![1];
}

async function createUnlockedListWithParticipants(
  app: { request: (input: RequestInfo | URL, init?: RequestInit) => Response | Promise<Response> },
  people: ReadonlyArray<{ name: string; email: string; giftHint?: string }>,
) {
  const createRes = await app.request("/api/v1/lists", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "North Pole Family 2026",
      exchangeDate: "2026-12-24",
      budget: "$40",
      description: "Wrap gifts with cheer!",
      passphrase: "holly-jolly-passphrase",
    }),
  });
  expect(createRes.status).toBe(201);
  const token = extractSessionCookieValue(createRes);
  const cookieHeader = `${ORGANIZER_SESSION_COOKIE_NAME}=${token}`;
  const list = await createRes.json() as PublicList;

  const createdParticipants: PublicParticipant[] = [];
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
    createdParticipants.push(await res.json() as PublicParticipant);
  }

  return { list, cookieHeader, participants: createdParticipants };
}

describe("draw engine, async EmailPort delivery, reveal links & resend endpoints", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    vi.useRealTimers();
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  it("rejects draw with fewer than 3 participants (422) and rejects double-draw (409)", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader } = await createUnlockedListWithParticipants(ctx.app, [
      { name: "Clara", email: "clara@example.com" },
      { name: "Mateus", email: "mateus@example.com" },
    ]);

    const tooFewRes = await ctx.app.request(`/api/v1/lists/${list.id}/draw`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
    });
    expect(tooFewRes.status).toBe(422);
    const tooFewBody = await tooFewRes.json() as { error: { code: string } };
    expect(tooFewBody.error.code).toBe("MIN_PARTICIPANTS_REQUIRED");

    // Add 3rd participant and draw
    const addThird = await ctx.app.request(`/api/v1/lists/${list.id}/participants`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Cookie": cookieHeader },
      body: JSON.stringify({ name: "Sofia", email: "sofia@example.com" }),
    });
    expect(addThird.status).toBe(201);

    const drawRes = await ctx.app.request(`/api/v1/lists/${list.id}/draw`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
    });
    expect(drawRes.status).toBe(200);
    expect(drawRes.headers.get("cache-control")).toBe("private, no-store");

    // Second draw must fail with 409 LIST_ALREADY_DRAWN
    const secondDrawRes = await ctx.app.request(`/api/v1/lists/${list.id}/draw`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
    });
    expect(secondDrawRes.status).toBe(409);
    const secondBody = await secondDrawRes.json() as { error: { code: string } };
    expect(secondBody.error.code).toBe("LIST_ALREADY_DRAWN");
  });

  it("draws a valid single Hamiltonian cycle, enqueues non-secret jobs, delivers emails via MemoryEmailAdapter, publishes delivery_updated, and serves Organizer-only reveal links", async () => {
    const ctx = await createTestApp({ APP_PUBLIC_URL: "https://santa.example.com" });
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader, participants } = await createUnlockedListWithParticipants(ctx.app, [
      { name: "Clara", email: "clara@example.com" },
      { name: "Mateus", email: "mateus@example.com" },
      { name: "Sofia", email: "sofia@example.com" },
      { name: "Lucas", email: "lucas@example.com" },
    ]);

    const publishedEvents: Array<{ action: string; data?: unknown }> = [];
    const unsubscribe = await ctx.container.pubsub.subscribe(
      listRealtimeTopic(list.id),
      (event) => {
        publishedEvents.push(event);
      },
    );

    const drawRes = await ctx.app.request(`/api/v1/lists/${list.id}/draw`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
    });
    expect(drawRes.status).toBe(200);
    const drawnList = await drawRes.json() as PublicList;
    expect(drawnList.status).toBe("drawn");
    expect(drawnList.participants).toHaveLength(4);

    // Every participant has an assignment summary in pending state and NO plaintext reveal token
    const rawJson = JSON.stringify(drawnList);
    expect(rawJson).not.toContain("revealToken");
    expect(rawJson).not.toContain("/reveal/");

    const byGiver = new Map<string, string>();
    for (const p of drawnList.participants) {
      expect(p.assignment).not.toBeNull();
      expect(p.assignment!.emailStatus).toBe("pending");
      expect(p.assignment!.lastEmailSentAt).toBeNull();
      expect(p.assignment!.revealedAt).toBeNull();
      expect(p.assignment!.recipientId).not.toBe(p.id);
      byGiver.set(p.id, p.assignment!.recipientId);
    }

    // Verify single Hamiltonian cycle of length 4
    const visited = new Set<string>();
    let curr = participants[0]!.id;
    while (!visited.has(curr)) {
      visited.add(curr);
      curr = byGiver.get(curr)!;
    }
    expect(visited.size).toBe(4);
    expect(curr).toBe(participants[0]!.id);

    // Inspect queued jobs: payloads carry ONLY non-secret IDs
    const queue = ctx.container.queue as MemoryQueueAdapter;
    const jobs = queue.getJobs();
    expect(jobs).toHaveLength(4);
    for (const job of jobs) {
      expect(job.name).toBe(SEND_REVEAL_INVITE_JOB.name);
      const data = job.data as Record<string, unknown>;
      expect(Object.keys(data).sort()).toEqual([
        "assignmentId",
        "deliveryVersion",
        "listId",
        "noticeType",
        "participantId",
        "v",
      ]);
      expect(data.noticeType).toBe("initial");
      expect(data.deliveryVersion).toBe(1);
    }

    // Drain async queue -> MemoryEmailAdapter sends 4 personalized HTML+text emails
    await queue.drain();
    const memoryEmail = ctx.container.email as MemoryEmailAdapter;
    const sent = memoryEmail.getSentMessages();
    expect(sent).toHaveLength(4);

    // PubSub received 4 delivery_updated events
    expect(publishedEvents.filter(e => e.action === "delivery_updated")).toHaveLength(4);

    // GET /api/v1/lists/:id reflects sent status and timestamps
    const afterRes = await ctx.app.request(`/api/v1/lists/${list.id}`, {
      headers: { Cookie: cookieHeader },
    });
    expect(afterRes.status).toBe(200);
    const afterList = await afterRes.json() as PublicList;
    for (const p of afterList.participants) {
      expect(p.assignment?.emailStatus).toBe("sent");
      expect(p.assignment?.lastEmailSentAt).toBeTruthy();
      expect(p.assignment?.lastEmailError).toBeNull();
    }

    // Organizer-only GET .../reveal-link returns the exact reveal URL emailed to that participant
    const clara = participants[0]!;
    const linkRes = await ctx.app.request(
      `/api/v1/lists/${list.id}/participants/${clara.id}/reveal-link`,
      { headers: { Cookie: cookieHeader } },
    );
    expect(linkRes.status).toBe(200);
    expect(linkRes.headers.get("cache-control")).toBe("private, no-store");
    const { revealUrl } = await linkRes.json() as { revealUrl: string };
    expect(revealUrl).toMatch(/^https:\/\/santa\.example\.com\/reveal\/[\w-]+$/);

    const claraEmail = sent.find(m => m.to === clara.email);
    expect(claraEmail).toBeDefined();
    expect(claraEmail!.html).toContain(revealUrl);
    expect(claraEmail!.text).toContain(revealUrl);

    // Unauthenticated access to draw, resend, and reveal-link is rejected with 401
    expect((await ctx.app.request(`/api/v1/lists/${list.id}/draw`, { method: "POST" })).status).toBe(401);
    expect((await ctx.app.request(`/api/v1/lists/${list.id}/resend`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "all" }),
    })).status).toBe(401);
    expect((await ctx.app.request(`/api/v1/lists/${list.id}/participants/${clara.id}/resend`, {
      method: "POST",
    })).status).toBe(401);
    expect((await ctx.app.request(`/api/v1/lists/${list.id}/participants/${clara.id}/reveal-link`)).status).toBe(401);

    await unsubscribe();
  });

  it("enforces 30s per-participant resend cooldown (429), preserves existing token on resend, and bulk resend skips cooled-down or revealed participants", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader, participants } = await createUnlockedListWithParticipants(ctx.app, [
      { name: "Clara", email: "clara@example.com" },
      { name: "Mateus", email: "mateus@example.com" },
      { name: "Sofia", email: "sofia@example.com" },
    ]);

    const drawRes = await ctx.app.request(`/api/v1/lists/${list.id}/draw`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
    });
    expect(drawRes.status).toBe(200);

    const queue = ctx.container.queue as MemoryQueueAdapter;
    const memoryEmail = ctx.container.email as MemoryEmailAdapter;

    const clara = participants[0]!;
    const mateus = participants[1]!;
    const sofia = participants[2]!;

    // While initial invite is still pending (queued within 30s), resend is blocked by 429 cooldown
    const pendingCooldownRes = await ctx.app.request(
      `/api/v1/lists/${list.id}/participants/${clara.id}/resend`,
      { method: "POST", headers: { Cookie: cookieHeader } },
    );
    expect(pendingCooldownRes.status).toBe(429);
    const pendingCooldownBody = await pendingCooldownRes.json() as { error: { code: string } };
    expect(pendingCooldownBody.error.code).toBe("RESEND_COOLDOWN");

    await queue.drain();
    expect(memoryEmail.getSentMessages()).toHaveLength(3);

    // Capture Clara's original reveal link
    const origLinkRes = await ctx.app.request(
      `/api/v1/lists/${list.id}/participants/${clara.id}/reveal-link`,
      { headers: { Cookie: cookieHeader } },
    );
    const { revealUrl: origRevealUrl } = await origLinkRes.json() as { revealUrl: string };

    // Immediate resend for Clara hits 429 RESEND_COOLDOWN
    const cooldownRes = await ctx.app.request(
      `/api/v1/lists/${list.id}/participants/${clara.id}/resend`,
      { method: "POST", headers: { Cookie: cookieHeader } },
    );
    expect(cooldownRes.status).toBe(429);
    expect(Number(cooldownRes.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    const cooldownBody = await cooldownRes.json() as {
      error: { code: string; details?: { retryAfterSeconds?: number } };
    };
    expect(cooldownBody.error.code).toBe("RESEND_COOLDOWN");
    expect(cooldownBody.error.details?.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    // Bulk resend right now skips all 3 due to cooldown
    const bulkCooldownRes = await ctx.app.request(`/api/v1/lists/${list.id}/resend`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Cookie": cookieHeader },
      body: JSON.stringify({ scope: "all" }),
    });
    expect(bulkCooldownRes.status).toBe(200);
    expect(await bulkCooldownRes.json()).toEqual({
      queuedCount: 0,
      skippedCooldownCount: 3,
    });

    // Simulate >30s elapsed for Clara and Mateus (leaving Sofia still inside cooldown),
    // and mark Mateus as revealed to test scope: "unopened"
    const pastSentAt = new Date(Date.now() - 45_000);
    await ctx.container.db
      .update(assignmentsTable)
      .set({ lastEmailSentAt: pastSentAt })
      .where(eq(assignmentsTable.giverId, clara.id));
    await ctx.container.db
      .update(assignmentsTable)
      .set({ lastEmailSentAt: pastSentAt, revealedAt: new Date() })
      .where(eq(assignmentsTable.giverId, mateus.id));

    // Bulk resend with scope: "unopened" -> queues Clara, skips Sofia (cooldown), excludes Mateus (revealed)
    const bulkUnopenedRes = await ctx.app.request(`/api/v1/lists/${list.id}/resend`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Cookie": cookieHeader },
      body: JSON.stringify({ scope: "unopened" }),
    });
    expect(bulkUnopenedRes.status).toBe(200);
    expect(await bulkUnopenedRes.json()).toEqual({
      queuedCount: 1,
      skippedCooldownCount: 1,
    });

    memoryEmail.clear();
    await queue.drain();
    expect(memoryEmail.getSentMessages()).toHaveLength(1);
    expect(memoryEmail.getSentMessages()[0]!.to).toBe(clara.email);
    // Token preserved on resend!
    expect(memoryEmail.getSentMessages()[0]!.text).toContain(origRevealUrl);

    // Individual resend for Mateus succeeds (>30s since pastSentAt) and resets status to pending
    const resendMateusRes = await ctx.app.request(
      `/api/v1/lists/${list.id}/participants/${mateus.id}/resend`,
      { method: "POST", headers: { Cookie: cookieHeader } },
    );
    expect(resendMateusRes.status).toBe(200);
    const updatedMateus = await resendMateusRes.json() as PublicParticipant;
    expect(updatedMateus.assignment?.emailStatus).toBe("pending");

    memoryEmail.clear();
    await queue.drain();
    expect(memoryEmail.getSentMessages()).toHaveLength(1);
    expect(memoryEmail.getSentMessages()[0]!.to).toBe(mateus.email);

    // Ensure Sofia is still intact
    expect(sofia.id).toBeTruthy();
  });

  it("aborts superseded jobs cleanly (optimistic delivery_version predicate) and records failed deliveries without blocking retry", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader, participants } = await createUnlockedListWithParticipants(ctx.app, [
      { name: "Clara", email: "clara@example.com" },
      { name: "Mateus", email: "mateus@example.com" },
      { name: "Sofia", email: "sofia@example.com" },
    ]);

    const clara = participants[0]!;
    const drawRes = await ctx.app.request(`/api/v1/lists/${list.id}/draw`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
    });
    expect(drawRes.status).toBe(200);

    const queue = ctx.container.queue as MemoryQueueAdapter;
    const memoryEmail = ctx.container.email as MemoryEmailAdapter;

    // 1. Pre-send stale job abort: enqueue a stale v1 job after bumping deliveryVersion to 2 in DB
    await ctx.container.db
      .update(assignmentsTable)
      .set({ deliveryVersion: 2, emailStatus: "pending" })
      .where(eq(assignmentsTable.giverId, clara.id));

    const publishedEvents: Array<{ action: string; data?: unknown }> = [];
    const unsubscribe = await ctx.container.pubsub.subscribe(
      listRealtimeTopic(list.id),
      (event) => {
        publishedEvents.push(event);
      },
    );

    // Drain initial v1 jobs: Clara's v1 job must be skipped cleanly; Mateus and Sofia send normally
    await queue.drain();
    expect(memoryEmail.getSentMessages().map(m => m.to).sort()).toEqual([
      "mateus@example.com",
      "sofia@example.com",
    ]);

    const claraAfterPreStale = await ctx.container.assignmentsRepo.findByGiver(list.id, clara.id);
    expect(claraAfterPreStale?.emailStatus).toBe("pending");
    expect(claraAfterPreStale?.deliveryVersion).toBe(2);

    // 2. Mid-flight race (optimistic WHERE predicate after email.send):
    // While Clara's v2 email is sending, a concurrent update bumps deliveryVersion to 3.
    // The optimistic UPDATE affects 0 rows -> must NOT overwrite v3 and must NOT publish PubSub!
    publishedEvents.length = 0;
    memoryEmail.clear();
    memoryEmail.setOnSendHook(async (msg) => {
      if (msg.to === clara.email) {
        await ctx.container.db
          .update(assignmentsTable)
          .set({ deliveryVersion: 3, emailStatus: "pending" })
          .where(eq(assignmentsTable.giverId, clara.id));
      }
    });

    await queue.enqueue(SEND_REVEAL_INVITE_JOB, {
      listId: list.id,
      participantId: clara.id,
      deliveryVersion: 2,
      noticeType: "initial",
    });
    await queue.drain();

    const claraAfterMidFlightRace = await ctx.container.assignmentsRepo.findByGiver(list.id, clara.id);
    expect(claraAfterMidFlightRace?.deliveryVersion).toBe(3);
    expect(claraAfterMidFlightRace?.emailStatus).toBe("pending");
    expect(publishedEvents).toHaveLength(0);

    // 3. Delivery failure marks emailStatus = "failed" with error message, and immediate resend is allowed (no cooldown)
    memoryEmail.setOnSendHook(undefined);
    memoryEmail.setNextError(new Error("SMTP 550 mailbox unavailable"));

    await queue.enqueue(SEND_REVEAL_INVITE_JOB, {
      listId: list.id,
      participantId: clara.id,
      deliveryVersion: 3,
      noticeType: "initial",
    });
    await queue.drain();

    const claraFailed = await ctx.container.assignmentsRepo.findByGiver(list.id, clara.id);
    expect(claraFailed?.emailStatus).toBe("failed");
    expect(claraFailed?.lastEmailError).toContain("SMTP 550 mailbox unavailable");
    expect(claraFailed?.lastEmailSentAt).toBeNull();
    expect(publishedEvents).toHaveLength(1);
    // Queue metrics accurately record `status="failed"` rather than `"completed"`
    const metricsRendered = await ctx.container.metrics.render();
    expect(metricsRendered.body).toContain(
      "jobs_processed_total{name=\"emails.sendRevealInvite\",status=\"failed\"} 1",
    );

    // Immediate resend succeeds because failed attempts do not start a 30s sent cooldown
    const retryRes = await ctx.app.request(
      `/api/v1/lists/${list.id}/participants/${clara.id}/resend`,
      { method: "POST", headers: { Cookie: cookieHeader } },
    );
    expect(retryRes.status).toBe(200);
    await queue.drain();

    const claraRecovered = await ctx.container.assignmentsRepo.findByGiver(list.id, clara.id);
    expect(claraRecovered?.emailStatus).toBe("sent");
    expect(claraRecovered?.lastEmailError).toBeNull();
    expect(claraRecovered?.lastEmailSentAt).not.toBeNull();

    await unsubscribe();
  });

  it("marks unenqueued pending assignments as failed when queue.enqueue throws after DB commit", async () => {
    const ctx = await createTestApp();
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader } = await createUnlockedListWithParticipants(ctx.app, [
      { name: "Clara", email: "clara@example.com" },
      { name: "Mateus", email: "mateus@example.com" },
      { name: "Sofia", email: "sofia@example.com" },
    ]);

    const origEnqueue = ctx.container.queue.enqueue.bind(ctx.container.queue);
    let callNum = 0;
    ctx.container.queue.enqueue = (async (...args: Parameters<typeof origEnqueue>) => {
      callNum += 1;
      if (callNum === 2) {
        throw new Error("Redis offline");
      }
      return origEnqueue(...args);
    }) as typeof ctx.container.queue.enqueue;

    const drawRes = await ctx.app.request(`/api/v1/lists/${list.id}/draw`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
    });
    expect(drawRes.status).toBe(500);

    // First assignment was enqueued (pending); remaining two must be compensated to `failed` (not stranded in `pending`)
    const stored = await ctx.container.assignmentsRepo.listByListId(list.id);
    expect(stored).toHaveLength(3);
    expect(stored.filter(a => a.emailStatus === "pending")).toHaveLength(1);
    expect(stored.filter(a => a.emailStatus === "failed")).toHaveLength(2);
  });
});
