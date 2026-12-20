import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";

export const RECENT_LISTS_STORAGE_KEY = "secret-santa-recent-lists";
export const MAX_RECENT_LISTS = 10;

export const RecentListEntrySchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
});
export type RecentListEntry = typeof RecentListEntrySchema.Type;

const RecentListArraySchema = Schema.Array(RecentListEntrySchema);

function sanitizeEntry(entry: RecentListEntry): RecentListEntry | null {
  const id = entry.id.trim();
  const name = entry.name.trim();
  if (!id || !name) {
    return null;
  }
  // Explicitly construct a fresh object with ONLY `{ id, name }` — never passphrases.
  return { id, name };
}

function normalizeRecentList(
  entries: ReadonlyArray<RecentListEntry>,
): ReadonlyArray<RecentListEntry> {
  const seen = new Set<string>();
  const result: Array<RecentListEntry> = [];
  for (const raw of entries) {
    const clean = sanitizeEntry(raw);
    if (!clean || seen.has(clean.id)) {
      continue;
    }
    seen.add(clean.id);
    result.push(clean);
    if (result.length >= MAX_RECENT_LISTS) {
      break;
    }
  }
  return result;
}

/**
 * Extracts a safe Secret Santa List ID from either a raw ID (e.g. UUID) or a
 * pasted `/lists/:id` URL/path. Rejects empty strings and dot-segment traversals.
 */
export function parseListIdInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  let candidate: string | null = null;

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const match = /^\/lists\/([^/?#]+)\/?$/i.exec(parsed.pathname);
      candidate = match?.[1] ? decodeURIComponent(match[1]) : null;
    } catch {
      return null;
    }
  } else if (trimmed.includes("/lists/")) {
    const idx = trimmed.toLowerCase().indexOf("/lists/");
    const rest = trimmed.slice(idx + "/lists/".length);
    const segment = rest.split(/[/?#]/)[0] ?? "";
    try {
      candidate = segment ? decodeURIComponent(segment) : null;
    } catch {
      return null;
    }
  } else if (!trimmed.includes("/") && !/\s/.test(trimmed)) {
    candidate = trimmed;
  }

  if (!candidate) {
    return null;
  }

  const normalized = candidate.trim();
  if (
    !normalized ||
    normalized.length > 128 ||
    normalized === "." ||
    normalized === ".." ||
    normalized.includes("/") ||
    normalized.includes("\\")
  ) {
    return null;
  }

  return normalized;
}

function readFromBrowserStorage(): ReadonlyArray<RecentListEntry> {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(RECENT_LISTS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    const decoded = Schema.decodeUnknownSync(RecentListArraySchema)(parsed);
    return normalizeRecentList(decoded);
  } catch {
    return [];
  }
}

function writeToBrowserStorage(entries: ReadonlyArray<RecentListEntry>): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(
      RECENT_LISTS_STORAGE_KEY,
      JSON.stringify(normalizeRecentList(entries)),
    );
  } catch {
    // Ignore restricted/quota storage errors gracefully.
  }
}

export interface RecentListsStorageShape {
  readonly read: Effect.Effect<ReadonlyArray<RecentListEntry>>;
  readonly upsert: (entry: RecentListEntry) => Effect.Effect<ReadonlyArray<RecentListEntry>>;
  readonly remove: (id: string) => Effect.Effect<ReadonlyArray<RecentListEntry>>;
}

export class RecentListsStorage extends Context.Service<
  RecentListsStorage,
  RecentListsStorageShape
>()("@app/RecentListsStorage") {
  static readonly layerServer: Layer.Layer<RecentListsStorage> = Layer.succeed(RecentListsStorage, {
    read: Effect.succeed([]),
    upsert: () => Effect.succeed([]),
    remove: () => Effect.succeed([]),
  });

  static readonly layerBrowser: Layer.Layer<RecentListsStorage> = Layer.succeed(
    RecentListsStorage,
    {
      read: Effect.sync(readFromBrowserStorage),
      upsert: (entry) =>
        Effect.sync(() => {
          const clean = sanitizeEntry(entry);
          const current = readFromBrowserStorage();
          if (!clean) {
            return current;
          }
          const next = normalizeRecentList([
            clean,
            ...current.filter((item) => item.id !== clean.id),
          ]);
          writeToBrowserStorage(next);
          return next;
        }),
      remove: (id) =>
        Effect.sync(() => {
          const next = readFromBrowserStorage().filter((item) => item.id !== id);
          writeToBrowserStorage(next);
          return next;
        }),
    },
  );

  static readonly layerMemory = (
    initial: ReadonlyArray<RecentListEntry> = [],
  ): Layer.Layer<RecentListsStorage> =>
    Layer.effect(
      RecentListsStorage,
      Effect.gen(function* () {
        const ref = yield* Ref.make<ReadonlyArray<RecentListEntry>>(normalizeRecentList(initial));
        return {
          read: Ref.get(ref),
          upsert: (entry) =>
            Ref.updateAndGet(ref, (current) => {
              const clean = sanitizeEntry(entry);
              if (!clean) {
                return current;
              }
              return normalizeRecentList([
                clean,
                ...current.filter((item) => item.id !== clean.id),
              ]);
            }),
          remove: (id) => Ref.updateAndGet(ref, (current) => current.filter((i) => i.id !== id)),
        };
      }),
    );
}
