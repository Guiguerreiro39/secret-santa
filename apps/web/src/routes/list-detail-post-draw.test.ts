import * as HtmlLocator from "@effect/ui/html/testing/HtmlLocator";
import * as HtmlPlay from "@effect/ui/html/testing/HtmlPlay";
import * as Router from "@effect/ui/Router";
import * as Locator from "@effect/ui/testing/Locator";
import * as Story from "@effect/ui/testing/Story";
import * as TestHost from "@effect/ui/testing/TestHost";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { App } from "#app/app";
import {
  DrawnAssignmentsEvents,
  DrawnAssignmentsMessage,
  DrawnAssignmentsSectionNoDeps,
  SpliceParticipantCommand,
} from "#features/lists/ui/drawn-assignments-section";
import type { Participant, SecretSantaList } from "#shared/api/client";
import { AppRoute } from "#shared/routing/routes";
import { makeAppTestLayer } from "#test/fakes/app-layer";
import { jsonResponse, makeTestHttpClient } from "#test/fakes/http";
import { formatSseFrame, makeTestSseStream } from "#test/fakes/sse";

function makeDrawnList4(id = "list-post-draw"): SecretSantaList {
  const participants: Participant[] = [
    {
      id: "p-clara",
      listId: id,
      name: "Clara",
      email: "clara@example.com",
      giftHint: "Wool socks",
      assignment: {
        recipientId: "p-mateus",
        recipientName: "Mateus",
        emailStatus: "sent",
        lastEmailSentAt: "2026-12-20T10:00:00.000Z",
        lastEmailError: null,
        revealedAt: "2026-12-20T10:05:00.000Z",
      },
      createdAt: "2026-12-20T00:00:00.000Z",
      updatedAt: "2026-12-20T00:00:00.000Z",
    },
    {
      id: "p-mateus",
      listId: id,
      name: "Mateus",
      email: "mateus@example.com",
      giftHint: null,
      assignment: {
        recipientId: "p-sofia",
        recipientName: "Sofia",
        emailStatus: "sent",
        lastEmailSentAt: "2026-12-20T10:00:00.000Z",
        lastEmailError: null,
        revealedAt: null,
      },
      createdAt: "2026-12-20T00:01:00.000Z",
      updatedAt: "2026-12-20T00:01:00.000Z",
    },
    {
      id: "p-sofia",
      listId: id,
      name: "Sofia",
      email: "sofia@example.com",
      giftHint: null,
      assignment: {
        recipientId: "p-lucas",
        recipientName: "Lucas",
        emailStatus: "sent",
        lastEmailSentAt: "2026-12-20T10:00:00.000Z",
        lastEmailError: null,
        revealedAt: "2026-12-20T10:06:00.000Z",
      },
      createdAt: "2026-12-20T00:02:00.000Z",
      updatedAt: "2026-12-20T00:02:00.000Z",
    },
    {
      id: "p-lucas",
      listId: id,
      name: "Lucas",
      email: "lucas@example.com",
      giftHint: null,
      assignment: {
        recipientId: "p-clara",
        recipientName: "Clara",
        emailStatus: "pending",
        lastEmailSentAt: null,
        lastEmailError: null,
        revealedAt: null,
      },
      createdAt: "2026-12-20T00:03:00.000Z",
      updatedAt: "2026-12-20T00:03:00.000Z",
    },
  ];

  return {
    id,
    name: "Guerreiro Christmas 2026",
    exchangeDate: "2026-12-24",
    budget: "$40",
    description: "Ho ho ho!",
    status: "drawn",
    participants,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  };
}

