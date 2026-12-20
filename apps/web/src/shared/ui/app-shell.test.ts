import * as HtmlLocator from "@effect/ui/html/testing/HtmlLocator";
import * as HtmlPlay from "@effect/ui/html/testing/HtmlPlay";
import * as Router from "@effect/ui/Router";
import * as Locator from "@effect/ui/testing/Locator";
import * as TestHost from "@effect/ui/testing/TestHost";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { ThemeStorage } from "#shared/lib/theme";
import { AppRoute } from "#shared/routing/routes";
import { AppShellCaseHarness, AppShellCases } from "#shared/ui/app-shell.cases";
import { makeAppTestLayer } from "#test/fakes/app-layer";

describe("AppShell & ThemeSwitcher", () => {
  it.effect("renders desktop links, Named Slots (actions, children), and active route marker", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.fromCase(AppShellCases.homeDesktop);

      yield* play.expect(HtmlLocator.role("link", { name: "North Pole Home" })).toExist();
      yield* play
        .expect(HtmlLocator.role("link", { name: "North Pole Home" }))
        .toHaveAttribute("aria-current", "page");
      yield* play.expect(Locator.testId("actions-slot")).toHaveText("Open List");
      yield* play.expect(Locator.testId("page-body-slot")).toHaveText("North Pole workshop body");
    }).pipe(Effect.scoped, Effect.provide(makeAppTestLayer({ url: "/" }))),
  );

  it.effect("opens the mobile Sheet nav menu and auto-closes it when a nav link is clicked", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.fromCase(AppShellCases.homeDesktop);

      yield* play.expect(Locator.testId("mobile-nav-drawer")).toBeAbsent();

      yield* play.click(HtmlLocator.role("button", { name: "Open navigation menu" }));
      yield* play.expect(Locator.testId("mobile-nav-drawer")).toExist();

      yield* play.click(
        HtmlLocator.role("link", { name: "North Pole Home" }).pipe(
          Locator.inside(Locator.testId("mobile-nav-drawer")),
        ),
      );
      yield* play.expect(Locator.testId("mobile-nav-drawer")).toBeAbsent();
    }).pipe(Effect.scoped, Effect.provide(makeAppTestLayer({ url: "/" }))),
  );

  it.effect("auto-closes the mobile Sheet nav menu when the active route changes", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(AppShellCaseHarness, {
        activeRouteTag: "Home",
        currentPath: "/",
        actionLabel: "Open List",
        bodyLabel: "North Pole workshop body",
      });

      yield* play.click(HtmlLocator.role("button", { name: "Open navigation menu" }));
      yield* play.expect(Locator.testId("mobile-nav-drawer")).toExist();

      const router = yield* Router.Router;
      yield* router.push(AppRoute.ListDetail({ params: { id: "list-1" } }));
      yield* TestHost.settle;

      yield* play.expect(Locator.testId("mobile-nav-drawer")).toBeAbsent();
    }).pipe(Effect.scoped, Effect.provide(makeAppTestLayer({ url: "/" }))),
  );

  it.effect(
    "switches between Snowy Morning and Christmas Eve Hearth via ThemeSwitcher and persists to ThemeStorage",
    () =>
      Effect.gen(function* () {
        const play = yield* HtmlPlay.make(AppShellCaseHarness, {
          activeRouteTag: "Home",
          currentPath: "/",
          actionLabel: "Open List",
          bodyLabel: "North Pole workshop body",
        });

        yield* play.click(HtmlLocator.role("button", { name: "Theme settings" }));
        yield* play.click(HtmlLocator.role("menuitemradio", { name: "Christmas Eve Hearth" }));

        const storage = yield* ThemeStorage;
        const saved = yield* storage.read;
        expect(saved.mode).toBe("dark");
        expect(saved.preset).toBe("north-pole");
      }).pipe(Effect.scoped, Effect.provide(makeAppTestLayer({ url: "/" }))),
  );
});
