import * as HtmlLocator from "@effect/ui/html/testing/HtmlLocator";
import * as HtmlPlay from "@effect/ui/html/testing/HtmlPlay";
import * as Router from "@effect/ui/Router";
import * as Locator from "@effect/ui/testing/Locator";
import * as Story from "@effect/ui/testing/Story";
import * as TestHost from "@effect/ui/testing/TestHost";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { App } from "#app/app";
import {
  FetchListDetail,
  ListDetailMessage,
  ListDetailRoutePageNoDeps,
  LockCurrentList,
  ReadClipboardOrigin,
  SaveEditList,
} from "#routes/list-detail";
import type { SecretSantaList } from "#shared/api/client";
import { ClipboardService } from "#shared/lib/clipboard";
import { RecentListsStorage } from "#shared/lib/recent-lists";
import { AppRoute } from "#shared/routing/routes";
import { makeAppTestLayer } from "#test/fakes/app-layer";
import { emptyResponse, jsonResponse, makeTestHttpClient } from "#test/fakes/http";

const LIST_A: SecretSantaList = {
  id: "list-alpha",
  name: "Alpha Family Secret Santa",
  exchangeDate: "2026-12-24",
  budget: "$40",
  description: "Bring cocoa and cookies!",
  status: "draft",
  createdAt: "2026-12-20T00:00:00.000Z",
  updatedAt: "2026-12-20T00:00:00.000Z",
};

const LIST_B: SecretSantaList = {
  id: "list-bravo",
  name: "Bravo Office Exchange",
  exchangeDate: "2026-12-18",
  budget: "$25",
  description: "Desk gifts only.",
  status: "draft",
  createdAt: "2026-12-20T00:00:00.000Z",
  updatedAt: "2026-12-20T00:00:00.000Z",
};

