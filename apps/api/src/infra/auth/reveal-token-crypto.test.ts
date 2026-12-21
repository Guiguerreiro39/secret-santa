import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { CryptoRevealTokenAdapter } from "./reveal-token-crypto";

const SECRET_A = "test-secret-santa-app-secret-key-0000000000000001";
const SECRET_B = "test-secret-santa-app-secret-key-0000000000000002";

describe("cryptoRevealTokenAdapter", () => {
  it("generates 256-bit base64url reveal tokens with deterministic SHA-256 hex hashes and round-trip encryption", () => {
    const cryptoAdapter = new CryptoRevealTokenAdapter({ appSecret: SECRET_A });
    const generated = cryptoAdapter.generateToken();

    // 32 random bytes base64url encoded is 43 URL-safe characters
    expect(generated.token).toMatch(/^[\w-]{43}$/);
    expect(generated.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(cryptoAdapter.hashToken(generated.token)).toBe(generated.tokenHash);
    expect(generated.tokenEncrypted).not.toContain(generated.token);
    expect(cryptoAdapter.decryptToken(generated.tokenEncrypted)).toBe(generated.token);
  });

  it("uses unique IVs so encrypting the same token twice produces distinct ciphertexts", () => {
    const cryptoAdapter = new CryptoRevealTokenAdapter({ appSecret: SECRET_A });
    const token = cryptoAdapter.generateToken().token;

    const first = cryptoAdapter.encryptToken(token);
    const second = cryptoAdapter.encryptToken(token);
    expect(first).not.toBe(second);
    expect(cryptoAdapter.decryptToken(first)).toBe(token);
    expect(cryptoAdapter.decryptToken(second)).toBe(token);
  });

  it("rejects tampered ciphertext, malformed envelopes, and decryption with a different APP_SECRET", () => {
    const adapterA = new CryptoRevealTokenAdapter({ appSecret: SECRET_A });
    const adapterB = new CryptoRevealTokenAdapter({ appSecret: SECRET_B });

    const { tokenEncrypted } = adapterA.generateToken();

    // Wrong key
    expect(() => adapterB.decryptToken(tokenEncrypted)).toThrow();

    // Tampered ciphertext character
    const parts = tokenEncrypted.split(".");
    expect(parts).toHaveLength(4);
    const flippedCipher = parts[3]!.startsWith("A")
      ? `B${parts[3]!.slice(1)}`
      : `A${parts[3]!.slice(1)}`;
    const tampered = `${parts[0]}.${parts[1]}.${parts[2]}.${flippedCipher}`;
    expect(() => adapterA.decryptToken(tampered)).toThrow();

    // Malformed payloads
    expect(() => adapterA.decryptToken("")).toThrow();
    expect(() => adapterA.decryptToken("v2.abc.def.ghi")).toThrow();
    expect(() => adapterA.decryptToken("not-valid")).toThrow();

    // Weak constructor secret rejected
    expect(() => new CryptoRevealTokenAdapter({ appSecret: "" })).toThrow(/at least 32/i);
    expect(() => new CryptoRevealTokenAdapter({ appSecret: "short-secret" })).toThrow(/at least 32/i);
  });

  it("property: encryptToken -> decryptToken round-trips arbitrary non-empty strings across distinct APP_SECRETs", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 32, maxLength: 96 }),
        fc.string({ minLength: 1, maxLength: 128 }),
        (appSecret, plaintext) => {
          const adapter = new CryptoRevealTokenAdapter({ appSecret });
          const encrypted = adapter.encryptToken(plaintext);
          const decrypted = adapter.decryptToken(encrypted);
          expect(decrypted).toBe(plaintext);

          const hash1 = adapter.hashToken(plaintext);
          const hash2 = adapter.hashToken(decrypted);
          expect(hash1).toBe(hash2);
          expect(hash1).toMatch(/^[0-9a-f]{64}$/);
        },
      ),
      { numRuns: 150 },
    );
  });
});
