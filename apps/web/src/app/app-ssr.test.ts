// @vitest-environment happy-dom
import * as Router from "@effect/ui/Router";
import * as TestHost from "@effect/ui/testing/TestHost";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { App } from "#app/app";
import { AppRoute } from "#shared/routing/routes";
import { makeAppTestLayer } from "#test/fakes/app-layer";
import { jsonResponse } from "#test/fakes/http";
import { ssr } from "#test/ssr";

describe("App SSR & hydration invariants", () => {
  it.effect(
    "hydrates festive landing / cleanly passing all 8 SsrError invariants and applies north-pole theme post-adoption",
    () =>
      Effect.gen(function* () {
        const result = yield* ssr(App, Router.props(AppRoute));

        expect(result.html).toContain("Secret Santa");
        expect(result.html).toContain("Cozy Family Secret Santa");
        expect(result.html).toContain("Create New Secret Santa List");
        expect(result.html).toContain("Open Existing List");
        expect(result.html).toContain("Recent Lists on This Device");
        expect(result.html).toContain("Skip to main content");

        expect(
          result.head.meta.some((m) => m.name === "color-scheme" && m.content === "light dark"),
        ).toBe(true);
        expect(result.head.html.class).toEqual([]);
        expect(result.head.html.data).toEqual({});

        yield* TestHost.settle;
        expect(result.document.documentElement.getAttribute("data-theme")).toBe("north-pole");
        expect(result.document.documentElement.classList.contains("dark")).toBe(false);
      }).pipe(
        Effect.scoped,
        Effect.provide(
          makeAppTestLayer({
            url: "/",
            theme: { mode: "light", preset: "north-pole", systemDark: false },
          }),
        ),
      ),
  );

  it.effect(
    "hydrates Christmas NotFound route cleanly with Christmas Eve Hearth dark mode post-adoption",
    () =>
      Effect.gen(function* () {
        const result = yield* ssr(App, Router.props(AppRoute));

        expect(result.html).toContain("Lost in a Snowstorm");
        expect(result.html).toContain("/unknown-path");

        yield* TestHost.settle;
        expect(result.document.documentElement.getAttribute("data-theme")).toBe("north-pole");
        expect(result.document.documentElement.classList.contains("dark")).toBe(true);
      }).pipe(
        Effect.scoped,
        Effect.provide(
          makeAppTestLayer({
            url: "/unknown-path",
            theme: { mode: "dark", preset: "north-pole", systemDark: false },
          }),
        ),
      ),
  );

  it.effect(
    "hydrates /lists/:id Passphrase Unlock Gate cleanly without leaking metadata or violating SsrError invariants",
    () =>
      Effect.gen(function* () {
        const result = yield* ssr(App, Router.props(AppRoute));

        expect(result.html).toContain('aria-busy="true"');

        yield* TestHost.settle;
        expect(result.document.documentElement.getAttribute("data-theme")).toBe("north-pole");
        expect(result.document.body.textContent).toContain("Unlock Secret Santa List");
        expect(result.document.body.textContent).toContain("list-ssr-1");
      }).pipe(
        Effect.scoped,
        Effect.provide(
          makeAppTestLayer({
            url: "/lists/list-ssr-1",
            httpRoutes: {
              "GET /api/v1/lists/list-ssr-1": () =>
                jsonResponse(
                  {
                    error: {
                      code: "LIST_LOCKED",
                      message: "List is locked.",
                      requestId: "req-ssr-locked",
                    },
                  },
                  { status: 401 },
                ),
            },
          }),
        ),
      ),
  );
});
