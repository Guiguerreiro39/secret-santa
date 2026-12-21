import type { MemoryEmailAdapter } from "@/infra/email";
import type { MemoryQueueAdapter } from "@/infra/queue";
import { afterEach, describe, expect, it } from "vitest";

import { ORGANIZER_SESSION_COOKIE_NAME } from "@/core/ports/organizer-auth";
import { listRealtimeTopic } from "@/core/realtime/topics";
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

interface AffectedGiverSummary {
  id: string;
  name: string;
  wasRevealed: boolean;
}

interface CreateParticipantResponse extends PublicParticipant {
  affectedGiver: AffectedGiverSummary | null;
}

interface DeleteParticipantResponse {
  deletedParticipantId: string;
  affectedGiver: AffectedGiverSummary | null;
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

function extractTokenFromRevealUrl(revealUrl: string): string {
  const parts = revealUrl.split("/reveal/");
  expect(parts).toHaveLength(2);
  return parts[1]!;
}

function assertSingleHamiltonianCycle(participants: readonly PublicParticipant[]): void {
  const n = participants.length;
  expect(n).toBeGreaterThanOrEqual(3);
  const byGiver = new Map<string, string>();
  const recipients = new Set<string>();
  for (const p of participants) {
    expect(p.assignment).not.toBeNull();
    expect(p.assignment!.recipientId).not.toBe(p.id);
    byGiver.set(p.id, p.assignment!.recipientId);
    recipients.add(p.assignment!.recipientId);
  }
  expect(recipients.size).toBe(n);

  const visited = new Set<string>();
  let curr = participants[0]!.id;
  while (!visited.has(curr)) {
    visited.add(curr);
    curr = byGiver.get(curr)!;
  }
  expect(visited.size).toBe(n);
  expect(curr).toBe(participants[0]!.id);
}

async function createDrawnList(
  ctx: Awaited<ReturnType<typeof createTestApp>>,
  people: ReadonlyArray<{ name: string; email: string; giftHint?: string }>,
) {
  const createRes = await ctx.app.request("/api/v1/lists", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Post-Draw Family Exchange",
      exchangeDate: "2026-12-24",
      budget: "$40",
      description: "Ho ho ho!",
      passphrase: "reindeer-post-draw-pass",
    }),
  });
  expect(createRes.status).toBe(201);
  const cookieHeader = `${ORGANIZER_SESSION_COOKIE_NAME}=${extractSessionCookieValue(createRes)}`;
  const createdList = await createRes.json() as PublicList;

  for (const person of people) {
    const res = await ctx.app.request(`/api/v1/lists/${createdList.id}/participants`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Cookie": cookieHeader },
      body: JSON.stringify(person),
    });
    expect(res.status).toBe(201);
  }

  const drawRes = await ctx.app.request(`/api/v1/lists/${createdList.id}/draw`, {
    method: "POST",
    headers: { Cookie: cookieHeader },
  });
  expect(drawRes.status).toBe(200);
  const drawnList = await drawRes.json() as PublicList;

  const queue = ctx.container.queue as MemoryQueueAdapter;
  await queue.drain();

  const memoryEmail = ctx.container.email as MemoryEmailAdapter;
  memoryEmail.clear();

  const tokenByParticipantId = new Map<string, string>();
  for (const p of drawnList.participants) {
    const linkRes = await ctx.app.request(
      `/api/v1/lists/${drawnList.id}/participants/${p.id}/reveal-link`,
      { headers: { Cookie: cookieHeader } },
    );
    expect(linkRes.status).toBe(200);
    const { revealUrl } = await linkRes.json() as { revealUrl: string };
    tokenByParticipantId.set(p.id, extractTokenFromRevealUrl(revealUrl));
  }

  return { list: drawnList, cookieHeader, tokenByParticipantId, queue, memoryEmail };
}

