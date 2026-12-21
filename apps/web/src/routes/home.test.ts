import * as HtmlLocator from "@effect/ui/html/testing/HtmlLocator";
import * as HtmlPlay from "@effect/ui/html/testing/HtmlPlay";
import * as Router from "@effect/ui/Router";
import * as Locator from "@effect/ui/testing/Locator";
import * as TestHost from "@effect/ui/testing/TestHost";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { App } from "#app/app";
import { RecentListsStorage } from "#shared/lib/recent-lists";
import { AppRoute } from "#shared/routing/routes";
import { makeAppTestLayer } from "#test/fakes/app-layer";
import { jsonResponse, makeTestHttpClient } from "#test/fakes/http";

describe("HomeRoutePage (/)", () => {
  it.effect(
    "toggles List Passphrase visibility, creates a Secret Santa List, saves only { id, name } locally, and navigates to /lists/:id?created=1",
    () =>
      Effect.gen(function* () {
        const createdList = {
          id: "550e8400-e29b-41d4-a716-446655440000",
          name: "Guerreiro Family 2026",
          exchangeDate: null,
          budget: "$40",
          description: null,
          status: "draft" as const,
          participants: [],
          createdAt: "2026-12-20T00:00:00.000Z",
          updatedAt: "2026-12-20T00:00:00.000Z",
        };

        const fakeHttp = makeTestHttpClient({
          "POST /api/v1/lists": ({ body }) => {
            const payload = body as Record<string, unknown>;
            return jsonResponse(
              {
                ...createdList,
                name: payload.name,
                exchangeDate: payload.exchangeDate ?? null,
                budget: payload.budget ?? null,
                description: payload.description ?? null,
              },
              { status: 201 },
            );
          },
          "GET /api/v1/lists/550e8400-e29b-41d4-a716-446655440000": () => jsonResponse(createdList),
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, { route: AppRoute.Home() });

          yield* play
            .expect(
              HtmlLocator.role("heading", {
                name: "Cozy Family Secret Santa, Without Spoiling the Surprise",
              }),
            )
            .toExist();
          yield* play
            .expect(HtmlLocator.role("img", { name: /Snowy North Pole village/i }))
            .toExist();

          const passphraseInput = HtmlLocator.label("List Passphrase");
          yield* play.expect(passphraseInput).toHaveAttribute("type", "password");

          yield* play.click(HtmlLocator.role("button", { name: "Show passphrase" }));
          yield* play.expect(passphraseInput).toHaveAttribute("type", "text");

          yield* play.click(HtmlLocator.role("button", { name: "Hide passphrase" }));
          yield* play.expect(passphraseInput).toHaveAttribute("type", "password");

          yield* play.type(HtmlLocator.label("List Name"), "Guerreiro Family 2026");
          yield* play.type(HtmlLocator.label("Budget (optional)"), "$40");
          yield* play.type(passphraseInput, "holly-jolly-secret");
          yield* play.click(HtmlLocator.role("button", { name: "Create Secret Santa List" }));
          yield* TestHost.settle;

          const recorded = yield* fakeHttp.recorded();
          const createReq = recorded.find(
            (r) => r.method === "POST" && r.pathname === "/api/v1/lists",
          );
          expect(createReq?.body).toEqual({
            name: "Guerreiro Family 2026",
            exchangeDate: null,
            budget: "$40",
            description: null,
            passphrase: "holly-jolly-secret",
          });

          const recent = yield* RecentListsStorage;
          const entries = yield* recent.read;
          expect(entries).toEqual([
            { id: "550e8400-e29b-41d4-a716-446655440000", name: "Guerreiro Family 2026" },
          ]);

          const router = yield* Router.Router;
          expect(router.location().url).toBe("/lists/550e8400-e29b-41d4-a716-446655440000");

          // Automatically unlocked on /lists/:id with one-time Copy Manage Link banner
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Guerreiro Family 2026" }))
            .toExist();
          yield* play.expect(Locator.testId("manage-link-banner")).toExist();
        }).pipe(
          Effect.scoped,
          Effect.provide(makeAppTestLayer({ url: "/", httpClient: fakeHttp })),
        );
      }),
  );

  it.effect(
    "opens an existing list from a pasted /lists/:id URL and lets the user manage Recent Lists shortcuts",
    () =>
      Effect.gen(function* () {
        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/lists/11111111-2222-4333-8444-555555555555": () =>
            jsonResponse(
              {
                error: {
                  code: "LIST_LOCKED",
                  message: "Locked",
                  requestId: "req-locked",
                },
              },
              { status: 401 },
            ),
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, { route: AppRoute.Home() });
          yield* TestHost.settle;

          yield* play.expect(HtmlLocator.role("link", { name: /Cousins Exchange/i })).toExist();

          yield* play.click(
            HtmlLocator.role("button", { name: "Remove Cousins Exchange from recent lists" }),
          );
          yield* TestHost.settle;
          yield* play.expect(HtmlLocator.role("link", { name: /Cousins Exchange/i })).toBeAbsent();

          const openCard = Locator.testId("open-existing-list-card");
          const openInput = HtmlLocator.label("List ID or Manage URL");
          const openSubmit = HtmlLocator.role("button", { name: "Open List" }).pipe(
            Locator.inside(openCard),
          );

          yield* play.type(openInput, "not a valid /url/path");
          yield* play.click(openSubmit);
          yield* play
            .expect(Locator.text("Paste a valid Secret Santa List ID or /lists/… link."))
            .toExist();
          yield* play
            .expect(openInput)
            .toHaveAttribute("aria-describedby", "inline-open-list-error");

          yield* play.type(
            openInput,
            "https://santa.example.com/lists/11111111-2222-4333-8444-555555555555?created=1",
          );
          yield* play.click(openSubmit);
          yield* TestHost.settle;

          const router = yield* Router.Router;
          expect(router.location().url).toBe("/lists/11111111-2222-4333-8444-555555555555");
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Unlock Secret Santa List" }))
            .toExist();
        }).pipe(
          Effect.scoped,
          Effect.provide(
            makeAppTestLayer({
              url: "/",
              httpClient: fakeHttp,
              recentLists: [{ id: "list-recent-1", name: "Cousins Exchange" }],
            }),
          ),
        );
      }),
  );
});