function makeDrawnList3(id = "list-min-three"): SecretSantaList {
  return {
    id,
    name: "Cozy Trio 2026",
    exchangeDate: "2026-12-24",
    budget: "$30",
    description: null,
    status: "drawn",
    participants: [
      {
        id: "p-clara",
        listId: id,
        name: "Clara",
        email: "clara@example.com",
        giftHint: "Warm socks",
        assignment: {
          recipientId: "p-mateus",
          recipientName: "Mateus",
          emailStatus: "sent",
          lastEmailSentAt: "2026-12-20T10:00:00.000Z",
          lastEmailError: null,
          revealedAt: "2026-12-20T10:05:00.000Z",
        },
        createdAt: "2026-12-20T00:00:00.000Z",
        updatedAt: "2026-12-20T00:00:00.000Z",
      },
      {
        id: "p-mateus",
        listId: id,
        name: "Mateus",
        email: "mateus@example.com",
        giftHint: null,
        assignment: {
          recipientId: "p-sofia",
          recipientName: "Sofia",
          emailStatus: "pending",
          lastEmailSentAt: null,
          lastEmailError: null,
          revealedAt: null,
        },
        createdAt: "2026-12-20T00:01:00.000Z",
        updatedAt: "2026-12-20T00:01:00.000Z",
      },
      {
        id: "p-sofia",
        listId: id,
        name: "Sofia",
        email: "sofia@example.com",
        giftHint: null,
        assignment: {
          recipientId: "p-clara",
          recipientName: "Clara",
          emailStatus: "sent",
          lastEmailSentAt: "2026-12-20T10:00:00.000Z",
          lastEmailError: null,
          revealedAt: null,
        },
        createdAt: "2026-12-20T00:02:00.000Z",
        updatedAt: "2026-12-20T00:02:00.000Z",
      },
    ],
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  };
}