describe("post-draw mutations (Cycle Splice, Cycle Collapse, Drawn Edit, Redraw, Reset)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  it("performs transactional Cycle Splice on late add (preferring unrevealed giver, rotating token, revoking old link, emailing newcomer + affected giver, and publishing list_updated)", async () => {
    const ctx = await createTestApp({ APP_PUBLIC_URL: "https://santa.example.com" });
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader, tokenByParticipantId, queue, memoryEmail } = await createDrawnList(
      ctx,
      [
        { name: "Clara", email: "clara@example.com", giftHint: "Wool socks" },
        { name: "Mateus", email: "mateus@example.com" },
        { name: "Sofia", email: "sofia@example.com" },
      ],
    );

    // Reveal 2 out of 3 participants so only 1 unrevealed giver remains -> deterministic preference!
    const clara = list.participants.find(p => p.name === "Clara")!;
    const mateus = list.participants.find(p => p.name === "Mateus")!;
    const sofia = list.participants.find(p => p.name === "Sofia")!;

    for (const revealedPerson of [clara, mateus]) {
      const unwrapRes = await ctx.app.request(
        `/api/v1/reveal/${tokenByParticipantId.get(revealedPerson.id)!}/unwrap`,
        { method: "POST" },
      );
      expect(unwrapRes.status).toBe(200);
    }

    const events: Array<{ action: string; data?: unknown }> = [];
    const unsubscribe = await ctx.container.pubsub.subscribe(listRealtimeTopic(list.id), (ev) => {
      events.push(ev);
    });

    const oldSofiaToken = tokenByParticipantId.get(sofia.id)!;
    const oldSofiaRecipientId = sofia.assignment!.recipientId;

    // Late add Lucas in Drawn state
    const addRes = await ctx.app.request(`/api/v1/lists/${list.id}/participants`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Cookie": cookieHeader },
      body: JSON.stringify({
        name: "Lucas",
        email: "  LUCAS@Example.COM ",
        giftHint: "Coffee beans",
      }),
    });
    expect(addRes.status).toBe(201);
    expect(addRes.headers.get("cache-control")).toBe("private, no-store");

    const created = await addRes.json() as CreateParticipantResponse;
    expect(created.name).toBe("Lucas");
    expect(created.email).toBe("lucas@example.com");
    expect(created.giftHint).toBe("Coffee beans");
    expect(created.assignment).not.toBeNull();
    expect(created.assignment!.recipientId).toBe(oldSofiaRecipientId);
    expect(created.assignment!.emailStatus).toBe("pending");
    expect(created.affectedGiver).toEqual({
      id: sofia.id,
      name: "Sofia",
      wasRevealed: false,
    });

    // Old reveal link for Sofia is immediately revoked (404)!
    const oldLinkRes = await ctx.app.request(`/api/v1/reveal/${oldSofiaToken}`);
    expect(oldLinkRes.status).toBe(404);

    // Unaffected participants' reveal links still work!
    const claraLinkRes = await ctx.app.request(`/api/v1/reveal/${tokenByParticipantId.get(clara.id)!}`);
    expect(claraLinkRes.status).toBe(200);

    // Inspect newly queued waiting jobs: exactly 2 (initial for Lucas, updated for Sofia)
    const jobs = queue.getJobs().filter(j => j.status === "waiting");
    expect(jobs).toHaveLength(2);
    const lucasJob = jobs.find(j => (j.data as { participantId: string }).participantId === created.id);
    const sofiaJob = jobs.find(j => (j.data as { participantId: string }).participantId === sofia.id);
    expect(lucasJob?.name).toBe(SEND_REVEAL_INVITE_JOB.name);
    expect(lucasJob?.data).toMatchObject({ noticeType: "initial", deliveryVersion: 1 });
    expect(sofiaJob?.name).toBe(SEND_REVEAL_INVITE_JOB.name);
    expect(sofiaJob?.data).toMatchObject({ noticeType: "updated", deliveryVersion: 2 });

    await queue.drain();
    const sent = memoryEmail.getSentMessages();
    expect(sent).toHaveLength(2);
    expect(sent.map(m => m.to).sort()).toEqual(["lucas@example.com", "sofia@example.com"]);

    // Verify full 4-person Hamiltonian cycle and Sofia now gives to Lucas
    const listRes = await ctx.app.request(`/api/v1/lists/${list.id}`, {
      headers: { Cookie: cookieHeader },
    });
    expect(listRes.status).toBe(200);
    const updatedList = await listRes.json() as PublicList;
    expect(updatedList.participants).toHaveLength(4);
    assertSingleHamiltonianCycle(updatedList.participants);

    const updatedSofia = updatedList.participants.find(p => p.id === sofia.id)!;
    expect(updatedSofia.assignment?.recipientId).toBe(created.id);
    expect(updatedSofia.assignment?.revealedAt).toBeNull();
    expect(updatedSofia.assignment?.emailStatus).toBe("sent");

    // PubSub received list_updated event
    expect(events.some(e => e.action === "list_updated")).toBe(true);

    // Now reveal ALL 4 participants, then add a 5th -> affectedGiver must report wasRevealed: true & reset revealedAt = null
    for (const p of updatedList.participants) {
      if (p.assignment?.revealedAt === null) {
        const linkRes = await ctx.app.request(
          `/api/v1/lists/${list.id}/participants/${p.id}/reveal-link`,
          { headers: { Cookie: cookieHeader } },
        );
        const { revealUrl } = await linkRes.json() as { revealUrl: string };
        const unwrapRes = await ctx.app.request(
          `/api/v1/reveal/${extractTokenFromRevealUrl(revealUrl)}/unwrap`,
          { method: "POST" },
        );
        expect(unwrapRes.status).toBe(200);
      }
    }

    const addFifthRes = await ctx.app.request(`/api/v1/lists/${list.id}/participants`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Cookie": cookieHeader },
      body: JSON.stringify({ name: "Helena", email: "helena@example.com" }),
    });
    expect(addFifthRes.status).toBe(201);
    const fifth = await addFifthRes.json() as CreateParticipantResponse;
    expect(fifth.affectedGiver?.wasRevealed).toBe(true);

    const afterFifthRes = await ctx.app.request(`/api/v1/lists/${list.id}`, {
      headers: { Cookie: cookieHeader },
    });
    const afterFifth = await afterFifthRes.json() as PublicList;
    assertSingleHamiltonianCycle(afterFifth.participants);
    const reAssigned = afterFifth.participants.find(p => p.id === fifth.affectedGiver!.id)!;
    expect(reAssigned.assignment?.revealedAt).toBeNull();

    // Duplicate email in drawn state still returns 409 DUPLICATE_EMAIL
    const dupRes = await ctx.app.request(`/api/v1/lists/${list.id}/participants`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Cookie": cookieHeader },
      body: JSON.stringify({ name: "Helena Dup", email: "HELENA@example.com" }),
    });
    expect(dupRes.status).toBe(409);
    expect(await dupRes.json()).toMatchObject({ error: { code: "DUPLICATE_EMAIL" } });

    await unsubscribe();
  });

  it("performs transactional Cycle Collapse when n >= 4 and rejects deletion with 409 MIN_PARTICIPANTS_DRAWN when n == 3", async () => {
    const ctx = await createTestApp({ APP_PUBLIC_URL: "https://santa.example.com" });
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader, tokenByParticipantId, queue, memoryEmail } = await createDrawnList(
      ctx,
      [
        { name: "Clara", email: "clara@example.com" },
        { name: "Mateus", email: "mateus@example.com" },
        { name: "Sofia", email: "sofia@example.com" },
        { name: "Lucas", email: "lucas@example.com" },
      ],
    );

    const removed = list.participants.find(p => p.name === "Lucas")!;
    const affectedGiver = list.participants.find(p => p.assignment!.recipientId === removed.id)!;
    const expectedNewRecipientId = removed.assignment!.recipientId;

    // Have affectedGiver unwrap BEFORE collapse to verify wasRevealed=true and revealedAt reset to null
    const unwrapRes = await ctx.app.request(
      `/api/v1/reveal/${tokenByParticipantId.get(affectedGiver.id)!}/unwrap`,
      { method: "POST" },
    );
    expect(unwrapRes.status).toBe(200);

    const oldAffectedToken = tokenByParticipantId.get(affectedGiver.id)!;
    const oldRemovedToken = tokenByParticipantId.get(removed.id)!;

    const events: Array<{ action: string }> = [];
    const unsubscribe = await ctx.container.pubsub.subscribe(listRealtimeTopic(list.id), (ev) => {
      events.push(ev);
    });

    // Delete Lucas at n = 4 -> Cycle Collapse
    const deleteRes = await ctx.app.request(
      `/api/v1/lists/${list.id}/participants/${removed.id}`,
      { method: "DELETE", headers: { Cookie: cookieHeader } },
    );
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.headers.get("cache-control")).toBe("private, no-store");
    const deleteBody = await deleteRes.json() as DeleteParticipantResponse;
    expect(deleteBody).toEqual({
      deletedParticipantId: removed.id,
      affectedGiver: {
        id: affectedGiver.id,
        name: affectedGiver.name,
        wasRevealed: true,
      },
    });

    // Both removed participant's link AND affectedGiver's old link are revoked (404)
    expect((await ctx.app.request(`/api/v1/reveal/${oldRemovedToken}`)).status).toBe(404);
    expect((await ctx.app.request(`/api/v1/reveal/${oldAffectedToken}`)).status).toBe(404);

    // Exactly 1 updated email queued for affectedGiver
    const jobs = queue.getJobs().filter(j => j.status === "waiting");
    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.data).toMatchObject({
      participantId: affectedGiver.id,
      noticeType: "updated",
      deliveryVersion: 2,
    });
    await queue.drain();
    expect(memoryEmail.getSentMessages()).toHaveLength(1);
    expect(memoryEmail.getSentMessages()[0]?.to).toBe(affectedGiver.email);

    // Remaining 3 participants form a valid single cycle and G -> R directly with revealedAt = null
    const afterCollapseRes = await ctx.app.request(`/api/v1/lists/${list.id}`, {
      headers: { Cookie: cookieHeader },
    });
    const afterCollapse = await afterCollapseRes.json() as PublicList;
    expect(afterCollapse.participants).toHaveLength(3);
    assertSingleHamiltonianCycle(afterCollapse.participants);

    const updatedGiver = afterCollapse.participants.find(p => p.id === affectedGiver.id)!;
    expect(updatedGiver.assignment?.recipientId).toBe(expectedNewRecipientId);
    expect(updatedGiver.assignment?.revealedAt).toBeNull();
    expect(updatedGiver.assignment?.emailStatus).toBe("sent");
    expect(events.some(e => e.action === "list_updated")).toBe(true);

    // Attempting to delete another participant at n == 3 -> 409 MIN_PARTICIPANTS_DRAWN
    const blockedDeleteRes = await ctx.app.request(
      `/api/v1/lists/${list.id}/participants/${affectedGiver.id}`,
      { method: "DELETE", headers: { Cookie: cookieHeader } },
    );
    expect(blockedDeleteRes.status).toBe(409);
    expect(await blockedDeleteRes.json()).toMatchObject({
      error: { code: "MIN_PARTICIPANTS_DRAWN" },
    });

    // Verify roster still has all 3 intact
    const stillThreeRes = await ctx.app.request(`/api/v1/lists/${list.id}`, {
      headers: { Cookie: cookieHeader },
    });
    expect((await stillThreeRes.json() as PublicList).participants).toHaveLength(3);

    await unsubscribe();
  });

  it("edits name/giftHint in Drawn state with zero rotation/emails, while editing email rotates token, revokes old link, aborts stale queued jobs, and sends fresh invite", async () => {
    const ctx = await createTestApp({ APP_PUBLIC_URL: "https://santa.example.com" });
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader, tokenByParticipantId, queue, memoryEmail } = await createDrawnList(
      ctx,
      [
        { name: "Clara", email: "clara@example.com", giftHint: "Old hint" },
        { name: "Mateus", email: "mateus@example.com" },
        { name: "Sofia", email: "sofia@example.com" },
      ],
    );

    const clara = list.participants.find(p => p.name === "Clara")!;
    const oldClaraToken = tokenByParticipantId.get(clara.id)!;

    // Unwrap Clara first
    expect((await ctx.app.request(`/api/v1/reveal/${oldClaraToken}/unwrap`, { method: "POST" })).status).toBe(200);

    // 1. Edit Clara's name + giftHint + same email (different casing) -> ZERO rotation, ZERO emails, revealedAt preserved!
    const editMetaRes = await ctx.app.request(
      `/api/v1/lists/${list.id}/participants/${clara.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "Cookie": cookieHeader },
        body: JSON.stringify({
          name: "Clara G.",
          email: "  CLARA@EXAMPLE.COM ",
          giftHint: "Cozy wool scarf",
        }),
      },
    );
    expect(editMetaRes.status).toBe(200);
    const metaUpdated = await editMetaRes.json() as PublicParticipant;
    expect(metaUpdated.name).toBe("Clara G.");
    expect(metaUpdated.giftHint).toBe("Cozy wool scarf");
    expect(metaUpdated.assignment).not.toBeNull();
    expect(metaUpdated.assignment!.revealedAt).not.toBeNull();
    expect(metaUpdated.assignment!.emailStatus).toBe("sent");
    expect(queue.getJobs().filter(j => j.status === "waiting")).toHaveLength(0);

    // Old reveal token still works and shows updated giverName!
    const stillValidReveal = await ctx.app.request(`/api/v1/reveal/${oldClaraToken}`);
    expect(stillValidReveal.status).toBe(200);
    expect((await stillValidReveal.json() as { giverName: string }).giverName).toBe("Clara G.");

    // 2. Edit Clara's email to a new address -> rotates token, revokes old link, resets revealedAt & emailStatus, queues fresh invite!
    // Also queue a stale job at deliveryVersion 1 first to verify optimistic worker abort!
    await queue.enqueue(SEND_REVEAL_INVITE_JOB, {
      listId: list.id,
      participantId: clara.id,
      deliveryVersion: 1,
      noticeType: "initial",
    });

    const editEmailRes = await ctx.app.request(
      `/api/v1/lists/${list.id}/participants/${clara.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "Cookie": cookieHeader },
        body: JSON.stringify({ email: "clara.new@example.com" }),
      },
    );
    expect(editEmailRes.status).toBe(200);
    const emailUpdated = await editEmailRes.json() as PublicParticipant;
    expect(emailUpdated.email).toBe("clara.new@example.com");
    expect(emailUpdated.assignment?.emailStatus).toBe("pending");
    expect(emailUpdated.assignment?.revealedAt).toBeNull();

    // Old reveal link is immediately revoked (404)!
    expect((await ctx.app.request(`/api/v1/reveal/${oldClaraToken}`)).status).toBe(404);

    // Drain queue: stale v1 job aborts cleanly, only v2 job sends email to clara.new@example.com!
    await queue.drain();
    const sent = memoryEmail.getSentMessages();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe("clara.new@example.com");

    // New reveal link works cleanly!
    const newLinkRes = await ctx.app.request(
      `/api/v1/lists/${list.id}/participants/${clara.id}/reveal-link`,
      { headers: { Cookie: cookieHeader } },
    );
    expect(newLinkRes.status).toBe(200);
    const { revealUrl } = await newLinkRes.json() as { revealUrl: string };
    const newRevealRes = await ctx.app.request(`/api/v1/reveal/${extractTokenFromRevealUrl(revealUrl)}`);
    expect(newRevealRes.status).toBe(200);
    expect((await newRevealRes.json() as { revealed: boolean }).revealed).toBe(false);
  });

  it("supports Redraw All (rotates all tokens, resets reveals, aborts prior queued jobs, enqueues updated notices) and Reset to Draft (revokes all links, returns to draft)", async () => {
    const ctx = await createTestApp({ APP_PUBLIC_URL: "https://santa.example.com" });
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader, tokenByParticipantId, queue, memoryEmail } = await createDrawnList(
      ctx,
      [
        { name: "Clara", email: "clara@example.com" },
        { name: "Mateus", email: "mateus@example.com" },
        { name: "Sofia", email: "sofia@example.com" },
      ],
    );

    // Unwrap Clara before redraw
    const clara = list.participants[0]!;
    expect((await ctx.app.request(`/api/v1/reveal/${tokenByParticipantId.get(clara.id)!}/unwrap`, { method: "POST" })).status).toBe(200);

    // Inject a stale v1 job before redraw to prove deliveryVersion increments across redraw!
    await queue.enqueue(SEND_REVEAL_INVITE_JOB, {
      listId: list.id,
      participantId: clara.id,
      deliveryVersion: 1,
      noticeType: "initial",
    });

    const events: Array<{ action: string; data?: unknown }> = [];
    const unsubscribe = await ctx.container.pubsub.subscribe(listRealtimeTopic(list.id), (ev) => {
      events.push(ev);
    });

    // POST /api/v1/lists/:id/redraw
    const redrawRes = await ctx.app.request(`/api/v1/lists/${list.id}/redraw`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
    });
    expect(redrawRes.status).toBe(200);
    expect(redrawRes.headers.get("cache-control")).toBe("private, no-store");
    const redrawn = await redrawRes.json() as PublicList;
    expect(redrawn.status).toBe("drawn");
    assertSingleHamiltonianCycle(redrawn.participants);
    for (const p of redrawn.participants) {
      expect(p.assignment?.revealedAt).toBeNull();
      expect(p.assignment?.emailStatus).toBe("pending");
    }

    // All old tokens are immediately revoked (404)
    for (const oldToken of tokenByParticipantId.values()) {
      expect((await ctx.app.request(`/api/v1/reveal/${oldToken}`)).status).toBe(404);
    }

    // Drain queue: stale v1 job skipped, 3 fresh v2 updated emails sent
    await queue.drain();
    const sentAfterRedraw = memoryEmail.getSentMessages();
    expect(sentAfterRedraw).toHaveLength(3);
    memoryEmail.clear();

    // Capture redrawn tokens before reset
    const redrawnTokens: string[] = [];
    for (const p of redrawn.participants) {
      const linkRes = await ctx.app.request(
        `/api/v1/lists/${list.id}/participants/${p.id}/reveal-link`,
        { headers: { Cookie: cookieHeader } },
      );
      const { revealUrl } = await linkRes.json() as { revealUrl: string };
      redrawnTokens.push(extractTokenFromRevealUrl(revealUrl));
    }

    // POST /api/v1/lists/:id/reset
    const resetRes = await ctx.app.request(`/api/v1/lists/${list.id}/reset`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
    });
    expect(resetRes.status).toBe(200);
    expect(resetRes.headers.get("cache-control")).toBe("private, no-store");
    const resetList = await resetRes.json() as PublicList;
    expect(resetList.status).toBe("draft");
    expect(resetList.participants).toHaveLength(3);
    for (const p of resetList.participants) {
      expect(p.assignment).toBeNull();
    }

    // All redrawn tokens are immediately revoked (404)
    for (const token of redrawnTokens) {
      expect((await ctx.app.request(`/api/v1/reveal/${token}`)).status).toBe(404);
    }

    // Calling redraw or reset on a draft list rejects with 409 LIST_NOT_DRAWN
    const redrawDraftRes = await ctx.app.request(`/api/v1/lists/${list.id}/redraw`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
    });
    expect(redrawDraftRes.status).toBe(409);
    expect(await redrawDraftRes.json()).toMatchObject({ error: { code: "LIST_NOT_DRAWN" } });

    const resetDraftRes = await ctx.app.request(`/api/v1/lists/${list.id}/reset`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
    });
    expect(resetDraftRes.status).toBe(409);
    expect(await resetDraftRes.json()).toMatchObject({ error: { code: "LIST_NOT_DRAWN" } });

    // Unauthenticated redraw/reset -> 401 LIST_LOCKED
    expect((await ctx.app.request(`/api/v1/lists/${list.id}/redraw`, { method: "POST" })).status).toBe(401);
    expect((await ctx.app.request(`/api/v1/lists/${list.id}/reset`, { method: "POST" })).status).toBe(401);

    expect(events.filter(e => e.action === "list_updated").length).toBeGreaterThanOrEqual(2);
    await unsubscribe();
  });

  it("binds delivery jobs to assignmentId so a stale Draw #1 worker aborts cleanly after Reset -> Draw #2, preserves LIST_NOT_DRAWN error code, and resets lastEmailSentAt on rotation", async () => {
    const ctx = await createTestApp({ APP_PUBLIC_URL: "https://santa.example.com" });
    cleanups.push(ctx.cleanup);

    const { list, cookieHeader, queue, memoryEmail } = await createDrawnList(
      ctx,
      [
        { name: "Clara", email: "clara@example.com" },
        { name: "Mateus", email: "mateus@example.com" },
        { name: "Sofia", email: "sofia@example.com" },
      ],
    );

    const clara = list.participants.find(p => p.name === "Clara")!;
    const draw1Assignment = await ctx.container.assignmentsRepo.findByGiver(list.id, clara.id);
    expect(draw1Assignment).not.toBeNull();

    // 1. Reset to Draft, then Draw #2 (creates brand-new assignment ID with deliveryVersion = 1)
    expect((await ctx.app.request(`/api/v1/lists/${list.id}/reset`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
    })).status).toBe(200);

    // Calling spliceParticipant on a Draft list must preserve LIST_NOT_DRAWN (never rewrite to DUPLICATE_EMAIL!)
    await expect(
      ctx.container.assignmentsRepo.spliceParticipant({
        listId: list.id,
        participant: { name: "Race Person", email: "race@example.com", giftHint: null },
        planSplice: () => {
          throw new Error("should not reach planSplice");
        },
      }),
    ).rejects.toMatchObject({ code: "LIST_NOT_DRAWN" });

    expect((await ctx.app.request(`/api/v1/lists/${list.id}/draw`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
    })).status).toBe(200);

    const draw2Assignment = await ctx.container.assignmentsRepo.findByGiver(list.id, clara.id);
    expect(draw2Assignment).not.toBeNull();
    expect(draw2Assignment!.id).not.toBe(draw1Assignment!.id);
    expect(draw2Assignment!.deliveryVersion).toBe(1);

    // Simulate an in-flight Draw #1 worker finishing AFTER Draw #2 committed (same giverId, same deliveryVersion=1, stale assignmentId!)
    const staleOverwrite = await ctx.container.assignmentsRepo.completeDeliveryOptimistic({
      assignmentId: draw1Assignment!.id,
      listId: list.id,
      participantId: clara.id,
      deliveryVersion: 1,
      status: "sent",
      sentAt: new Date(),
    });
    expect(staleOverwrite).toBe(false);

    // And an un-drained queued job carrying Draw #1's assignmentId must abort pre-send without duplicating or overwriting!
    await queue.enqueue(SEND_REVEAL_INVITE_JOB, {
      assignmentId: draw1Assignment!.id,
      listId: list.id,
      participantId: clara.id,
      deliveryVersion: 1,
      noticeType: "initial",
    });

    await queue.drain();
    // Only the 3 Draw #2 invites were sent (not the stale Draw #1 job!)
    expect(memoryEmail.getSentMessages()).toHaveLength(3);

    // 2. Verify lastEmailSentAt is reset to null on email rotation so failed delivery is immediately retryable
    const editRes = await ctx.app.request(`/api/v1/lists/${list.id}/participants/${clara.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "Cookie": cookieHeader },
      body: JSON.stringify({ email: "clara.fresh@example.com" }),
    });
    expect(editRes.status).toBe(200);
    const rotated = await editRes.json() as PublicParticipant;
    expect(rotated.assignment?.lastEmailSentAt).toBeNull();
  });
});
