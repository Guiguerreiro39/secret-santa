import type {
  GeneratedRevealToken,
  RevealTokenCryptoPort,
} from "@/core/ports/reveal-token-crypto";
import { Buffer } from "node:buffer";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
} from "node:crypto";

const REVEAL_TOKEN_HKDF_INFO = "secret-santa:reveal-token:v1";
const REVEAL_TOKEN_BYTES = 32;
const AES_GCM_IV_BYTES = 12;
const AES_GCM_TAG_BYTES = 16;
const ENVELOPE_VERSION = "v1";
const BASE64URL_PATTERN = /^[\w-]+$/;

export interface CryptoRevealTokenOptions {
  appSecret: string;
}

const MIN_APP_SECRET_LENGTH = 32;

export class CryptoRevealTokenAdapter implements RevealTokenCryptoPort {
  private readonly encryptionKey: Buffer;

  constructor(options: CryptoRevealTokenOptions) {
    if (!options.appSecret || options.appSecret.length < MIN_APP_SECRET_LENGTH) {
      throw new Error(`appSecret must be at least ${MIN_APP_SECRET_LENGTH} characters`);
    }
    this.encryptionKey = Buffer.from(
      hkdfSync(
        "sha256",
        Buffer.from(options.appSecret, "utf8"),
        Buffer.alloc(0),
        Buffer.from(REVEAL_TOKEN_HKDF_INFO, "utf8"),
        32,
      ),
    );
  }

  generateToken(): GeneratedRevealToken {
    const token = randomBytes(REVEAL_TOKEN_BYTES).toString("base64url");
    return {
      token,
      tokenHash: this.hashToken(token),
      tokenEncrypted: this.encryptToken(token),
    };
  }

  hashToken(token: string): string {
    return createHash("sha256").update(token, "utf8").digest("hex");
  }

  encryptToken(token: string): string {
    const iv = randomBytes(AES_GCM_IV_BYTES);
    const cipher = createCipheriv("aes-256-gcm", this.encryptionKey, iv);
    const ciphertext = Buffer.concat([
      cipher.update(token, "utf8"),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    return [
      ENVELOPE_VERSION,
      iv.toString("base64url"),
      authTag.toString("base64url"),
      ciphertext.toString("base64url"),
    ].join(".");
  }

  decryptToken(encrypted: string): string {
    const parts = encrypted.split(".");
    if (parts.length !== 4 || parts[0] !== ENVELOPE_VERSION) {
      throw new Error("Invalid encrypted reveal token envelope");
    }

    const [, ivEncoded, tagEncoded, cipherEncoded] = parts;
    if (
      !ivEncoded
      || !tagEncoded
      || !cipherEncoded
      || !BASE64URL_PATTERN.test(ivEncoded)
      || !BASE64URL_PATTERN.test(tagEncoded)
      || !BASE64URL_PATTERN.test(cipherEncoded)
    ) {
      throw new Error("Malformed encrypted reveal token encoding");
    }

    const iv = Buffer.from(ivEncoded, "base64url");
    const authTag = Buffer.from(tagEncoded, "base64url");
    const ciphertext = Buffer.from(cipherEncoded, "base64url");

    if (iv.length !== AES_GCM_IV_BYTES || authTag.length !== AES_GCM_TAG_BYTES) {
      throw new Error("Invalid encrypted reveal token parameters");
    }

    const decipher = createDecipheriv("aes-256-gcm", this.encryptionKey, iv);
    decipher.setAuthTag(authTag);

    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return plaintext.toString("utf8");
  }
}