describe("ListDetailRoutePage (/lists/:id)", () => {
  it.effect(
    "shows the Passphrase Unlock Gate on 401 LIST_LOCKED, handles invalid/rate-limited attempts, unlocks, edits, locks, and deletes",
    () =>
      Effect.gen(function* () {
        let unlocked = false;
        let currentList: SecretSantaList = { ...LIST_A };
        let unlockAttempts = 0;

        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/lists/list-alpha": () =>
            unlocked
              ? jsonResponse(currentList)
              : jsonResponse(
                  {
                    error: {
                      code: "LIST_LOCKED",
                      message: "List is locked.",
                      requestId: "req-locked",
                    },
                  },
                  { status: 401 },
                ),
          "POST /api/v1/lists/list-alpha/unlock": ({ body }) => {
            unlockAttempts += 1;
            const passphrase = (body as { passphrase?: string }).passphrase;
            if (passphrase === "rate-limited") {
              return jsonResponse(
                {
                  error: {
                    code: "RATE_LIMIT_EXCEEDED",
                    message: "Too many requests",
                    requestId: "req-429",
                  },
                },
                { status: 429 },
              );
            }
            if (passphrase !== "reindeer-2026") {
              return jsonResponse(
                {
                  error: {
                    code: "INVALID_PASSPHRASE",
                    message: "Incorrect List Passphrase. Please try again.",
                    requestId: "req-bad-pass",
                  },
                },
                { status: 401 },
              );
            }
            unlocked = true;
            return jsonResponse(currentList);
          },
          "PATCH /api/v1/lists/list-alpha": ({ body }) => {
            const patch = body as Record<string, string | null>;
            currentList = {
              ...currentList,
              name: patch.name ?? currentList.name,
              budget: patch.budget ?? null,
              exchangeDate: patch.exchangeDate ?? null,
              description: patch.description ?? null,
            };
            return jsonResponse(currentList);
          },
          "POST /api/v1/lists/list-alpha/lock": () => {
            unlocked = false;
            return jsonResponse({ locked: true });
          },
          "DELETE /api/v1/lists/list-alpha": () => emptyResponse(204),
        });

        const clipboard = ClipboardService.makeMemory({ origin: "https://santa.example.com" });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.ListDetail({
              params: { id: "list-alpha" },
            }),
          });
          yield* TestHost.settle;

          // Locked state: shows Passphrase Unlock Gate without leaking list name
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Unlock Secret Santa List" }))
            .toExist();
          yield* play.expect(Locator.text("Alpha Family Secret Santa")).toBeAbsent();

          // Wrong passphrase shows inline error
          yield* play.type(HtmlLocator.label("List Passphrase"), "wrong-pass");
          yield* play.click(HtmlLocator.role("button", { name: "Unlock List" }));
          yield* TestHost.settle;
          yield* play
            .expect(Locator.text("Incorrect List Passphrase. Please try again."))
            .toExist();

          // Rate limit shows friendly message
          yield* play.type(HtmlLocator.label("List Passphrase"), "rate-limited");
          yield* play.click(HtmlLocator.role("button", { name: "Unlock List" }));
          yield* TestHost.settle;
          yield* play
            .expect(
              Locator.text("Too many passphrase attempts. Please wait a minute and try again."),
            )
            .toExist();

          // Correct passphrase unlocks workspace
          yield* play.type(HtmlLocator.label("List Passphrase"), "reindeer-2026");
          yield* play.click(HtmlLocator.role("button", { name: "Unlock List" }));
          yield* TestHost.settle;
          expect(unlockAttempts).toBe(3);

          yield* play
            .expect(HtmlLocator.role("heading", { name: "Alpha Family Secret Santa" }))
            .toExist();

          // Copy Manage Link from header copies clean URL
          yield* play.click(HtmlLocator.role("button", { name: "Copy Manage Link" }));
          yield* TestHost.settle;
          expect(yield* clipboard.copied()).toEqual(["https://santa.example.com/lists/list-alpha"]);

          // Edit List Details via Dialog
          yield* play.click(HtmlLocator.role("button", { name: "Edit Details" }));
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Edit Secret Santa List Details" }))
            .toExist();
          yield* play.type(HtmlLocator.label("List Name"), "Alpha Renamed 2026");
          yield* play.click(HtmlLocator.role("button", { name: "Save Changes" }));
          yield* TestHost.settle;

          yield* play.expect(HtmlLocator.role("heading", { name: "Alpha Renamed 2026" })).toExist();

          // Lock List returns to Passphrase Unlock Gate
          yield* play.click(HtmlLocator.role("button", { name: "Lock List" }));
          yield* TestHost.settle;
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Unlock Secret Santa List" }))
            .toExist();

          // Unlock again and Delete List with confirmation AlertDialog
          yield* play.type(HtmlLocator.label("List Passphrase"), "reindeer-2026");
          yield* play.click(HtmlLocator.role("button", { name: "Unlock List" }));
          yield* TestHost.settle;

          yield* play.click(HtmlLocator.role("button", { name: "Delete List" }));
          yield* play
            .expect(HtmlLocator.role("heading", { name: /Delete “Alpha Renamed 2026”/i }))
            .toExist();
          yield* play.click(HtmlLocator.role("button", { name: "Delete Permanently" }));
          yield* TestHost.settle;

          const router = yield* Router.Router;
          expect(router.location().url).toBe("/");

          const recent = yield* RecentListsStorage;
          expect(yield* recent.read).toEqual([]);
        }).pipe(
          Effect.scoped,
          Effect.provide(
            makeAppTestLayer({
              url: "/lists/list-alpha",
              httpClient: fakeHttp,
              clipboard,
            }),
          ),
        );
      }),
  );

  it.effect("renders a festive List Not Found state on 404 and clears stale recent entries", () =>
    Effect.gen(function* () {
      const fakeHttp = makeTestHttpClient({
        "GET /api/v1/lists/missing-list": () =>
          jsonResponse(
            {
              error: {
                code: "NOT_FOUND",
                message: "Secret Santa List not found",
                requestId: "req-404",
              },
            },
            { status: 404 },
          ),
      });

      yield* Effect.gen(function* () {
        const play = yield* HtmlPlay.make(App, {
          route: AppRoute.ListDetail({ params: { id: "missing-list" } }),
        });
        yield* TestHost.settle;

        yield* play.expect(HtmlLocator.role("heading", { name: "List Not Found" })).toExist();
        yield* play.expect(Locator.text("missing-list")).toExist();

        const recent = yield* RecentListsStorage;
        expect(yield* recent.read).toEqual([]);
      }).pipe(
        Effect.scoped,
        Effect.provide(
          makeAppTestLayer({
            url: "/lists/missing-list",
            httpClient: fakeHttp,
            recentLists: [{ id: "missing-list", name: "Old Deleted List" }],
          }),
        ),
      );
    }),
  );

  it.effect(
    "resets entity-scoped state cleanly when route :id transitions from List A to List B without leaking open dialogs or banner state",
    () =>
      Effect.gen(function* () {
        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/lists/list-alpha": () => jsonResponse(LIST_A),
          "GET /api/v1/lists/list-bravo": () => jsonResponse(LIST_B),
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.ListDetail({
              params: { id: "list-alpha" },
              search: { created: "1" },
            }),
          });
          yield* TestHost.settle;

          yield* play
            .expect(HtmlLocator.role("heading", { name: "Alpha Family Secret Santa" }))
            .toExist();
          yield* play.expect(Locator.testId("manage-link-banner")).toExist();

          // ?created=1 is stripped from URL so reloading won't resurrect the one-time banner
          const routerBeforeNav = yield* Router.Router;
          expect(routerBeforeNav.location().url).toBe("/lists/list-alpha");

          yield* play.click(HtmlLocator.role("button", { name: "Edit Details" }));
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Edit Secret Santa List Details" }))
            .toExist();

          // Navigate to List B
          const router = yield* Router.Router;
          yield* router.push(AppRoute.ListDetail({ params: { id: "list-bravo" } }));
          yield* TestHost.settle;

          // Edit dialog & created banner from List A are reset, List B renders cleanly
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Edit Secret Santa List Details" }))
            .toBeAbsent();
          yield* play.expect(Locator.testId("manage-link-banner")).toBeAbsent();
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Bravo Office Exchange" }))
            .toExist();
        }).pipe(
          Effect.scoped,
          Effect.provide(
            makeAppTestLayer({
              url: "/lists/list-alpha?created=1",
              httpClient: fakeHttp,
            }),
          ),
        );
      }),
  );

  it.effect(
    "surfaces visible error feedback when Lock List fails instead of failing silently",
    () =>
      Effect.gen(function* () {
        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/lists/list-alpha": () => jsonResponse(LIST_A),
          "POST /api/v1/lists/list-alpha/lock": () =>
            jsonResponse(
              {
                error: {
                  code: "RATE_LIMIT_EXCEEDED",
                  message: "Too many requests",
                  requestId: "req-lock-429",
                },
              },
              { status: 429 },
            ),
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.ListDetail({ params: { id: "list-alpha" } }),
          });
          yield* TestHost.settle;

          yield* play.click(HtmlLocator.role("button", { name: "Lock List" }));
          yield* TestHost.settle;

          yield* play
            .expect(
              Locator.text("Too many requests right now. Please wait a moment and try again.").pipe(
                Locator.inside(HtmlLocator.role("alert")),
              ),
            )
            .toExist();
        }).pipe(
          Effect.scoped,
          Effect.provide(
            makeAppTestLayer({
              url: "/lists/list-alpha",
              httpClient: fakeHttp,
            }),
          ),
        );
      }),
  );

  it.effect(
    "Story: ignores stale SaveEditList completion if list was locked while save was in flight",
    () =>
      Effect.gen(function* () {
        const story = yield* Story.make(ListDetailRoutePageNoDeps, {
          id: "list-alpha",
          created: false,
        });

        story
          .resolve(
            ReadClipboardOrigin,
            ListDetailMessage.LoadedOrigin({ origin: "https://santa.example.com" }),
          )
          .resolve(
            FetchListDetail,
            ListDetailMessage.CompletedLoadList({
              guard: { seq: 1, listId: "list-alpha" },
              list: LIST_A,
            }),
          );

        expect(story.model.status).toBe("unlocked");
        expect(story.model.list?.name).toBe("Alpha Family Secret Santa");

        // Start an edit save (tagged with seq: 1) and keep it pending
        story
          .send(ListDetailMessage.SetEditDialogOpen({ open: true }))
          .send(ListDetailMessage.ChangedEditName({ value: "Updated While Locking" }))
          .send(ListDetailMessage.SubmittedEditList())
          .keepPending(SaveEditList);

        // Lock the list before the edit save finishes (bumps requestSeq to 2, then 3 on complete)
        story
          .send(ListDetailMessage.ClickedLockList())
          .resolve(
            LockCurrentList,
            ListDetailMessage.CompletedLockList({ guard: { seq: 2, listId: "list-alpha" } }),
          );

        expect(story.model.status).toBe("locked");
        expect(story.model.list).toBeNull();

        // Now the stale SaveEditList (seq: 1) resolves — must be ignored cleanly
        story.resolve(
          SaveEditList,
          ListDetailMessage.SucceededEditList({
            guard: { seq: 1, listId: "list-alpha" },
            list: { ...LIST_A, name: "Updated While Locking" },
          }),
        );

        expect(story.model.status).toBe("locked");
        expect(story.model.list).toBeNull();
        expect(Option.isNone(story.model.actionError)).toBe(true);
      }).pipe(Effect.scoped),
  );
});
