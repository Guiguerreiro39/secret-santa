// @vitest-environment happy-dom
import * as Component from "@effect/ui/Component";
import * as Html from "@effect/ui/html/Html";
import * as HtmlLocator from "@effect/ui/html/testing/HtmlLocator";
import * as HtmlPlay from "@effect/ui/html/testing/HtmlPlay";
import * as Ssr from "@effect/ui/html/testing/Ssr";
import * as TestMediaQueries from "@effect/ui/html/testing/TestMediaQueries";
import * as Locator from "@effect/ui/testing/Locator";
import * as TestHost from "@effect/ui/testing/TestHost";
import * as UiSchema from "@effect/ui/UiSchema";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { type ThemeMode, ThemeStorage } from "#shared/lib/theme";
import { ThemeProvider, ThemeProviderLayer, ThemeProviderMessage } from "#shared/ui/theme-provider";

const HarnessMessage = UiSchema.TaggedEnum({
  ClickedDark: {},
  ClickedLight: {},
  ClickedSystem: {},
});

const ThemeReaderHarness = Html.component({
  name: "ThemeReaderHarness",
  model: Schema.Null,
  message: HarnessMessage,
  reads: { provider: ThemeProvider },
}).make({
  init: () => null,
  update: {
    ClickedDark: ($) =>
      $.set($.model).send(ThemeProvider, ThemeProviderMessage.RequestedSetMode({ mode: "dark" })),
    ClickedLight: ($) =>
      $.set($.model).send(ThemeProvider, ThemeProviderMessage.RequestedSetMode({ mode: "light" })),
    ClickedSystem: ($) =>
      $.set($.model).send(ThemeProvider, ThemeProviderMessage.RequestedSetMode({ mode: "system" })),
  },
  view: (h) => {
    const theme = h.reads.provider;
    return h.div.children(
      h.p
        .attr("data-testid", "theme-state")
        .children(`${theme.mode}|${theme.preset}|${theme.resolved}|${String(theme.synced)}`),
      h.button.on("click", HarnessMessage.ClickedDark()).children("Dark"),
      h.button.on("click", HarnessMessage.ClickedLight()).children("Light"),
      h.button.on("click", HarnessMessage.ClickedSystem()).children("System"),
    );
  },
});

const ThemeRootHarness = Component.provide(
  Html.component({
    name: "ThemeRootHarness",
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) =>
      ThemeProvider(h, {
        view: () => ThemeReaderHarness(h, {}),
      }),
  }),
  ThemeProviderLayer,
);

describe("ThemeProvider", () => {
  it.effect(
    "passes ssr() hydration invariants with two-phase synced handoff and applies stored north-pole theme post-adoption",
    () =>
      Effect.gen(function* () {
        const result = yield* Ssr.ssr(ThemeRootHarness, {});

        expect(
          result.head.meta.some((m) => m.name === "color-scheme" && m.content === "light dark"),
        ).toBe(true);
        expect(result.head.html.class).toEqual([]);
        expect(result.head.html.data).toEqual({});

        yield* TestHost.settle;
        expect(result.document.documentElement.getAttribute("data-theme")).toBe("north-pole");
        expect(result.document.documentElement.classList.contains("dark")).toBe(true);
        expect(
          result.document.head.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
        ).toBe("oklch(0.165 0.024 166)");
        expect(result.container.querySelector('[data-testid="theme-state"]')?.textContent).toBe(
          "dark|north-pole|dark|true",
        );
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.mergeAll(
            ThemeStorage.layerMemory({ mode: "dark", preset: "north-pole", systemDark: false }),
            TestMediaQueries.layer,
          ).pipe(Layer.provideMerge(TestHost.layer())),
        ),
      ),
  );

  it.effect("persists mode changes and reacts to matchMedia and cross-tab storage", () =>
    Effect.gen(function* () {
      const memory = yield* ThemeStorage.makeMemory({
        mode: "system",
        preset: "north-pole",
        systemDark: false,
      });

      const layer = Layer.mergeAll(
        Layer.succeed(ThemeStorage, memory.service),
        TestMediaQueries.layer,
      ).pipe(Layer.provideMerge(TestHost.layer()));

      yield* Effect.gen(function* () {
        const play = yield* HtmlPlay.make(ThemeRootHarness, {});
        yield* play
          .expect(Locator.testId("theme-state"))
          .toHaveText("system|north-pole|light|true");

        yield* TestMediaQueries.set("(prefers-color-scheme: dark)", true);
        yield* TestHost.settle;
        yield* play.expect(Locator.testId("theme-state")).toHaveText("system|north-pole|dark|true");

        yield* play.click(HtmlLocator.role("button", { name: "Dark" }));
        yield* TestHost.settle;
        yield* play.expect(Locator.testId("theme-state")).toHaveText("dark|north-pole|dark|true");
        const storedAfterMode = yield* memory.service.read;
        expect(storedAfterMode.mode).toBe<ThemeMode>("dark");

        yield* memory.simulateExternalChange({ mode: "light", preset: "north-pole" });
        yield* TestHost.settle;
        yield* play.expect(Locator.testId("theme-state")).toHaveText("light|north-pole|light|true");
      }).pipe(Effect.scoped, Effect.provide(layer));
    }),
  );

  it("exposes ThemeProvider as a Component.Shared owner", () => {
    const _check: Component.Shared.Of<typeof ThemeProvider> = undefined as never;
    expect(_check).toBeUndefined();
  });
});