describe("ListDetailRoutePage Post-Draw Mutations & Live SSE", () => {
  it.effect(
    "supports Add Late Participant (Cycle Splice feedback), Drawn Edit (in-place vs email rotation warning), and Cycle Collapse removal at n >= 4 (spoiler-safe giver warning)",
    () =>
      Effect.gen(function* () {
        let currentList = makeDrawnList4();

        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/lists/list-post-draw": () => jsonResponse(currentList),
          "POST /api/v1/lists/list-post-draw/participants": ({ body }) => {
            const payload = body as { name: string; email: string; giftHint?: string | null };
            const helena: Participant = {
              id: "p-helena",
              listId: "list-post-draw",
              name: payload.name,
              email: payload.email,
              giftHint: payload.giftHint ?? null,
              assignment: {
                recipientId: "p-sofia",
                recipientName: "Sofia",
                emailStatus: "pending",
                lastEmailSentAt: null,
                lastEmailError: null,
                revealedAt: null,
              },
              createdAt: "2026-12-20T00:04:00.000Z",
              updatedAt: "2026-12-20T00:04:00.000Z",
            };
            currentList = {
              ...currentList,
              participants: [
                ...currentList.participants.map((p) =>
                  p.id === "p-mateus" && p.assignment !== null
                    ? {
                        ...p,
                        assignment: {
                          ...p.assignment,
                          recipientId: "p-helena",
                          recipientName: "Helena",
                          emailStatus: "pending" as const,
                          revealedAt: null,
                        },
                      }
                    : p,
                ),
                helena,
              ],
            };
            return jsonResponse(
              {
                ...helena,
                affectedGiver: { id: "p-mateus", name: "Mateus", wasRevealed: false },
              },
              { status: 201 },
            );
          },
          "PATCH /api/v1/lists/list-post-draw/participants/p-clara": ({ body }) => {
            const payload = body as { name?: string; email?: string; giftHint?: string | null };
            const clara = currentList.participants.find((p) => p.id === "p-clara");
            if (clara === undefined) {
              return jsonResponse(
                { error: { code: "NOT_FOUND", message: "Not found", requestId: "req-404" } },
                { status: 404 },
              );
            }
            const emailChanged = payload.email !== undefined && payload.email !== clara.email;
            const updated: Participant = {
              ...clara,
              name: payload.name ?? clara.name,
              email: payload.email ?? clara.email,
              giftHint: payload.giftHint !== undefined ? payload.giftHint : clara.giftHint,
              assignment: clara.assignment
                ? {
                    ...clara.assignment,
                    ...(emailChanged ? { emailStatus: "pending" as const, revealedAt: null } : {}),
                  }
                : null,
            };
            currentList = {
              ...currentList,
              participants: currentList.participants.map((p) => (p.id === "p-clara" ? updated : p)),
            };
            return jsonResponse(updated);
          },
          "DELETE /api/v1/lists/list-post-draw/participants/p-lucas": () => {
            currentList = {
              ...currentList,
              participants: currentList.participants
                .filter((p) => p.id !== "p-lucas")
                .map((p) =>
                  p.id === "p-sofia" && p.assignment !== null
                    ? {
                        ...p,
                        assignment: {
                          ...p.assignment,
                          recipientId: "p-clara",
                          recipientName: "Clara",
                          emailStatus: "pending" as const,
                          revealedAt: null,
                        },
                      }
                    : p,
                ),
            };
            return jsonResponse({
              deletedParticipantId: "p-lucas",
              affectedGiver: { id: "p-sofia", name: "Sofia", wasRevealed: true },
            });
          },
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.ListDetail({ params: { id: "list-post-draw" } }),
          });
          yield* TestHost.settle;

          // 1. Add Late Participant -> Cycle Splice dialog & feedback banner naming Mateus
          yield* play.click(HtmlLocator.role("button", { name: "Add Late Participant" }));
          yield* TestHost.settle;
          const addForm = Locator.testId("add-late-participant-form");
          yield* play.expect(Locator.text("performs a Cycle Splice")).toExist();
          yield* play.type(
            HtmlLocator.label("Participant Name").pipe(Locator.inside(addForm)),
            "Helena",
          );
          yield* play.type(
            HtmlLocator.label("Email Address").pipe(Locator.inside(addForm)),
            "helena@example.com",
          );
          yield* play.click(
            HtmlLocator.role("button", { name: "Add & Splice Into Cycle" }).pipe(
              Locator.inside(addForm),
            ),
          );
          yield* TestHost.settle;

          yield* play
            .expect(
              Locator.text("Cycle Splice complete! Helena joined the exchange. Only Mateus").pipe(
                Locator.inside(Locator.testId("mutation-feedback-banner")),
              ),
            )
            .toExist();
          yield* play.expect(Locator.testId("drawn-participant-row-p-helena")).toExist();

          // 2. Edit Clara's email -> shows email rotation notice & saves with rotated feedback
          yield* play.click(HtmlLocator.role("button", { name: "Edit Clara" }));
          yield* TestHost.settle;
          const editForm = Locator.testId("edit-drawn-participant-form");
          yield* play.expect(Locator.testId("email-rotation-notice")).toBeAbsent();
          yield* play.type(
            HtmlLocator.label("Email Address").pipe(Locator.inside(editForm)),
            "clara.updated@example.com",
          );
          yield* play.expect(Locator.testId("email-rotation-notice")).toExist();
          yield* play.click(
            HtmlLocator.role("button", { name: "Save & Send Fresh Invite" }).pipe(
              Locator.inside(editForm),
            ),
          );
          yield* TestHost.settle;

          yield* play
            .expect(
              Locator.text("Updated Clara’s email to clara.updated@example.com").pipe(
                Locator.inside(Locator.testId("mutation-feedback-banner")),
              ),
            )
            .toExist();

          // 3. Remove Lucas (n >= 4) -> Cycle Collapse dialog names Sofia (who had revealed!) without leaking who Lucas drew
          yield* play.click(HtmlLocator.role("button", { name: "Remove Lucas" }));
          yield* TestHost.settle;
          yield* play
            .expect(HtmlLocator.role("heading", { name: /Remove “Lucas” via Cycle Collapse\?/i }))
            .toExist();
          yield* play
            .expect(
              Locator.text(
                "Only Sofia will be reassigned and emailed an updated Secret Santa notice—heads up, Sofia had already revealed their previous Assignment",
              ),
            )
            .toExist();
          // Spoiler Shield stays intact: never reveals "Buying for Clara"
          yield* play.expect(Locator.text("Buying for Clara")).toBeAbsent();

          yield* play.click(HtmlLocator.role("button", { name: "Remove & Reassign Giver" }));
          yield* TestHost.settle;

          yield* play.expect(Locator.testId("drawn-participant-row-p-lucas")).toBeAbsent();
          yield* play
            .expect(
              Locator.text(
                "Cycle Collapse complete! Lucas was removed. Only Sofia was reassigned—heads up, they had already revealed",
              ).pipe(Locator.inside(Locator.testId("mutation-feedback-banner"))),
            )
            .toExist();
        }).pipe(
          Effect.scoped,
          Effect.provide(makeAppTestLayer({ url: "/lists/list-post-draw", httpClient: fakeHttp })),
        );
      }),
  );

  it.effect(
    "guides organizer on n == 3 removal ('Add a Participant First' / 'Reset List to Draft' with clean modal transitions), plus Redraw All & Reset to Draft confirmations",
    () =>
      Effect.gen(function* () {
        let currentList = makeDrawnList3();
        let redrawCount = 0;
        let resetCount = 0;

        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/lists/list-min-three": () => jsonResponse(currentList),
          "POST /api/v1/lists/list-min-three/redraw": () => {
            redrawCount += 1;
            currentList = {
              ...currentList,
              participants: currentList.participants.map((p) => ({
                ...p,
                assignment: p.assignment
                  ? { ...p.assignment, emailStatus: "pending" as const, revealedAt: null }
                  : null,
              })),
            };
            return jsonResponse(currentList);
          },
          "POST /api/v1/lists/list-min-three/reset": () => {
            resetCount += 1;
            currentList = {
              ...currentList,
              status: "draft",
              participants: currentList.participants.map((p) => ({ ...p, assignment: null })),
            };
            return jsonResponse(currentList);
          },
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.ListDetail({ params: { id: "list-min-three" } }),
          });
          yield* TestHost.settle;

          // At n == 3, clicking Remove opens guidance dialog instead of destructive collapse
          yield* play.click(HtmlLocator.role("button", { name: "Remove Clara" }));
          yield* TestHost.settle;
          yield* play.expect(Locator.testId("min-participants-drawn-dialog")).toExist();
          yield* play
            .expect(HtmlLocator.role("heading", { name: "At Least 3 Participants Required" }))
            .toExist();

          // Choosing "Add a Participant First" closes guidance dialog and opens Add Late Participant dialog (zero stacked modals!)
          yield* play.click(HtmlLocator.role("button", { name: "Add a Participant First" }));
          yield* TestHost.settle;
          yield* play.expect(Locator.testId("min-participants-drawn-dialog")).toBeAbsent();
          yield* play.expect(Locator.testId("add-late-participant-form")).toExist();
          yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
          yield* TestHost.settle;

          // Redraw All warns 1 of 3 has already revealed -> confirming redraws and resets revealed count
          yield* play.click(HtmlLocator.role("button", { name: "Redraw All" }));
          yield* TestHost.settle;
          yield* play
            .expect(Locator.text("Warning: 1 of 3 Participants has already revealed their gift!"))
            .toExist();
          yield* play.click(HtmlLocator.role("button", { name: "Confirm Redraw All" }));
          yield* TestHost.settle;

          expect(redrawCount).toBe(1);
          yield* play
            .expect(
              Locator.text("Redraw complete! All 3 Participants have fresh Assignments").pipe(
                Locator.inside(Locator.testId("mutation-feedback-banner")),
              ),
            )
            .toExist();

          // Re-open n == 3 guidance and choose "Reset List to Draft" -> opens Reset AlertDialog cleanly -> transitions to Draft!
          yield* play.click(HtmlLocator.role("button", { name: "Remove Mateus" }));
          yield* TestHost.settle;
          yield* play.click(HtmlLocator.role("button", { name: "Reset List to Draft" }));
          yield* TestHost.settle;
          yield* play.expect(Locator.testId("min-participants-drawn-dialog")).toBeAbsent();
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Reset List to Draft?" }))
            .toExist();

          yield* play.click(HtmlLocator.role("button", { name: "Confirm Reset to Draft" }));
          yield* TestHost.settle;

          expect(resetCount).toBe(1);
          yield* play.expect(Locator.testId("draw-action-bar")).toExist();
          yield* play.expect(Locator.testId("drawn-assignments-section")).toBeAbsent();
          yield* play
            .expect(
              Locator.text("Secret Santa List reset to Draft.").pipe(
                Locator.inside(Locator.testId("reset-feedback-banner")),
              ),
            )
            .toExist();
        }).pipe(
          Effect.scoped,
          Effect.provide(makeAppTestLayer({ url: "/lists/list-min-three", httpClient: fakeHttp })),
        );
      }),
  );

  it.effect(
    "subscribes to Live SSE when unlocked, updates delivery & reveal badges live, and deterministically closes SSE stream on route change and lock",
    () =>
      Effect.gen(function* () {
        const listA = makeDrawnList3("list-sse-a");
        const listB = makeDrawnList3("list-sse-b");
        const sseA = yield* makeTestSseStream({
          initialFrames: [
            formatSseFrame({ event: "init", retry: 3000, data: { v: 1, list: listA } }),
          ],
        });
        const sseB = yield* makeTestSseStream({
          initialFrames: [
            formatSseFrame({ event: "init", retry: 3000, data: { v: 1, list: listB } }),
          ],
        });

        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/lists/list-sse-a": () => jsonResponse(listA),
          "GET /api/v1/lists/list-sse-a/live": (ctx) => sseA.responseFor(ctx.request),
          "GET /api/v1/lists/list-sse-b": () => jsonResponse(listB),
          "GET /api/v1/lists/list-sse-b/live": (ctx) => sseB.responseFor(ctx.request),
          "POST /api/v1/lists/list-sse-b/lock": () => jsonResponse({ locked: true }),
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.ListDetail({ params: { id: "list-sse-a" } }),
          });
          yield* TestHost.settle;

          // Live pill appears after init snapshot
          yield* Effect.yieldNow;
          yield* TestHost.settle;
          yield* play.expect(Locator.testId("live-status-pill")).toHaveText("Live");
          expect(yield* sseA.openCount()).toBe(1);
          expect(yield* sseA.isClosed()).toBe(false);

          // Mateus starts Pending + Unopened
          const mateusRow = Locator.testId("drawn-participant-row-p-mateus");
          yield* play.expect(Locator.text("Pending").pipe(Locator.inside(mateusRow))).toExist();
          yield* play.expect(Locator.text("Unopened").pipe(Locator.inside(mateusRow))).toExist();

          // Push delivery_updated SSE event -> Mateus flips to Sent live without reload!
          yield* sseA.pushEvent("delivery_updated", {
            v: 1,
            listId: "list-sse-a",
            participantId: "p-mateus",
            deliveryVersion: 1,
            emailStatus: "sent",
            lastEmailSentAt: "2026-12-20T12:00:00.000Z",
            lastEmailError: null,
          });
          yield* TestHost.settle;
          yield* play.expect(Locator.text("Sent").pipe(Locator.inside(mateusRow))).toExist();
          yield* play.expect(Locator.text("Pending").pipe(Locator.inside(mateusRow))).toBeAbsent();

          // Push participant_revealed SSE event -> Mateus flips to Revealed live without reload!
          yield* sseA.pushEvent("participant_revealed", {
            v: 1,
            listId: "list-sse-a",
            participantId: "p-mateus",
            revealedAt: "2026-12-20T12:05:00.000Z",
          });
          yield* TestHost.settle;
          yield* play.expect(Locator.text("Revealed").pipe(Locator.inside(mateusRow))).toExist();

          // Push list_updated SSE event -> refreshes list snapshot cleanly
          yield* sseA.pushEvent("list_updated", {
            v: 1,
            listId: "list-sse-a",
            reason: "participant_updated",
          });
          yield* TestHost.settle;
          yield* play.expect(Locator.testId("live-status-pill")).toHaveText("Live");

          // Route transition List A -> List B interrupts & closes List A's SSE stream cleanly!
          const router = yield* Router.Router;
          yield* router.push(AppRoute.ListDetail({ params: { id: "list-sse-b" } }));
          yield* TestHost.settle;

          expect(yield* sseA.isClosed()).toBe(true);
          expect(yield* sseB.openCount()).toBe(1);
          expect(yield* sseB.isClosed()).toBe(false);

          // Locking List B interrupts & closes List B's SSE stream cleanly!
          yield* play.click(HtmlLocator.role("button", { name: "Lock List" }));
          yield* TestHost.settle;

          expect(yield* sseB.isClosed()).toBe(true);
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Unlock Secret Santa List" }))
            .toExist();
        }).pipe(
          Effect.scoped,
          Effect.provide(
            makeAppTestLayer({ url: "/lists/list-sse-a", httpClient: fakeHttp, liveSse: true }),
          ),
        );
      }),
  );

  it.effect(
    "Story: enforces single-open-modal invariant and ignores stale SpliceParticipantCommand completions",
    () =>
      Effect.gen(function* () {
        const list = makeDrawnList3();
        const story = yield* Story.make(DrawnAssignmentsSectionNoDeps, {
          listId: list.id,
          participants: list.participants,
        });

        // Opening Redraw while Add dialog is open cleanly closes Add dialog (no stacked modals)
        story
          .send(DrawnAssignmentsMessage.SetAddDialogOpen({ open: true }))
          .send(DrawnAssignmentsMessage.SetRedrawDialogOpen({ open: true }));
        expect(story.model.addDialogOpen).toBe(false);
        expect(story.model.redrawDialogOpen).toBe(true);

        // Start a Splice request (seq: 2), then deliver a stale completion (seq: 1) -> must be ignored
        story
          .send(DrawnAssignmentsMessage.SetAddDialogOpen({ open: true }))
          .send(DrawnAssignmentsMessage.ChangedAddName({ value: "Lucas" }))
          .send(DrawnAssignmentsMessage.ChangedAddEmail({ value: "lucas@example.com" }))
          .send(DrawnAssignmentsMessage.SubmittedAddLateParticipant())
          .keepPending(SpliceParticipantCommand);

        const baseParticipant = list.participants[0];
        expect(baseParticipant).toBeDefined();
        if (baseParticipant === undefined) {
          return;
        }

        story.send(
          DrawnAssignmentsMessage.SucceededAddLateParticipant({
            guard: { seq: 1, listId: list.id },
            participant: {
              ...baseParticipant,
              id: "p-stale",
              name: "Stale",
            },
            affectedGiver: { id: "p-mateus", name: "Mateus", wasRevealed: false },
          }),
        );
        expect(story.model.addSubmitting).toBe(true);

        // Now resolve matching seq: 2 -> closes dialog and emits RefreshRequested
        story
          .resolve(
            SpliceParticipantCommand,
            DrawnAssignmentsMessage.SucceededAddLateParticipant({
              guard: { seq: 2, listId: list.id },
              participant: {
                ...baseParticipant,
                id: "p-lucas",
                name: "Lucas",
              },
              affectedGiver: { id: "p-mateus", name: "Mateus", wasRevealed: false },
            }),
          )
          .emitted(DrawnAssignmentsEvents.RefreshRequested());
        expect(story.model.addSubmitting).toBe(false);
        expect(story.model.addDialogOpen).toBe(false);
      }).pipe(Effect.scoped),
  );
});
