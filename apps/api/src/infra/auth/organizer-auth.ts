import type {
  HashedPassphrase,
  OrganizerAuthPort,
  OrganizerSessionPayload,
} from "@/core/ports/organizer-auth";
import { Buffer } from "node:buffer";
import {
  createHmac,
  hkdfSync,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";

import {
  ORGANIZER_SESSION_MAX_LISTS,
  ORGANIZER_SESSION_TTL_MS,
} from "@/core/ports/organizer-auth";

const SCRYPT_KEYLEN = 64;
const SCRYPT_SALT_BYTES = 16;
const SCRYPT_OPTIONS = {
  N: 16_384,
  r: 8,
  p: 1,
} as const;

const SESSION_HKDF_INFO = "secret-santa:organizer-session:v1";
const HEX_HASH_PATTERN = /^[0-9a-f]{128}$/i;
const HEX_SALT_PATTERN = /^[0-9a-f]{32}$/i;
const BASE64URL_PATTERN = /^[\w-]+$/;

const OrganizerSessionPayloadSchema = z.object({
  v: z.literal(1),
  lists: z.array(
    z.object({
      id: z.string().min(1),
      exp: z.number().int().finite(),
    }).strict(),
  ),
}).strict();

function deriveScryptKey(passphrase: string, saltHex: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      passphrase,
      Buffer.from(saltHex, "hex"),
      SCRYPT_KEYLEN,
      SCRYPT_OPTIONS,
      (err, derivedKey) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(derivedKey);
      },
    );
  });
}

export interface CryptoOrganizerAuthOptions {
  appSecret: string;
}

const MIN_APP_SECRET_LENGTH = 32;

export class CryptoOrganizerAuthAdapter implements OrganizerAuthPort {
  private readonly signingKey: Buffer;

  constructor(options: CryptoOrganizerAuthOptions) {
    if (!options.appSecret || options.appSecret.length < MIN_APP_SECRET_LENGTH) {
      throw new Error(`appSecret must be at least ${MIN_APP_SECRET_LENGTH} characters`);
    }
    this.signingKey = Buffer.from(
      hkdfSync(
        "sha256",
        Buffer.from(options.appSecret, "utf8"),
        Buffer.alloc(0),
        Buffer.from(SESSION_HKDF_INFO, "utf8"),
        32,
      ),
    );
  }

  async hashPassphrase(passphrase: string): Promise<HashedPassphrase> {
    const salt = randomBytes(SCRYPT_SALT_BYTES).toString("hex");
    const derived = await deriveScryptKey(passphrase, salt);
    return {
      hash: derived.toString("hex"),
      salt,
    };
  }

  async verifyPassphrase(
    passphrase: string,
    expectedHash: string,
    salt: string,
  ): Promise<boolean> {
    if (!HEX_HASH_PATTERN.test(expectedHash) || !HEX_SALT_PATTERN.test(salt)) {
      return false;
    }

    const expectedBuf = Buffer.from(expectedHash, "hex");
    const derivedBuf = await deriveScryptKey(passphrase, salt);
    if (derivedBuf.length !== expectedBuf.length) {
      return false;
    }

    return timingSafeEqual(derivedBuf, expectedBuf);
  }

  signSession(payload: OrganizerSessionPayload): string {
    const valid = OrganizerSessionPayloadSchema.parse(payload);
    const encodedPayload = Buffer.from(JSON.stringify(valid), "utf8").toString("base64url");
    const signature = this.computeSignature(encodedPayload).toString("base64url");
    return `${encodedPayload}.${signature}`;
  }

  verifySession(token: string | undefined, nowMs = Date.now()): OrganizerSessionPayload | null {
    if (!token || typeof token !== "string") {
      return null;
    }

    const dotIndex = token.indexOf(".");
    if (dotIndex <= 0 || dotIndex !== token.lastIndexOf(".")) {
      return null;
    }

    const encodedPayload = token.slice(0, dotIndex);
    const encodedSignature = token.slice(dotIndex + 1);
    if (
      !encodedPayload
      || !encodedSignature
      || !BASE64URL_PATTERN.test(encodedPayload)
      || !BASE64URL_PATTERN.test(encodedSignature)
    ) {
      return null;
    }

    const expectedSig = this.computeSignature(encodedPayload);
    const providedSig = Buffer.from(encodedSignature, "base64url");
    if (providedSig.length !== expectedSig.length || !timingSafeEqual(providedSig, expectedSig)) {
      return null;
    }

    let parsedJson: unknown;
    try {
      const jsonText = Buffer.from(encodedPayload, "base64url").toString("utf8");
      parsedJson = JSON.parse(jsonText);
    }
    catch {
      return null;
    }

    const parsed = OrganizerSessionPayloadSchema.safeParse(parsedJson);
    if (!parsed.success) {
      return null;
    }

    const activeLists = parsed.data.lists
      .filter(entry => entry.exp > nowMs)
      .slice(-ORGANIZER_SESSION_MAX_LISTS);

    return {
      v: 1,
      lists: activeLists,
    };
  }

  hasListAccess(token: string | undefined, listId: string, nowMs = Date.now()): boolean {
    const session = this.verifySession(token, nowMs);
    if (!session) {
      return false;
    }
    return session.lists.some(entry => entry.id === listId && entry.exp > nowMs);
  }

  unlockList(
    currentToken: string | undefined,
    listId: string,
    nowMs = Date.now(),
  ): { token: string; payload: OrganizerSessionPayload } {
    const existing = this.verifySession(currentToken, nowMs);
    const remaining = (existing?.lists ?? []).filter(entry => entry.id !== listId && entry.exp > nowMs);
    const nextLists = [
      ...remaining,
      { id: listId, exp: nowMs + ORGANIZER_SESSION_TTL_MS },
    ].slice(-ORGANIZER_SESSION_MAX_LISTS);

    const payload: OrganizerSessionPayload = {
      v: 1,
      lists: nextLists,
    };

    return {
      token: this.signSession(payload),
      payload,
    };
  }

  lockList(
    currentToken: string | undefined,
    listId: string,
    nowMs = Date.now(),
  ): { token: string | null; payload: OrganizerSessionPayload } {
    const existing = this.verifySession(currentToken, nowMs);
    const nextLists = (existing?.lists ?? []).filter(
      entry => entry.id !== listId && entry.exp > nowMs,
    );

    const payload: OrganizerSessionPayload = {
      v: 1,
      lists: nextLists,
    };

    return {
      token: nextLists.length > 0 ? this.signSession(payload) : null,
      payload,
    };
  }

  private computeSignature(encodedPayload: string): Buffer {
    return createHmac("sha256", this.signingKey).update(encodedPayload).digest();
  }
}
