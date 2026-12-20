import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import {
  DEFAULT_THEME_MODE,
  DEFAULT_THEME_PRESET,
  resolveThemeMode,
  THEME_PRESETS,
  ThemeStorage,
} from "#shared/lib/theme";

describe("shared/lib/theme", () => {
  it("resolves theme mode against system preference", () => {
    expect(resolveThemeMode("light", true)).toBe("light");
    expect(resolveThemeMode("dark", false)).toBe("dark");
    expect(resolveThemeMode("system", true)).toBe("dark");
    expect(resolveThemeMode("system", false)).toBe("light");
  });

  it("defines the Cozy Storybook North Pole Christmas preset", () => {
    expect(THEME_PRESETS.map((p) => p.id)).toEqual(["north-pole"]);
  });

  it.effect("persists mode through in-memory ThemeStorage", () =>
    Effect.gen(function* () {
      const storage = yield* ThemeStorage;
      const initial = yield* storage.read;
      expect(initial).toEqual({
        mode: DEFAULT_THEME_MODE,
        preset: DEFAULT_THEME_PRESET,
        systemDark: false,
      });

      yield* storage.writeMode("dark");
      const updated = yield* storage.read;
      expect(updated).toEqual({
        mode: "dark",
        preset: "north-pole",
        systemDark: false,
      });
    }).pipe(Effect.provide(ThemeStorage.layerMemory())),
  );
});
