// @vitest-environment happy-dom
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import {
  parseListIdInput,
  RECENT_LISTS_STORAGE_KEY,
  RecentListsStorage,
} from "#shared/lib/recent-lists";

describe("shared/lib/recent-lists", () => {
  it("extracts valid list IDs from UUIDs, relative paths, and full URLs while rejecting unsafe paths", () => {
    const uuid = "550e8400-e29b-41d4-a716-446655440000";
    expect(parseListIdInput(uuid)).toBe(uuid);
    expect(parseListIdInput(`  ${uuid}  `)).toBe(uuid);
    expect(parseListIdInput(`/lists/${uuid}`)).toBe(uuid);
    expect(parseListIdInput(`/lists/${uuid}/`)).toBe(uuid);
    expect(parseListIdInput(`https://santa.example.com/lists/${uuid}?created=1`)).toBe(uuid);
    expect(parseListIdInput(`http://localhost:3000/lists/${uuid}#top`)).toBe(uuid);

    expect(parseListIdInput("")).toBeNull();
    expect(parseListIdInput("   ")).toBeNull();
    expect(parseListIdInput("..")).toBeNull();
    expect(parseListIdInput(".")).toBeNull();
    expect(parseListIdInput("https://santa.example.com/other/path")).toBeNull();
    expect(parseListIdInput("has spaces inside")).toBeNull();
  });

  it.effect(
    "persists only { id, name } entries in localStorage and never extra secret fields",
    () =>
      Effect.gen(function* () {
        window.localStorage.clear();
        const storage = yield* RecentListsStorage;

        const extraWithSecret = {
          id: "list-1",
          name: "Family Christmas",
          passphrase: "must-never-be-stored",
        } as { id: string; name: string };

        const afterUpsert = yield* storage.upsert(extraWithSecret);
        expect(afterUpsert).toEqual([{ id: "list-1", name: "Family Christmas" }]);

        const raw = window.localStorage.getItem(RECENT_LISTS_STORAGE_KEY) ?? "";
        expect(raw).toContain("list-1");
        expect(raw).not.toContain("passphrase");
        expect(raw).not.toContain("must-never-be-stored");

        const afterRemove = yield* storage.remove("list-1");
        expect(afterRemove).toEqual([]);
      }).pipe(Effect.provide(RecentListsStorage.layerBrowser)),
  );
});
