export const ORGANIZER_SESSION_COOKIE_NAME = "secret_santa_session";
export const ORGANIZER_SESSION_MAX_LISTS = 10;
export const ORGANIZER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const ORGANIZER_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export interface OrganizerSessionEntry {
  id: string;
  exp: number;
}

export interface OrganizerSessionPayload {
  v: 1;
  lists: OrganizerSessionEntry[];
}

export interface HashedPassphrase {
  hash: string;
  salt: string;
}

export interface OrganizerAuthPort {
  hashPassphrase: (passphrase: string) => Promise<HashedPassphrase>;
  verifyPassphrase: (passphrase: string, expectedHash: string, salt: string) => Promise<boolean>;
  signSession: (payload: OrganizerSessionPayload) => string;
  verifySession: (token: string | undefined, nowMs?: number) => OrganizerSessionPayload | null;
  hasListAccess: (token: string | undefined, listId: string, nowMs?: number) => boolean;
  unlockList: (
    currentToken: string | undefined,
    listId: string,
    nowMs?: number,
  ) => { token: string; payload: OrganizerSessionPayload };
  lockList: (
    currentToken: string | undefined,
    listId: string,
    nowMs?: number,
  ) => { token: string | null; payload: OrganizerSessionPayload };
}
