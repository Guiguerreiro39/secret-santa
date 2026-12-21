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
  BulkResendEmailsCommand,
  CopyParticipantRevealLinkCommand,
  DrawnAssignmentsEvents,
  DrawnAssignmentsMessage,
  DrawnAssignmentsSectionNoDeps,
  ResendParticipantEmailCommand,
} from "#features/lists/ui/drawn-assignments-section";
import type { Participant, SecretSantaList } from "#shared/api/client";
import { ClipboardService } from "#shared/lib/clipboard";
import { AppRoute } from "#shared/routing/routes";
import { makeAppTestLayer } from "#test/fakes/app-layer";
import { jsonResponse, makeTestHttpClient } from "#test/fakes/http";

function makeDraftParticipant(id: string, name: string, email: string): Participant {
  return {
    id,
    listId: "list-draw",
    name,
    email,
    giftHint: null,
    assignment: null,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  };
}

const DRAWN_SOFIA: Participant = {
  id: "p-sofia",
  listId: "list-draw",
  name: "Sofia",
  email: "sofia@example.com",
  giftHint: null,
  assignment: {
    recipientId: "p-clara",
    recipientName: "Clara",
    emailStatus: "failed",
    lastEmailSentAt: null,
    lastEmailError: "SMTP 550 mailbox unavailable",
    revealedAt: null,
  },
  createdAt: "2026-12-20T00:02:00.000Z",
  updatedAt: "2026-12-20T00:02:00.000Z",
};

const DRAWN_SOFIA_PENDING: Participant = {
  ...DRAWN_SOFIA,
  assignment: {
    recipientId: "p-clara",
    recipientName: "Clara",
    emailStatus: "pending",
    lastEmailSentAt: null,
    lastEmailError: null,
    revealedAt: null,
  },
};

