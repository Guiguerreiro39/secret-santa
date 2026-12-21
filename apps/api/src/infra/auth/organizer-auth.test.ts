import { describe, expect, it } from "vitest";

import {
  ORGANIZER_SESSION_MAX_LISTS,
  ORGANIZER_SESSION_TTL_MS,
} from "@/core/ports/organizer-auth";
import { CryptoOrganizerAuthAdapter } from "./organizer-auth";

const TEST_SECRET = "test-secret-santa-signing-key-must-be-at-least-32-chars";

describe("crypto organizer auth adapter", () => {
  it("hashes passphrases with per-list random 16-byte salts using scrypt and verifies with timingSafeEqual", async () => {
    const auth = new CryptoOrganizerAuthAdapter({ appSecret: TEST_SECRET });

    const first = await auth.hashPassphrase("jingle-bells-2026");
    const second = await auth.hashPassphrase("jingle-bells-2026");

    expect(first.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(second.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(first.salt).not.toBe(second.salt);
    expect(first.hash).not.toBe(second.hash);
    expect(first.hash).toMatch(/^[0-9a-f]{128}$/);

    await expect(auth.verifyPassphrase("jingle-bells-2026", first.hash, first.salt)).resolves.toBe(true);
    await expect(auth.verifyPassphrase("wrong-passphrase", first.hash, first.salt)).resolves.toBe(false);
    await expect(auth.verifyPassphrase("jingle-bells-2026", "not-valid-hex", first.salt)).resolves.toBe(false);
    await expect(auth.verifyPassphrase("jingle-bells-2026", first.hash, "bad-salt")).resolves.toBe(false);
  });

  it("signs versioned HMAC-SHA256 session tokens, enforces 7-day TTL, caps at 10 lists, and isolates tampering", () => {
    const auth = new CryptoOrganizerAuthAdapter({ appSecret: TEST_SECRET });
    const otherAuth = new CryptoOrganizerAuthAdapter({
      appSecret: "different-secret-santa-signing-key-at-least-32-chars",
    });

    const baseNow = 1_766_000_000_000;
    const unlocked1 = auth.unlockList(undefined, "list-1", baseNow);
    expect(unlocked1.payload).toEqual({
      v: 1,
      lists: [{ id: "list-1", exp: baseNow + ORGANIZER_SESSION_TTL_MS }],
    });
    expect(auth.hasListAccess(unlocked1.token, "list-1", baseNow)).toBe(true);
    expect(auth.hasListAccess(unlocked1.token, "list-2", baseNow)).toBe(false);

    // Different APP_SECRET rejects the token
    expect(otherAuth.verifySession(unlocked1.token, baseNow)).toBeNull();

    // Tampered token is rejected
    const [encodedPayload, sig] = unlocked1.token.split(".");
    const tamperedSig = `${sig.slice(0, -1)}${sig.endsWith("A") ? "B" : "A"}`;
    expect(auth.verifySession(`${encodedPayload}.${tamperedSig}`, baseNow)).toBeNull();
    expect(auth.verifySession("malformed-token", baseNow)).toBeNull();

    // Expired entry denies access
    expect(auth.hasListAccess(unlocked1.token, "list-1", baseNow + ORGANIZER_SESSION_TTL_MS)).toBe(false);
    expect(auth.verifySession(unlocked1.token, baseNow + ORGANIZER_SESSION_TTL_MS)).toEqual({
      v: 1,
      lists: [],
    });

    // Cap at 10 most recently unlocked lists
    let token: string | undefined = unlocked1.token;
    for (let i = 2; i <= 12; i++) {
      const next = auth.unlockList(token, `list-${i}`, baseNow + i * 1000);
      token = next.token;
    }

    const parsed = auth.verifySession(token, baseNow + 20_000);
    expect(parsed?.lists).toHaveLength(ORGANIZER_SESSION_MAX_LISTS);
    expect(parsed?.lists.map(e => e.id)).toEqual([
      "list-3",
      "list-4",
      "list-5",
      "list-6",
      "list-7",
      "list-8",
      "list-9",
      "list-10",
      "list-11",
      "list-12",
    ]);
    expect(auth.hasListAccess(token, "list-1", baseNow + 20_000)).toBe(false);
    expect(auth.hasListAccess(token, "list-12", baseNow + 20_000)).toBe(true);
  });

  it("removes only the targeted list on lockList and returns null token when no lists remain", () => {
    const auth = new CryptoOrganizerAuthAdapter({ appSecret: TEST_SECRET });
    const now = 1_766_000_000_000;

    const first = auth.unlockList(undefined, "list-a", now);
    const second = auth.unlockList(first.token, "list-b", now + 1000);

    const afterLockA = auth.lockList(second.token, "list-a", now + 2000);
    expect(afterLockA.token).not.toBeNull();
    expect(auth.hasListAccess(afterLockA.token ?? undefined, "list-a", now + 2000)).toBe(false);
    expect(auth.hasListAccess(afterLockA.token ?? undefined, "list-b", now + 2000)).toBe(true);

    const afterLockB = auth.lockList(afterLockA.token ?? undefined, "list-b", now + 3000);
    expect(afterLockB.token).toBeNull();
    expect(afterLockB.payload).toEqual({ v: 1, lists: [] });
  });

  it("rejects empty or short appSecret values in constructor", () => {
    expect(() => new CryptoOrganizerAuthAdapter({ appSecret: "" })).toThrow(/at least 32/i);
    expect(() => new CryptoOrganizerAuthAdapter({ appSecret: "too-short-secret" })).toThrow(/at least 32/i);
  });
});
