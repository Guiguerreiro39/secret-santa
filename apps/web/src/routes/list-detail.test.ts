import * as Component from "@effect/ui/Component";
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
  CreateParticipantCommand,
  DeleteParticipantCommand,
  FocusElementRef,
  FocusFirstFormInput,
  ParticipantRosterEvents,
  ParticipantRosterMessage,
  ParticipantRosterSectionNoDeps,
  UpdateParticipantCommand,
} from "#features/lists/ui/participant-roster-section";
import {
  DrawSecretSantaList,
  FetchListDetail,
  ListDetailMessage,
  ListDetailRoutePageNoDeps,
  LockCurrentList,
  ReadClipboardOrigin,
  RefreshListSnapshot,
  SaveEditList,
} from "#routes/list-detail";
import type { Participant, SecretSantaList } from "#shared/api/client";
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
  participants: [],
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
  participants: [],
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
          yield* play.expect(Locator.text("Exchange Date: Dec 24, 2026")).toExist();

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
          yield* play.expect(Locator.text("Exchange Date: Dec 24, 2026")).toExist();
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

  it.effect(
    "manages Draft Participant Roster: Snowman empty state, Add/Edit/Delete, 409 duplicate-email inline error, and 3-person readiness progress",
    () =>
      Effect.gen(function* () {
        let nextNum = 1;
        let roster: Array<Participant> = [];

        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/lists/list-alpha": () =>
            jsonResponse({ ...LIST_A, participants: [...roster] }),
          "POST /api/v1/lists/list-alpha/participants": ({ body }) => {
            const payload = body as { name: string; email: string; giftHint?: string | null };
            const normalizedEmail = payload.email.trim().toLowerCase();
            if (roster.some((p) => p.email === normalizedEmail)) {
              return jsonResponse(
                {
                  error: {
                    code: "DUPLICATE_EMAIL",
                    message:
                      "A Participant with this email address is already on this Secret Santa List.",
                    requestId: "req-dup-email",
                  },
                },
                { status: 409 },
              );
            }
            const created: Participant = {
              id: `part-${nextNum++}`,
              listId: "list-alpha",
              name: payload.name.trim(),
              email: normalizedEmail,
              giftHint:
                payload.giftHint && payload.giftHint.trim().length > 0
                  ? payload.giftHint.trim()
                  : null,
              assignment: null,
              createdAt: "2026-12-20T00:00:00.000Z",
              updatedAt: "2026-12-20T00:00:00.000Z",
            };
            roster = [...roster, created];
            return jsonResponse({ ...created, affectedGiver: null }, { status: 201 });
          },
          "PATCH /api/v1/lists/list-alpha/participants/part-1": ({ body }) => {
            const payload = body as { name?: string; email?: string; giftHint?: string | null };
            const normalizedEmail = payload.email?.trim().toLowerCase();
            if (
              normalizedEmail !== undefined &&
              roster.some((p) => p.id !== "part-1" && p.email === normalizedEmail)
            ) {
              return jsonResponse(
                {
                  error: {
                    code: "DUPLICATE_EMAIL",
                    message:
                      "A Participant with this email address is already on this Secret Santa List.",
                    requestId: "req-dup-edit",
                  },
                },
                { status: 409 },
              );
            }
            const existing = roster.find((p) => p.id === "part-1");
            if (!existing) {
              return jsonResponse(
                { error: { code: "NOT_FOUND", message: "Not found", requestId: "req-404" } },
                { status: 404 },
              );
            }
            const updated: Participant = {
              ...existing,
              name: payload.name !== undefined ? payload.name.trim() : existing.name,
              email: normalizedEmail ?? existing.email,
              giftHint:
                payload.giftHint !== undefined
                  ? payload.giftHint && payload.giftHint.trim().length > 0
                    ? payload.giftHint.trim()
                    : null
                  : existing.giftHint,
            };
            roster = roster.map((p) => (p.id === "part-1" ? updated : p));
            return jsonResponse(updated);
          },
          "DELETE /api/v1/lists/list-alpha/participants/part-2": () => {
            roster = roster.filter((p) => p.id !== "part-2");
            return jsonResponse({ deletedParticipantId: "part-2", affectedGiver: null });
          },
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.ListDetail({ params: { id: "list-alpha" } }),
          });
          yield* TestHost.settle;

          // Empty state: Cozy Snowman & 0 of 3 readiness counter
          yield* play
            .expect(HtmlLocator.role("img", { name: /Cozy snowman waiting for participants/i }))
            .toExist();
          yield* play.expect(Locator.text("No Participants Yet")).toExist();
          yield* play
            .expect(
              Locator.text(
                "0 of 3 Participants added — add 3 people to unlock the Secret Santa draw.",
              ),
            )
            .toExist();
          yield* play
            .expect(HtmlLocator.role("progressbar", { name: "Secret Santa draw readiness" }))
            .toHaveAttribute("aria-valuenow", "0");

          // Add Participant #1
          const addForm = Locator.testId("add-participant-form");
          yield* play.type(
            HtmlLocator.label("Participant Name").pipe(Locator.inside(addForm)),
            "Clara Guerreiro",
          );
          yield* play.type(
            HtmlLocator.label("Email Address").pipe(Locator.inside(addForm)),
            "Clara@Example.com",
          );
          yield* play.type(
            HtmlLocator.label("Gift Hint (optional)").pipe(Locator.inside(addForm)),
            "Warm wool socks",
          );
          yield* play.click(
            HtmlLocator.role("button", { name: "Add Participant" }).pipe(Locator.inside(addForm)),
          );
          yield* TestHost.settle;

          // Snowman empty state is gone, Clara appears normalized, readiness is 1 of 3
          yield* play.expect(Locator.text("No Participants Yet")).toBeAbsent();
          yield* play.expect(Locator.text("Clara Guerreiro")).toExist();
          yield* play.expect(Locator.text("clara@example.com")).toExist();
          yield* play.expect(Locator.text("Warm wool socks")).toExist();
          yield* play
            .expect(
              Locator.text(
                "1 of 3 Participants added — add 2 more to unlock the Secret Santa draw.",
              ),
            )
            .toExist();

          // Duplicate email returns 409 and shows inline error on the Email Address field
          yield* play.type(
            HtmlLocator.label("Participant Name").pipe(Locator.inside(addForm)),
            "Clara Duplicate",
          );
          yield* play.type(
            HtmlLocator.label("Email Address").pipe(Locator.inside(addForm)),
            "CLARA@example.com",
          );
          yield* play.click(
            HtmlLocator.role("button", { name: "Add Participant" }).pipe(Locator.inside(addForm)),
          );
          yield* TestHost.settle;

          yield* play
            .expect(
              Locator.text(
                "A Participant with this email address is already on this Secret Santa List.",
              ),
            )
            .toExist();

          // Add Participant #2 & #3 -> Ready to draw!
          yield* play.type(
            HtmlLocator.label("Participant Name").pipe(Locator.inside(addForm)),
            "Mateus",
          );
          yield* play.type(
            HtmlLocator.label("Email Address").pipe(Locator.inside(addForm)),
            "mateus@example.com",
          );
          yield* play.click(
            HtmlLocator.role("button", { name: "Add Participant" }).pipe(Locator.inside(addForm)),
          );
          yield* TestHost.settle;

          yield* play
            .expect(
              Locator.text(
                "2 of 3 Participants added — add 1 more to unlock the Secret Santa draw.",
              ),
            )
            .toExist();

          yield* play.type(
            HtmlLocator.label("Participant Name").pipe(Locator.inside(addForm)),
            "Sofia",
          );
          yield* play.type(
            HtmlLocator.label("Email Address").pipe(Locator.inside(addForm)),
            "sofia@example.com",
          );
          yield* play.click(
            HtmlLocator.role("button", { name: "Add Participant" }).pipe(Locator.inside(addForm)),
          );
          yield* TestHost.settle;

          yield* play.expect(Locator.text("Ready to draw! 3 Participants on the list.")).toExist();
          yield* play
            .expect(HtmlLocator.role("progressbar", { name: "Secret Santa draw readiness" }))
            .toHaveAttribute("aria-valuenow", "3");

          // Inline Edit Clara: reject duplicate email (409), then save valid update
          yield* play.click(HtmlLocator.role("button", { name: "Edit Clara Guerreiro" }));
          const editForm = Locator.testId("edit-participant-form");
          yield* play.type(
            HtmlLocator.label("Email Address").pipe(Locator.inside(editForm)),
            "mateus@example.com",
          );
          yield* play.click(
            HtmlLocator.role("button", { name: "Save Participant" }).pipe(Locator.inside(editForm)),
          );
          yield* TestHost.settle;

          yield* play
            .expect(
              Locator.text(
                "A Participant with this email address is already on this Secret Santa List.",
              ).pipe(Locator.inside(editForm)),
            )
            .toExist();

          yield* play.type(
            HtmlLocator.label("Participant Name").pipe(Locator.inside(editForm)),
            "Clara G.",
          );
          yield* play.type(
            HtmlLocator.label("Email Address").pipe(Locator.inside(editForm)),
            "clara@example.com",
          );
          yield* play.type(
            HtmlLocator.label("Gift Hint (optional)").pipe(Locator.inside(editForm)),
            "Hand-knit scarf",
          );
          yield* play.click(
            HtmlLocator.role("button", { name: "Save Participant" }).pipe(Locator.inside(editForm)),
          );
          yield* TestHost.settle;

          yield* play.expect(Locator.text("Clara G.")).toExist();
          yield* play.expect(Locator.text("Hand-knit scarf")).toExist();

          // Safe Delete Mateus via AlertDialog confirmation
          yield* play.click(HtmlLocator.role("button", { name: "Remove Mateus" }));
          yield* play.expect(HtmlLocator.role("heading", { name: /Remove “Mateus”/i })).toExist();
          yield* play.click(HtmlLocator.role("button", { name: "Remove Participant" }));
          yield* TestHost.settle;

          yield* play.expect(Locator.text("mateus@example.com")).toBeAbsent();
          yield* play
            .expect(
              Locator.text(
                "2 of 3 Participants added — add 1 more to unlock the Secret Santa draw.",
              ),
            )
            .toExist();
        }).pipe(
          Effect.scoped,
          Effect.provide(makeAppTestLayer({ url: "/lists/list-alpha", httpClient: fakeHttp })),
        );
      }),
  );

  it.effect(
    "resets Participant draft inputs, inline edit buffers, and inline errors when navigating from List A to List B",
    () =>
      Effect.gen(function* () {
        const listAWithParticipant: SecretSantaList = {
          ...LIST_A,
          participants: [
            {
              id: "part-a1",
              listId: "list-alpha",
              name: "Alpha Aunt",
              email: "aunt@example.com",
              giftHint: "Tea kettle",
              assignment: null,
              createdAt: "2026-12-20T00:00:00.000Z",
              updatedAt: "2026-12-20T00:00:00.000Z",
            },
          ],
        };
        const listBWithParticipant: SecretSantaList = {
          ...LIST_B,
          participants: [
            {
              id: "part-b1",
              listId: "list-bravo",
              name: "Bravo Coworker",
              email: "coworker@example.com",
              giftHint: null,
              assignment: null,
              createdAt: "2026-12-20T00:00:00.000Z",
              updatedAt: "2026-12-20T00:00:00.000Z",
            },
          ],
        };

        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/lists/list-alpha": () => jsonResponse(listAWithParticipant),
          "GET /api/v1/lists/list-bravo": () => jsonResponse(listBWithParticipant),
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.ListDetail({ params: { id: "list-alpha" } }),
          });
          yield* TestHost.settle;

          // Dirty the add form (with validation error) and open inline edit on List A
          const addForm = Locator.testId("add-participant-form");
          yield* play.type(
            HtmlLocator.label("Participant Name").pipe(Locator.inside(addForm)),
            "Unsaved Draft Person",
          );
          yield* play.type(
            HtmlLocator.label("Email Address").pipe(Locator.inside(addForm)),
            "not-an-email",
          );
          yield* play.click(
            HtmlLocator.role("button", { name: "Add Participant" }).pipe(Locator.inside(addForm)),
          );
          yield* play.expect(Locator.text("Enter a valid email address")).toExist();

          yield* play.click(HtmlLocator.role("button", { name: "Edit Alpha Aunt" }));
          yield* play.expect(Locator.testId("edit-participant-form")).toExist();

          // Navigate to List B
          const router = yield* Router.Router;
          yield* router.push(AppRoute.ListDetail({ params: { id: "list-bravo" } }));
          yield* TestHost.settle;

          // Draft inputs, errors, and inline edit buffer from List A must be completely cleared
          yield* play.expect(Locator.testId("edit-participant-form")).toBeAbsent();
          yield* play.expect(Locator.text("Enter a valid email address")).toBeAbsent();
          yield* play.expect(Locator.text("Alpha Aunt")).toBeAbsent();
          yield* play.expect(Locator.text("Bravo Coworker")).toExist();
          yield* play
            .expect(
              HtmlLocator.label("Participant Name").pipe(
                Locator.inside(Locator.testId("add-participant-form")),
              ),
            )
            .toHaveValue("");
          yield* play
            .expect(
              HtmlLocator.label("Email Address").pipe(
                Locator.inside(Locator.testId("add-participant-form")),
              ),
            )
            .toHaveValue("");
        }).pipe(
          Effect.scoped,
          Effect.provide(makeAppTestLayer({ url: "/lists/list-alpha", httpClient: fakeHttp })),
        );
      }),
  );

  it.effect(
    "resets Participant draft inputs, inline edit buffers, and inline errors when locking and re-unlocking the same list",
    () =>
      Effect.gen(function* () {
        let unlocked = true;
        const listWithParticipant: SecretSantaList = {
          ...LIST_A,
          participants: [
            {
              id: "part-lock-1",
              listId: "list-alpha",
              name: "Uncle Pedro",
              email: "pedro@example.com",
              giftHint: "Coffee beans",
              assignment: null,
              createdAt: "2026-12-20T00:00:00.000Z",
              updatedAt: "2026-12-20T00:00:00.000Z",
            },
          ],
        };

        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/lists/list-alpha": () =>
            unlocked
              ? jsonResponse(listWithParticipant)
              : jsonResponse(
                  { error: { code: "LIST_LOCKED", message: "Locked", requestId: "req-l" } },
                  { status: 401 },
                ),
          "POST /api/v1/lists/list-alpha/lock": () => {
            unlocked = false;
            return jsonResponse({ locked: true });
          },
          "POST /api/v1/lists/list-alpha/unlock": () => {
            unlocked = true;
            return jsonResponse(listWithParticipant);
          },
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.ListDetail({ params: { id: "list-alpha" } }),
          });
          yield* TestHost.settle;

          // Dirty Add form with invalid email + open inline Edit buffer
          const addForm = Locator.testId("add-participant-form");
          yield* play.type(
            HtmlLocator.label("Participant Name").pipe(Locator.inside(addForm)),
            "Unsaved Before Lock",
          );
          yield* play.type(
            HtmlLocator.label("Email Address").pipe(Locator.inside(addForm)),
            "bad-email",
          );
          yield* play.click(
            HtmlLocator.role("button", { name: "Add Participant" }).pipe(Locator.inside(addForm)),
          );
          yield* play.expect(Locator.text("Enter a valid email address")).toExist();

          yield* play.click(HtmlLocator.role("button", { name: "Edit Uncle Pedro" }));
          yield* play.expect(Locator.testId("edit-participant-form")).toExist();

          // Lock the list and re-unlock it
          yield* play.click(HtmlLocator.role("button", { name: "Lock List" }));
          yield* TestHost.settle;
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Unlock Secret Santa List" }))
            .toExist();

          yield* play.type(HtmlLocator.label("List Passphrase"), "reindeer-2026");
          yield* play.click(HtmlLocator.role("button", { name: "Unlock List" }));
          yield* TestHost.settle;

          // All draft inputs, inline edit buffers, and validation errors must be reset cleanly
          yield* play.expect(Locator.testId("edit-participant-form")).toBeAbsent();
          yield* play.expect(Locator.text("Enter a valid email address")).toBeAbsent();
          yield* play
            .expect(
              HtmlLocator.label("Participant Name").pipe(
                Locator.inside(Locator.testId("add-participant-form")),
              ),
            )
            .toHaveValue("");
          yield* play
            .expect(
              HtmlLocator.label("Email Address").pipe(
                Locator.inside(Locator.testId("add-participant-form")),
              ),
            )
            .toHaveValue("");
        }).pipe(
          Effect.scoped,
          Effect.provide(makeAppTestLayer({ url: "/lists/list-alpha", httpClient: fakeHttp })),
        );
      }),
  );

  it.effect(
    "Story: isolates independent Add/Edit/Delete sequence lanes and ignores stale guard completions",
    () =>
      Effect.gen(function* () {
        const existing: Participant = {
          id: "part-existing",
          listId: "list-alpha",
          name: "Existing Aunt",
          email: "aunt@example.com",
          giftHint: null,
          assignment: null,
          createdAt: "2026-12-20T00:00:00.000Z",
          updatedAt: "2026-12-20T00:00:00.000Z",
        };
        const story = yield* Story.make(ParticipantRosterSectionNoDeps, {
          listId: "list-alpha",
          participants: [existing],
        });

        // Start Add (addSeq: 1 -> 2) and keep pending
        story
          .send(ParticipantRosterMessage.ChangedAddName({ value: "Clara" }))
          .send(ParticipantRosterMessage.ChangedAddEmail({ value: "clara@example.com" }))
          .send(ParticipantRosterMessage.SubmittedAdd())
          .keepPending(CreateParticipantCommand);

        // Concurrently start Edit on existing participant (editSeq: 1 -> 2) and keep pending
        story
          .send(ParticipantRosterMessage.StartedEdit({ participant: existing }))
          .resolve(FocusFirstFormInput, Component.noop)
          .send(ParticipantRosterMessage.ChangedEditName({ value: "Updated Aunt" }))
          .send(ParticipantRosterMessage.SubmittedEdit())
          .keepPending(UpdateParticipantCommand);

        expect(story.model.addSubmitting).toBe(true);
        expect(story.model.editSubmitting).toBe(true);
        expect(story.model.addSeq).toBe(2);
        expect(story.model.editSeq).toBe(2);

        // Stale completions with wrong seq or wrong listId must be ignored without clearing spinners
        story
          .send(
            ParticipantRosterMessage.SucceededAdd({
              guard: { seq: 1, listId: "list-alpha" },
              participant: { ...existing, id: "stale-add" },
            }),
          )
          .send(
            ParticipantRosterMessage.SucceededEdit({
              guard: { seq: 2, listId: "list-other" },
              participant: { ...existing, listId: "list-other" },
            }),
          );
        expect(story.model.addSubmitting).toBe(true);
        expect(story.model.editSubmitting).toBe(true);

        // Both concurrent lanes resolve cleanly without deadlocking each other
        const createdParticipant: Participant = {
          id: "real-part",
          listId: "list-alpha",
          name: "Clara",
          email: "clara@example.com",
          giftHint: null,
          assignment: null,
          createdAt: "2026-12-20T00:00:00.000Z",
          updatedAt: "2026-12-20T00:00:00.000Z",
        };
        const updatedParticipant: Participant = {
          ...existing,
          name: "Updated Aunt",
        };

        story
          .resolve(
            CreateParticipantCommand,
            ParticipantRosterMessage.SucceededAdd({
              guard: { seq: 2, listId: "list-alpha" },
              participant: createdParticipant,
            }),
          )
          .emitted(ParticipantRosterEvents.Created({ participant: createdParticipant }))
          .resolve(
            UpdateParticipantCommand,
            ParticipantRosterMessage.SucceededEdit({
              guard: { seq: 2, listId: "list-alpha" },
              participant: updatedParticipant,
            }),
          )
          .emitted(ParticipantRosterEvents.Updated({ participant: updatedParticipant }))
          .resolve(FocusElementRef, Component.noop);

        expect(story.model.addSubmitting).toBe(false);
        expect(story.model.editSubmitting).toBe(false);
        expect(story.model.addForm.values).toEqual({ name: "", email: "", giftHint: "" });

        // Delete lane also enforces its own { seq, listId } guard
        story
          .send(ParticipantRosterMessage.RequestedDelete({ participantId: existing.id }))
          .send(ParticipantRosterMessage.ConfirmedDelete())
          .keepPending(DeleteParticipantCommand)
          .send(
            ParticipantRosterMessage.SucceededDelete({
              guard: { seq: 1, listId: "list-alpha" },
              participantId: existing.id,
            }),
          );
        expect(story.model.deleting).toBe(true);

        story
          .resolve(
            DeleteParticipantCommand,
            ParticipantRosterMessage.SucceededDelete({
              guard: { seq: 2, listId: "list-alpha" },
              participantId: existing.id,
            }),
          )
          .emitted(ParticipantRosterEvents.Deleted({ participantId: existing.id }))
          .resolve(FocusElementRef, Component.noop);
        expect(story.model.deleting).toBe(false);
        expect(story.model.deletingParticipantId).toBeNull();
      }).pipe(Effect.scoped),
  );

  it.effect(
    "transitions cleanly to locked when DrawSecretSantaList receives 401 after refreshSeq has advanced",
    () =>
      Effect.gen(function* () {
        const draftReady: SecretSantaList = {
          ...LIST_A,
          participants: [
            {
              id: "p1",
              listId: "list-alpha",
              name: "Alice",
              email: "alice@example.com",
              giftHint: null,
              assignment: null,
              createdAt: "2026-12-20T00:00:00.000Z",
              updatedAt: "2026-12-20T00:00:00.000Z",
            },
            {
              id: "p2",
              listId: "list-alpha",
              name: "Bob",
              email: "bob@example.com",
              giftHint: null,
              assignment: null,
              createdAt: "2026-12-20T00:00:00.000Z",
              updatedAt: "2026-12-20T00:00:00.000Z",
            },
            {
              id: "p3",
              listId: "list-alpha",
              name: "Clara",
              email: "clara@example.com",
              giftHint: null,
              assignment: null,
              createdAt: "2026-12-20T00:00:00.000Z",
              updatedAt: "2026-12-20T00:00:00.000Z",
            },
          ],
        };

        const story = yield* Story.make(ListDetailRoutePageNoDeps, {
          id: "list-alpha",
          created: false,
        });
        story
          .resolve(
            ReadClipboardOrigin,
            ListDetailMessage.LoadedOrigin({ origin: "http://localhost" }),
          )
          .resolve(
            FetchListDetail,
            ListDetailMessage.CompletedLoadList({
              guard: { seq: 1, listId: "list-alpha" },
              list: draftReady,
            }),
          );

        // Advance refreshSeq well beyond requestSeq (simulating roster edits & SSE snapshots)
        story
          .send(ListDetailMessage.LiveSnapshotReceived({ list: draftReady }))
          .send(ListDetailMessage.LiveSnapshotReceived({ list: draftReady }))
          .send(ListDetailMessage.LiveSnapshotReceived({ list: draftReady }));
        expect(story.model.refreshSeq).toBeGreaterThan(story.model.requestSeq + 1);

        // Trigger draw -> receives ReportedLocked (from 401 UnauthorizedError)
        story
          .send(ListDetailMessage.SetDrawDialogOpen({ open: true }))
          .send(ListDetailMessage.ConfirmedDrawList());
        expect(story.model.drawing).toBe(true);

        story.resolve(
          DrawSecretSantaList,
          ListDetailMessage.ReportedLocked({
            guard: { seq: story.model.requestSeq, listId: "list-alpha" },
          }),
        );

        expect(story.model.status).toBe("locked");
        expect(story.model.drawing).toBe(false);
        expect(story.model.drawDialogOpen).toBe(false);
      }).pipe(Effect.scoped),
  );

  it.effect(
    "suppresses self-triggered redraw SSE remounts while bumping drawEpoch on remote redraw and offline-reconnect reassignment",
    () =>
      Effect.gen(function* () {
        const makeDrawnList = (pairings: readonly [string, string, string]): SecretSantaList => ({
          ...LIST_A,
          status: "drawn",
          participants: [
            {
              id: "p1",
              listId: "list-alpha",
              name: "Alice",
              email: "alice@example.com",
              giftHint: null,
              assignment: {
                recipientId: pairings[0],
                recipientName: pairings[0],
                emailStatus: "sent",
                lastEmailSentAt: "2026-12-20T00:00:00.000Z",
                lastEmailError: null,
                revealedAt: null,
              },
              createdAt: "2026-12-20T00:00:00.000Z",
              updatedAt: "2026-12-20T00:00:00.000Z",
            },
            {
              id: "p2",
              listId: "list-alpha",
              name: "Bob",
              email: "bob@example.com",
              giftHint: null,
              assignment: {
                recipientId: pairings[1],
                recipientName: pairings[1],
                emailStatus: "sent",
                lastEmailSentAt: "2026-12-20T00:00:00.000Z",
                lastEmailError: null,
                revealedAt: null,
              },
              createdAt: "2026-12-20T00:00:00.000Z",
              updatedAt: "2026-12-20T00:00:00.000Z",
            },
            {
              id: "p3",
              listId: "list-alpha",
              name: "Clara",
              email: "clara@example.com",
              giftHint: null,
              assignment: {
                recipientId: pairings[2],
                recipientName: pairings[2],
                emailStatus: "sent",
                lastEmailSentAt: "2026-12-20T00:00:00.000Z",
                lastEmailError: null,
                revealedAt: null,
              },
              createdAt: "2026-12-20T00:00:00.000Z",
              updatedAt: "2026-12-20T00:00:00.000Z",
            },
          ],
        });

        const draw1 = makeDrawnList(["p2", "p3", "p1"]);
        const draw2 = makeDrawnList(["p3", "p1", "p2"]);

        const story = yield* Story.make(ListDetailRoutePageNoDeps, {
          id: "list-alpha",
          created: false,
        });
        story
          .resolve(
            ReadClipboardOrigin,
            ListDetailMessage.LoadedOrigin({ origin: "http://localhost" }),
          )
          .resolve(
            FetchListDetail,
            ListDetailMessage.CompletedLoadList({
              guard: { seq: 1, listId: "list-alpha" },
              list: draw1,
            }),
          );

        const initialEpoch = story.model.drawEpoch;

        // 1. Self-triggered redraw: SSE arrives without remounting DrawnAssignmentsSection
        story
          .send(ListDetailMessage.DrawnRedrawStarted())
          .send(ListDetailMessage.LiveListUpdated({ listId: "list-alpha", reason: "redraw" }));
        expect(story.model.drawEpoch).toBe(initialEpoch);
        expect(story.model.pendingSelfRedrawSse).toBe(0);

        // 2. Remote redraw from another tab bumps drawEpoch and refreshes snapshot
        story.send(ListDetailMessage.LiveListUpdated({ listId: "list-alpha", reason: "redraw" }));
        expect(story.model.drawEpoch).toBe(initialEpoch + 1);
        story.resolve(
          RefreshListSnapshot,
          ListDetailMessage.CompletedRefreshList({
            guard: { seq: story.model.refreshSeq, listId: "list-alpha" },
            list: draw2,
          }),
        );

        // 3. Offline-then-reconnect SSE init snapshot with unchanged recipients keeps drawEpoch stable
        story.send(ListDetailMessage.LiveSnapshotReceived({ list: draw2 }));
        expect(story.model.drawEpoch).toBe(initialEpoch + 1);

        // 4. Offline-then-reconnect SSE init snapshot after a remote redraw resets Spoiler Shield
        story.send(ListDetailMessage.LiveSnapshotReceived({ list: draw1 }));
        expect(story.model.drawEpoch).toBe(initialEpoch + 2);
      }).pipe(Effect.scoped),
  );

  it.effect(
    "does not drop an in-flight Cycle Splice refresh when a worker LiveDeliveryUpdated SSE event arrives concurrently",
    () =>
      Effect.gen(function* () {
        const makeParticipant = (
          id: string,
          name: string,
          recipientId: string,
          emailStatus: "pending" | "sent",
        ): Participant => ({
          id,
          listId: "list-alpha",
          name,
          email: `${id}@example.com`,
          giftHint: null,
          assignment: {
            recipientId,
            recipientName: recipientId,
            emailStatus,
            lastEmailSentAt: emailStatus === "sent" ? "2026-12-20T00:00:00.000Z" : null,
            lastEmailError: null,
            revealedAt: null,
          },
          createdAt: "2026-12-20T00:00:00.000Z",
          updatedAt: "2026-12-20T00:00:00.000Z",
        });

        const threePersonList: SecretSantaList = {
          ...LIST_A,
          status: "drawn",
          participants: [
            makeParticipant("p1", "Alice", "p2", "sent"),
            makeParticipant("p2", "Bob", "p3", "sent"),
            makeParticipant("p3", "Clara", "p1", "sent"),
          ],
        };
        const fourPersonPending: SecretSantaList = {
          ...LIST_A,
          status: "drawn",
          participants: [
            makeParticipant("p1", "Alice", "p4", "pending"),
            makeParticipant("p2", "Bob", "p3", "sent"),
            makeParticipant("p3", "Clara", "p1", "sent"),
            makeParticipant("p4", "David", "p2", "pending"),
          ],
        };
        const fourPersonSent: SecretSantaList = {
          ...LIST_A,
          status: "drawn",
          participants: [
            makeParticipant("p1", "Alice", "p4", "sent"),
            makeParticipant("p2", "Bob", "p3", "sent"),
            makeParticipant("p3", "Clara", "p1", "sent"),
            makeParticipant("p4", "David", "p2", "sent"),
          ],
        };

        const story = yield* Story.make(ListDetailRoutePageNoDeps, {
          id: "list-alpha",
          created: false,
        });
        story
          .resolve(
            ReadClipboardOrigin,
            ListDetailMessage.LoadedOrigin({ origin: "http://localhost" }),
          )
          .resolve(
            FetchListDetail,
            ListDetailMessage.CompletedLoadList({
              guard: { seq: 1, listId: "list-alpha" },
              list: threePersonList,
            }),
          );

        // Cycle Splice triggers RefreshListSnapshot
        story.send(ListDetailMessage.DrawnRefreshRequested()).keepPending(RefreshListSnapshot);
        const firstRefreshSeq = story.model.refreshSeq;

        // BullMQ worker sends email and broadcasts delivery_updated BEFORE the refresh GET returns
        story.send(
          ListDetailMessage.LiveDeliveryUpdated({
            listId: "list-alpha",
            participantId: "p4",
            emailStatus: "sent",
            lastEmailSentAt: "2026-12-20T00:01:00.000Z",
            lastEmailError: null,
          }),
        );

        // The in-flight refresh MUST still apply the 4-participant list AND queue a follow-up refresh
        story.resolve(
          RefreshListSnapshot,
          ListDetailMessage.CompletedRefreshList({
            guard: { seq: firstRefreshSeq, listId: "list-alpha" },
            list: fourPersonPending,
          }),
        );
        expect(story.model.list?.participants).toHaveLength(4);
        expect(story.model.refreshInFlight).toBe(true);

        // Follow-up refresh converges cleanly to all 4 sent
        story.resolve(
          RefreshListSnapshot,
          ListDetailMessage.CompletedRefreshList({
            guard: { seq: story.model.refreshSeq, listId: "list-alpha" },
            list: fourPersonSent,
          }),
        );
        expect(story.model.list?.participants).toHaveLength(4);
        expect(
          story.model.list?.participants.every((p) => p.assignment?.emailStatus === "sent"),
        ).toBe(true);
        expect(story.model.refreshInFlight).toBe(false);
      }).pipe(Effect.scoped),
  );
});