const DRAWN_PARTICIPANTS: Participant[] = [
  {
    id: "p-clara",
    listId: "list-draw",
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
    listId: "list-draw",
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
  DRAWN_SOFIA,
];

const DRAWN_LIST_A: SecretSantaList = {
  id: "list-draw",
  name: "Guerreiro Christmas 2026",
  exchangeDate: "2026-12-24",
  budget: "$40",
  description: "Happy Holidays!",
  status: "drawn",
  participants: DRAWN_PARTICIPANTS,
  createdAt: "2026-12-20T00:00:00.000Z",
  updatedAt: "2026-12-20T00:00:00.000Z",
};

const DRAWN_LIST_B: SecretSantaList = {
  id: "list-other",
  name: "Office Holiday Swap",
  exchangeDate: "2026-12-19",
  budget: "$25",
  description: null,
  status: "drawn",
  participants: [
    {
      id: "p-b1",
      listId: "list-other",
      name: "Alice",
      email: "alice@example.com",
      giftHint: null,
      assignment: {
        recipientId: "p-b2",
        recipientName: "Bob",
        emailStatus: "sent",
        lastEmailSentAt: "2026-12-20T10:00:00.000Z",
        lastEmailError: null,
        revealedAt: null,
      },
      createdAt: "2026-12-20T00:00:00.000Z",
      updatedAt: "2026-12-20T00:00:00.000Z",
    },
    {
      id: "p-b2",
      listId: "list-other",
      name: "Bob",
      email: "bob@example.com",
      giftHint: null,
      assignment: {
        recipientId: "p-b3",
        recipientName: "Carol",
        emailStatus: "sent",
        lastEmailSentAt: "2026-12-20T10:00:00.000Z",
        lastEmailError: null,
        revealedAt: null,
      },
      createdAt: "2026-12-20T00:01:00.000Z",
      updatedAt: "2026-12-20T00:01:00.000Z",
    },
    {
      id: "p-b3",
      listId: "list-other",
      name: "Carol",
      email: "carol@example.com",
      giftHint: null,
      assignment: {
        recipientId: "p-b1",
        recipientName: "Alice",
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

describe("ListDetailRoutePage Draw, Spoiler Shield, Copy Reveal Link & Resend", () => {
  it.effect(
    "disables Draw & Send Emails when < 3 Participants, enables at 3, confirms via dialog, and transitions into Drawn Spoiler Shield workspace",
    () =>
      Effect.gen(function* () {
        let currentList: SecretSantaList = {
          id: "list-draw",
          name: "Guerreiro Christmas 2026",
          exchangeDate: "2026-12-24",
          budget: "$40",
          description: "Happy Holidays!",
          status: "draft",
          participants: [
            makeDraftParticipant("p-clara", "Clara", "clara@example.com"),
            makeDraftParticipant("p-mateus", "Mateus", "mateus@example.com"),
          ],
          createdAt: "2026-12-20T00:00:00.000Z",
          updatedAt: "2026-12-20T00:00:00.000Z",
        };
        let drawCalled = 0;

        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/lists/list-draw": () => jsonResponse(currentList),
          "POST /api/v1/lists/list-draw/participants": () => {
            const third = makeDraftParticipant("p-sofia", "Sofia", "sofia@example.com");
            currentList = {
              ...currentList,
              participants: [...currentList.participants, third],
            };
            return jsonResponse({ ...third, affectedGiver: null }, { status: 201 });
          },
          "POST /api/v1/lists/list-draw/draw": () => {
            drawCalled += 1;
            currentList = DRAWN_LIST_A;
            return jsonResponse(DRAWN_LIST_A);
          },
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.ListDetail({ params: { id: "list-draw" } }),
          });
          yield* TestHost.settle;

          // At 2 participants, Draw & Send Emails is disabled with clear guidance
          const drawTrigger = HtmlLocator.role("button", { name: "Draw & Send Emails" });
          yield* play.expect(drawTrigger).toBeDisabled();
          yield* play
            .expect(
              Locator.text("Add 1 more Participant (minimum 3) to unlock Draw & Send Emails."),
            )
            .toExist();

          // Add 3rd participant -> Draw & Send Emails becomes enabled
          const addForm = Locator.testId("add-participant-form");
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

          yield* play
            .expect(
              Locator.text(
                "All 3 Participants will be assigned in a single surprise cycle and emailed their private Reveal Link.",
              ),
            )
            .toExist();

          // Clicking Draw & Send Emails opens confirmation dialog
          yield* play.click(drawTrigger);
          yield* TestHost.settle;
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Draw Secret Santa & Send Emails?" }))
            .toExist();

          yield* play.click(HtmlLocator.role("button", { name: "Confirm Draw & Send" }));
          yield* TestHost.settle;

          expect(drawCalled).toBe(1);
          // Now in Drawn state with Spoiler Shield masking all pairings by default!
          yield* play.expect(Locator.testId("drawn-assignments-section")).toExist();
          yield* play.expect(Locator.testId("pairing-masked-p-clara")).toExist();
          yield* play.expect(Locator.text("Buying for Mateus")).toBeAbsent();
          yield* play.expect(Locator.text("Buying for Sofia")).toBeAbsent();
          yield* play.expect(Locator.text("Buying for Clara")).toBeAbsent();
        }).pipe(
          Effect.scoped,
          Effect.provide(makeAppTestLayer({ url: "/lists/list-draw", httpClient: fakeHttp })),
        );
      }),
  );

  it.effect(
    "supports per-row Spoiler Shield peek, Reveal All Assignments toggle, Copy Reveal Link, per-row Resend (including 429 cooldown), and bulk Resend",
    () =>
      Effect.gen(function* () {
        let currentList: SecretSantaList = {
          ...DRAWN_LIST_A,
          participants: DRAWN_PARTICIPANTS.map((p) => ({
            ...p,
            assignment: p.assignment ? { ...p.assignment } : null,
          })),
        };
        const resendBulkScopes: string[] = [];

        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/lists/list-draw": () => jsonResponse(currentList),
          "GET /api/v1/lists/list-draw/participants/p-clara/reveal-link": () =>
            jsonResponse({ revealUrl: "https://santa.example.com/reveal/clara-secret-token" }),
          "POST /api/v1/lists/list-draw/participants/p-clara/resend": () =>
            jsonResponse(
              {
                error: {
                  code: "RESEND_COOLDOWN",
                  message: "Please wait 22s before resending this invite email.",
                  requestId: "req-cooldown",
                  details: { retryAfterSeconds: 22 },
                },
              },
              { status: 429 },
            ),
          "POST /api/v1/lists/list-draw/participants/p-sofia/resend": () => {
            currentList = {
              ...currentList,
              participants: currentList.participants.map((p) =>
                p.id === "p-sofia" ? DRAWN_SOFIA_PENDING : p,
              ),
            };
            return jsonResponse(DRAWN_SOFIA_PENDING);
          },
          "POST /api/v1/lists/list-draw/resend": ({ body }) => {
            const scope = (body as { scope: string }).scope;
            resendBulkScopes.push(scope);
            return jsonResponse({ queuedCount: 2, skippedCooldownCount: 1 });
          },
        });

        const clipboard = ClipboardService.makeMemory({ origin: "https://santa.example.com" });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.ListDetail({ params: { id: "list-draw" } }),
          });
          yield* TestHost.settle;

          // Summary strip & status badges visible
          const summary = Locator.testId("delivery-summary-strip");
          yield* play.expect(Locator.text("1 / 3").pipe(Locator.inside(summary))).toExist();
          yield* play.expect(Locator.text("1 Pending").pipe(Locator.inside(summary))).toExist();
          yield* play.expect(Locator.text("Needs Retry").pipe(Locator.inside(summary))).toExist();
          yield* play
            .expect(Locator.text("Delivery error: SMTP 550 mailbox unavailable"))
            .toExist();

          // Default: all pairings masked behind Spoiler Shield
          yield* play.expect(Locator.testId("pairing-masked-p-clara")).toExist();
          yield* play.expect(Locator.testId("pairing-masked-p-mateus")).toExist();
          yield* play.expect(Locator.testId("pairing-masked-p-sofia")).toExist();
          yield* play.expect(Locator.text("Buying for Mateus")).toBeAbsent();

          // Per-row Reveal Assignment eye toggle reveals ONLY Clara's row
          yield* play.click(HtmlLocator.role("button", { name: "Reveal assignment for Clara" }));
          yield* play.expect(Locator.text("Buying for Mateus")).toExist();
          yield* play.expect(Locator.text("Buying for Sofia")).toBeAbsent();

          // Toggle back to hidden
          yield* play.click(HtmlLocator.role("button", { name: "Hide assignment for Clara" }));
          yield* play.expect(Locator.text("Buying for Mateus")).toBeAbsent();

          // Global Reveal All Assignments switch reveals every row, and turning off hides all again
          const revealAllSwitch = HtmlLocator.role("switch", { name: "Reveal All Assignments" });
          yield* play.click(revealAllSwitch);
          yield* play.expect(Locator.text("Buying for Mateus")).toExist();
          yield* play.expect(Locator.text("Buying for Sofia")).toExist();
          yield* play.expect(Locator.text("Buying for Clara")).toExist();

          yield* play.click(revealAllSwitch);
          yield* play.expect(Locator.text("Buying for Mateus")).toBeAbsent();
          yield* play.expect(Locator.text("Buying for Sofia")).toBeAbsent();
          yield* play.expect(Locator.text("Buying for Clara")).toBeAbsent();

          // Copy Reveal Link fetches Organizer-only endpoint and copies URL to ClipboardService
          yield* play.click(HtmlLocator.role("button", { name: "Copy Reveal Link for Clara" }));
          yield* TestHost.settle;
          expect(yield* clipboard.copied()).toEqual([
            "https://santa.example.com/reveal/clara-secret-token",
          ]);

          // Per-row Resend handles 429 cooldown gracefully with friendly inline feedback
          yield* play.click(HtmlLocator.role("button", { name: "Resend email to Clara" }));
          yield* TestHost.settle;
          yield* play
            .expect(Locator.text("Already emailed recently. Wait 22s before resending to Clara."))
            .toExist();

          // Per-row Resend on failed participant resets status to Pending and clears error
          yield* play.click(HtmlLocator.role("button", { name: "Resend email to Sofia" }));
          yield* TestHost.settle;
          yield* play
            .expect(Locator.text("Delivery error: SMTP 550 mailbox unavailable"))
            .toBeAbsent();

          // Bulk Resend to Unopened reports queued & skipped cooldown counts
          yield* play.click(HtmlLocator.role("button", { name: "Resend to Unopened" }));
          yield* TestHost.settle;
          expect(resendBulkScopes).toEqual(["unopened"]);
          yield* play
            .expect(
              Locator.text("Queued 2 invite emails. Skipped 1 recently emailed (30s cooldown)."),
            )
            .toExist();
        }).pipe(
          Effect.scoped,
          Effect.provide(
            makeAppTestLayer({
              url: "/lists/list-draw",
              httpClient: fakeHttp,
              clipboard,
            }),
          ),
        );
      }),
  );

  it.effect(
    "resets Spoiler Shield state when navigating to a different list or locking and re-unlocking the same list",
    () =>
      Effect.gen(function* () {
        let unlockedA = true;
        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/lists/list-draw": () =>
            unlockedA
              ? jsonResponse(DRAWN_LIST_A)
              : jsonResponse(
                  { error: { code: "LIST_LOCKED", message: "Locked", requestId: "req-l" } },
                  { status: 401 },
                ),
          "GET /api/v1/lists/list-other": () => jsonResponse(DRAWN_LIST_B),
          "POST /api/v1/lists/list-draw/lock": () => {
            unlockedA = false;
            return jsonResponse({ locked: true });
          },
          "POST /api/v1/lists/list-draw/unlock": () => {
            unlockedA = true;
            return jsonResponse(DRAWN_LIST_A);
          },
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.ListDetail({ params: { id: "list-draw" } }),
          });
          yield* TestHost.settle;

          // Unmask all pairings on List A
          yield* play.click(HtmlLocator.role("switch", { name: "Reveal All Assignments" }));
          yield* play.expect(Locator.text("Buying for Mateus")).toExist();

          // Navigate to List B -> Spoiler Shield MUST be masked by default!
          const router = yield* Router.Router;
          yield* router.push(AppRoute.ListDetail({ params: { id: "list-other" } }));
          yield* TestHost.settle;

          yield* play.expect(Locator.text("Office Holiday Swap")).toExist();
          yield* play.expect(Locator.testId("pairing-masked-p-b1")).toExist();
          yield* play.expect(Locator.text("Buying for Bob")).toBeAbsent();

          // Navigate back to List A, peek Clara, lock list, then unlock -> Spoiler Shield MUST reset!
          yield* router.push(AppRoute.ListDetail({ params: { id: "list-draw" } }));
          yield* TestHost.settle;
          yield* play.click(HtmlLocator.role("button", { name: "Reveal assignment for Clara" }));
          yield* play.expect(Locator.text("Buying for Mateus")).toExist();

          yield* play.click(HtmlLocator.role("button", { name: "Lock List" }));
          yield* TestHost.settle;
          yield* play.type(HtmlLocator.label("List Passphrase"), "holly-jolly");
          yield* play.click(HtmlLocator.role("button", { name: "Unlock List" }));
          yield* TestHost.settle;

          yield* play.expect(Locator.testId("pairing-masked-p-clara")).toExist();
          yield* play.expect(Locator.text("Buying for Mateus")).toBeAbsent();
        }).pipe(
          Effect.scoped,
          Effect.provide(makeAppTestLayer({ url: "/lists/list-draw", httpClient: fakeHttp })),
        );
      }),
  );

  it.effect(
    "Story: guards DrawnAssignmentsSection async lanes against stale seq/listId completions",
    () =>
      Effect.gen(function* () {
        const story = yield* Story.make(DrawnAssignmentsSectionNoDeps, {
          listId: "list-draw",
          participants: DRAWN_PARTICIPANTS,
        });

        // Start copy link + bulk resend + row resend in parallel
        story
          .send(
            DrawnAssignmentsMessage.ClickedCopyRevealLink({
              participantId: "p-clara",
              participantName: "Clara",
            }),
          )
          .keepPending(CopyParticipantRevealLinkCommand)
          .send(
            DrawnAssignmentsMessage.ClickedResendParticipant({
              participantId: "p-sofia",
              participantName: "Sofia",
            }),
          )
          .keepPending(ResendParticipantEmailCommand)
          .send(DrawnAssignmentsMessage.ClickedBulkResend({ scope: "all" }))
          .keepPending(BulkResendEmailsCommand);

        // Stale completions with outdated seq or mismatched listId must be ignored
        story
          .send(
            DrawnAssignmentsMessage.SucceededCopyRevealLink({
              guard: { seq: 1, listId: "list-draw" },
              participantId: "p-clara",
              copied: true,
            }),
          )
          .send(
            DrawnAssignmentsMessage.SucceededBulkResend({
              guard: { seq: 2, listId: "list-other" },
              scope: "all",
              queuedCount: 3,
              skippedCooldownCount: 0,
            }),
          );
        expect(story.model.copyingParticipantId).toBe("p-clara");
        expect(story.model.bulkResendingScope).toBe("all");

        const updatedSofia = DRAWN_SOFIA_PENDING;

        story
          .resolve(
            CopyParticipantRevealLinkCommand,
            DrawnAssignmentsMessage.SucceededCopyRevealLink({
              guard: { seq: 2, listId: "list-draw" },
              participantId: "p-clara",
              copied: true,
            }),
          )
          .resolve(
            ResendParticipantEmailCommand,
            DrawnAssignmentsMessage.SucceededResendParticipant({
              guard: { seq: 2, listId: "list-draw" },
              participant: updatedSofia,
            }),
          )
          .emitted(DrawnAssignmentsEvents.ParticipantUpdated({ participant: updatedSofia }))
          .resolve(
            BulkResendEmailsCommand,
            DrawnAssignmentsMessage.SucceededBulkResend({
              guard: { seq: 2, listId: "list-draw" },
              scope: "all",
              queuedCount: 1,
              skippedCooldownCount: 2,
            }),
          )
          .emitted(DrawnAssignmentsEvents.RefreshRequested());

        expect(story.model.copyingParticipantId).toBeNull();
        expect(story.model.copiedParticipantId).toBe("p-clara");
        expect(story.model.resendingParticipantId).toBeNull();
        expect(story.model.bulkResendingScope).toBeNull();
      }).pipe(Effect.scoped),
  );
});
