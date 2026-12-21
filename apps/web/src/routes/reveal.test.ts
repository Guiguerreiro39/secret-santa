import * as HtmlLocator from "@effect/ui/html/testing/HtmlLocator";
import * as HtmlPlay from "@effect/ui/html/testing/HtmlPlay";
import * as HtmlScene from "@effect/ui/html/testing/HtmlScene";
import * as TestMediaQueries from "@effect/ui/html/testing/TestMediaQueries";
import * as Router from "@effect/ui/Router";
import * as Locator from "@effect/ui/testing/Locator";
import * as Story from "@effect/ui/testing/Story";
import * as TestHost from "@effect/ui/testing/TestHost";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as TestClock from "effect/testing/TestClock";
import { App } from "#app/app";
import { FetchReveal, RevealMessage, RevealRoutePageNoDeps, UnwrapReveal } from "#routes/reveal";
import type { RevealData } from "#shared/api/client";
import { AppRoute } from "#shared/routing/routes";
import { makeAppTestLayer } from "#test/fakes/app-layer";
import { jsonResponse, makeTestHttpClient } from "#test/fakes/http";

const SEALED_REVEAL: RevealData = {
  listName: "Guerreiro Christmas 2026",
  exchangeDate: "2026-12-24",
  budget: "$40",
  description: "Bring cocoa and holiday cheer!",
  giverName: "Clara",
  revealed: false,
  revealedAt: null,
  recipientName: null,
  recipientGiftHint: null,
};

const UNWRAPPED_REVEAL: RevealData = {
  listName: "Guerreiro Christmas 2026",
  exchangeDate: "2026-12-24",
  budget: "$40",
  description: "Bring cocoa and holiday cheer!",
  giverName: "Clara",
  revealed: true,
  revealedAt: "2026-12-21T00:30:00.000Z",
  recipientName: "Mateus",
  recipientGiftHint: "Pour-over coffee beans",
};

const OTHER_SEALED_REVEAL: RevealData = {
  listName: "Office Holiday Swap",
  exchangeDate: null,
  budget: "$25",
  description: null,
  giverName: "Sofia",
  revealed: false,
  revealedAt: null,
  recipientName: null,
  recipientGiftHint: null,
};

describe("RevealRoutePage (/reveal/:token)", () => {
  it.effect(
    "renders standalone layout without organizer chrome, unwraps with 1.8s choreography, and replays animation without re-posting",
    () =>
      Effect.gen(function* () {
        let unwrapCalls = 0;

        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/reveal/tok-clara": () => jsonResponse(SEALED_REVEAL),
          "POST /api/v1/reveal/tok-clara/unwrap": () => {
            unwrapCalls += 1;
            return jsonResponse(UNWRAPPED_REVEAL);
          },
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.Reveal({ params: { token: "tok-clara" } }),
          });
          yield* TestHost.settle;

          // Standalone distraction-free layout: zero organizer navigation or passphrase chrome
          yield* play
            .expect(HtmlLocator.role("navigation", { name: "Primary navigation" }))
            .toBeAbsent();
          yield* play.expect(Locator.text("North Pole Home")).toBeAbsent();
          yield* play.expect(Locator.text("List Passphrase")).toBeAbsent();
          yield* play.expect(HtmlLocator.role("button", { name: "Theme settings" })).toExist();

          // Sealed state: personalized greeting, metadata pills, gift box, and CTA; NO recipient leak
          yield* play
            .expect(HtmlLocator.role("heading", { name: "Merry Christmas, Clara!" }))
            .toExist();
          yield* play.expect(Locator.text("Guerreiro Christmas 2026")).toExist();
          yield* play.expect(Locator.text("Dec 24, 2026")).toExist();
          yield* play.expect(Locator.text("$40")).toExist();
          yield* play.expect(Locator.text("Mateus")).toBeAbsent();
          yield* play.expect(Locator.text("Pour-over coffee beans")).toBeAbsent();
          expect(unwrapCalls).toBe(0);

          yield* play
            .expect(Locator.testId("reveal-gift-box"))
            .toHaveAttribute("data-gift-stage", "sealed");

          // Click "Unwrap Your Secret Santa" -> POST .../unwrap -> plays 1.8s animation
          yield* play.click(HtmlLocator.role("button", { name: "Unwrap Your Secret Santa" }));
          yield* TestHost.settle;

          expect(unwrapCalls).toBe(1);
          yield* play
            .expect(Locator.testId("reveal-gift-box"))
            .toHaveAttribute("data-gift-stage", "unwrapping");
          yield* play
            .expect(Locator.testId("reveal-recipient-card"))
            .toHaveAttribute("class", /\banimate-gift-reveal\b/);
          yield* play.expect(Locator.testId("revealed-recipient-name")).toHaveText("Mateus");
          yield* play.expect(Locator.text("Pour-over coffee beans")).toExist();
          yield* play.expect(Locator.text("Bring cocoa and holiday cheer!")).toExist();

          // Complete 1.8s unwrap animation -> transitions to revealed state with Replay Animation button
          // and drops animation classes without re-triggering fade-in flicker
          yield* TestClock.adjust("1800 millis");
          yield* TestHost.settle;

          yield* play
            .expect(Locator.testId("reveal-gift-box"))
            .toHaveAttribute("data-gift-stage", "revealed");
          yield* play
            .expect(Locator.testId("reveal-recipient-card"))
            .toHaveAttribute("class", /^(?!.*\banimate-gift-reveal(?:-immediate)?\b).*$/);
          const replayBtn = HtmlLocator.role("button", { name: "Replay Animation" });
          yield* play.expect(replayBtn).toExist();

          // Replay Animation restarts choreography client-side without calling POST .../unwrap again
          yield* play.click(replayBtn);
          yield* TestHost.settle;
          expect(unwrapCalls).toBe(1);

          yield* play
            .expect(Locator.testId("reveal-gift-box"))
            .toHaveAttribute("data-gift-stage", "unwrapping");

          yield* TestClock.adjust("1800 millis");
          yield* TestHost.settle;
          yield* play
            .expect(Locator.testId("reveal-gift-box"))
            .toHaveAttribute("data-gift-stage", "revealed");
        }).pipe(
          Effect.scoped,
          Effect.provide(makeAppTestLayer({ url: "/reveal/tok-clara", httpClient: fakeHttp })),
        );
      }),
  );

  it.effect(
    "displays revealed ornament card immediately on revisit without forced delay or POST unwrap",
    () =>
      Effect.gen(function* () {
        let unwrapCalls = 0;

        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/reveal/tok-revisit": () => jsonResponse(UNWRAPPED_REVEAL),
          "POST /api/v1/reveal/tok-revisit/unwrap": () => {
            unwrapCalls += 1;
            return jsonResponse(UNWRAPPED_REVEAL);
          },
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.Reveal({ params: { token: "tok-revisit" } }),
          });
          yield* TestHost.settle;

          expect(unwrapCalls).toBe(0);
          yield* play
            .expect(Locator.testId("reveal-gift-box"))
            .toHaveAttribute("data-gift-stage", "revealed");
          yield* play.expect(Locator.testId("revealed-recipient-name")).toHaveText("Mateus");
          yield* play.expect(Locator.text("Pour-over coffee beans")).toExist();
          yield* play.expect(HtmlLocator.role("button", { name: "Replay Animation" })).toExist();
          yield* play
            .expect(HtmlLocator.role("button", { name: "Unwrap Your Secret Santa" }))
            .toBeAbsent();
        }).pipe(
          Effect.scoped,
          Effect.provide(makeAppTestLayer({ url: "/reveal/tok-revisit", httpClient: fakeHttp })),
        );
      }),
  );

  it.effect(
    "respects prefers-reduced-motion: reduce by revealing immediately without waiting for the 1.8s animation",
    () =>
      Effect.gen(function* () {
        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/reveal/tok-reduced": () => jsonResponse(SEALED_REVEAL),
          "POST /api/v1/reveal/tok-reduced/unwrap": () => jsonResponse(UNWRAPPED_REVEAL),
        });

        yield* Effect.gen(function* () {
          yield* TestMediaQueries.set("(prefers-reduced-motion: reduce)", true);

          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.Reveal({ params: { token: "tok-reduced" } }),
          });
          yield* TestHost.settle;

          yield* play.click(HtmlLocator.role("button", { name: "Unwrap Your Secret Santa" }));
          yield* TestHost.settle;

          // Transitions directly to revealed without requiring TestClock.adjust("1800 millis")
          yield* play
            .expect(Locator.testId("reveal-gift-box"))
            .toHaveAttribute("data-gift-stage", "revealed");
          yield* play.expect(Locator.testId("revealed-recipient-name")).toHaveText("Mateus");
          yield* play.expect(HtmlLocator.role("button", { name: "Replay Animation" })).toExist();
        }).pipe(
          Effect.scoped,
          Effect.provide(makeAppTestLayer({ url: "/reveal/tok-reduced", httpClient: fakeHttp })),
        );
      }),
  );

  it.effect(
    "renders warm festive invalid/revoked state on 404 from GET or mid-session POST unwrap",
    () =>
      Effect.gen(function* () {
        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/reveal/tok-revoked": () =>
            jsonResponse(
              { error: { code: "NOT_FOUND", message: "Reveal link inactive", requestId: "r-404" } },
              { status: 404 },
            ),
          "GET /api/v1/reveal/tok-rotated": () => jsonResponse(SEALED_REVEAL),
          "POST /api/v1/reveal/tok-rotated/unwrap": () =>
            jsonResponse(
              {
                error: { code: "NOT_FOUND", message: "Reveal link rotated", requestId: "r-404-2" },
              },
              { status: 404 },
            ),
          "GET /api/v1/reveal/tok-malformed": () =>
            jsonResponse(
              {
                error: {
                  code: "VALIDATION_ERROR",
                  message: "Invalid reveal token",
                  requestId: "r-422",
                },
              },
              { status: 422 },
            ),
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.Reveal({ params: { token: "tok-revoked" } }),
          });
          yield* TestHost.settle;

          yield* play
            .expect(HtmlLocator.role("heading", { name: "This Reveal Link Is No Longer Active" }))
            .toExist();
          yield* play.expect(Locator.text("Check your inbox")).toExist();
          yield* play.expect(Locator.text("Organizer")).toExist();

          // Malformed token returning 422 also renders inactive link notice rather than network error
          const router = yield* Router.Router;
          yield* router.push(AppRoute.Reveal({ params: { token: "tok-malformed" } }));
          yield* TestHost.settle;
          yield* play
            .expect(HtmlLocator.role("heading", { name: "This Reveal Link Is No Longer Active" }))
            .toExist();

          // Mid-session revocation during POST unwrap transitions cleanly into invalid/revoked state
          yield* router.push(AppRoute.Reveal({ params: { token: "tok-rotated" } }));
          yield* TestHost.settle;

          yield* play.click(HtmlLocator.role("button", { name: "Unwrap Your Secret Santa" }));
          yield* TestHost.settle;

          yield* play
            .expect(HtmlLocator.role("heading", { name: "This Reveal Link Is No Longer Active" }))
            .toExist();
        }).pipe(
          Effect.scoped,
          Effect.provide(makeAppTestLayer({ url: "/reveal/tok-revoked", httpClient: fakeHttp })),
        );
      }),
  );

  it.effect(
    "recovers from transient GET failure via Try Again and preserves sealed state with inline alert on 429 unwrap",
    () =>
      Effect.gen(function* () {
        let getAttempts = 0;

        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/reveal/tok-flaky": () => {
            getAttempts += 1;
            if (getAttempts === 1) {
              return jsonResponse(
                {
                  error: { code: "SERVICE_UNAVAILABLE", message: "Try later", requestId: "r-503" },
                },
                { status: 503 },
              );
            }
            return jsonResponse(SEALED_REVEAL);
          },
          "POST /api/v1/reveal/tok-flaky/unwrap": () =>
            jsonResponse(
              {
                error: {
                  code: "RATE_LIMIT_EXCEEDED",
                  message: "Too many unwrap attempts",
                  requestId: "r-429",
                },
              },
              { status: 429 },
            ),
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.Reveal({ params: { token: "tok-flaky" } }),
          });
          yield* TestHost.settle;

          yield* play.expect(HtmlLocator.role("button", { name: "Try Again" })).toExist();
          yield* play.click(HtmlLocator.role("button", { name: "Try Again" }));
          yield* TestHost.settle;

          yield* play
            .expect(HtmlLocator.role("heading", { name: "Merry Christmas, Clara!" }))
            .toExist();

          yield* play.click(HtmlLocator.role("button", { name: "Unwrap Your Secret Santa" }));
          yield* TestHost.settle;

          // Inline alert shown while remaining on sealed screen so user can retry
          yield* play.expect(HtmlLocator.role("alert")).toExist();
          yield* play
            .expect(HtmlLocator.role("button", { name: "Unwrap Your Secret Santa" }))
            .toExist();
        }).pipe(
          Effect.scoped,
          Effect.provide(makeAppTestLayer({ url: "/reveal/tok-flaky", httpClient: fakeHttp })),
        );
      }),
  );

  it.effect(
    "resets state cleanly when navigating between two reveal tokens mid-animation without leaking prior recipient",
    () =>
      Effect.gen(function* () {
        const fakeHttp = makeTestHttpClient({
          "GET /api/v1/reveal/tok-a": () => jsonResponse(SEALED_REVEAL),
          "POST /api/v1/reveal/tok-a/unwrap": () => jsonResponse(UNWRAPPED_REVEAL),
          "GET /api/v1/reveal/tok-b": () => jsonResponse(OTHER_SEALED_REVEAL),
        });

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {
            route: AppRoute.Reveal({ params: { token: "tok-a" } }),
          });
          yield* TestHost.settle;

          yield* play.click(HtmlLocator.role("button", { name: "Unwrap Your Secret Santa" }));
          yield* TestHost.settle;
          yield* play.expect(Locator.testId("revealed-recipient-name")).toHaveText("Mateus");

          // Navigate to token B mid-animation -> prior timer cancelled and token A's recipient never leaks
          const router = yield* Router.Router;
          yield* router.push(AppRoute.Reveal({ params: { token: "tok-b" } }));
          yield* TestHost.settle;

          yield* TestClock.adjust("2000 millis");
          yield* TestHost.settle;

          yield* play
            .expect(HtmlLocator.role("heading", { name: "Merry Christmas, Sofia!" }))
            .toExist();
          yield* play.expect(Locator.text("Mateus")).toBeAbsent();
          yield* play
            .expect(Locator.testId("reveal-gift-box"))
            .toHaveAttribute("data-gift-stage", "sealed");
        }).pipe(
          Effect.scoped,
          Effect.provide(makeAppTestLayer({ url: "/reveal/tok-a", httpClient: fakeHttp })),
        );
      }),
  );

  it.effect(
    "Story: ignores stale async completions and stale animation timer ticks using { seq, token, runId } guards",
    () =>
      Effect.gen(function* () {
        const story = yield* Story.make(RevealRoutePageNoDeps, { token: "tok-clara" });

        story.keepPending(FetchReveal);

        // Stale load with mismatched token or wrong seq must be ignored
        story
          .send(
            RevealMessage.CompletedLoadReveal({
              guard: { seq: 1, token: "tok-other" },
              data: UNWRAPPED_REVEAL,
            }),
          )
          .send(
            RevealMessage.CompletedLoadReveal({
              guard: { seq: 99, token: "tok-clara" },
              data: UNWRAPPED_REVEAL,
            }),
          );
        expect(story.model.stage).toBe("loading");

        // Resolve valid sealed load
        story.resolve(
          FetchReveal,
          RevealMessage.CompletedLoadReveal({
            guard: { seq: 1, token: "tok-clara" },
            data: SEALED_REVEAL,
          }),
        );
        expect(story.model.stage).toBe("sealed");

        // Trigger unwrap
        story.send(RevealMessage.ClickedUnwrap()).keepPending(UnwrapReveal);
        expect(story.model.stage).toBe("unwrapping_request");

        // Stale unwrap completion with outdated seq is ignored
        story.send(
          RevealMessage.SucceededUnwrapReveal({
            guard: { seq: 1, token: "tok-clara" },
            data: UNWRAPPED_REVEAL,
          }),
        );
        expect(story.model.stage).toBe("unwrapping_request");

        // Valid unwrap completion transitions to unwrapping_animation (runId = 1)
        story.resolve(
          UnwrapReveal,
          RevealMessage.SucceededUnwrapReveal({
            guard: { seq: 2, token: "tok-clara" },
            data: UNWRAPPED_REVEAL,
          }),
        );
        expect(story.model.stage).toBe("unwrapping_animation");
        expect(story.model.animationRunId).toBe(1);

        // Stale timer finish with wrong runId or wrong token is ignored
        story
          .send(
            RevealMessage.FinishedUnwrapAnimation({
              guard: { seq: 2, token: "tok-clara", runId: 99 },
            }),
          )
          .send(
            RevealMessage.FinishedUnwrapAnimation({
              guard: { seq: 2, token: "tok-other", runId: 1 },
            }),
          );
        expect(story.model.stage).toBe("unwrapping_animation");

        // Matching timer finish transitions to revealed
        story.send(
          RevealMessage.FinishedUnwrapAnimation({
            guard: { seq: 2, token: "tok-clara", runId: 1 },
          }),
        );
        expect(story.model.stage).toBe("revealed");
      }).pipe(Effect.scoped),
  );

  it.effect(
    "Scene: keeps gift box sealed while POST .../unwrap is in flight and only animates after response succeeds",
    () =>
      Effect.gen(function* () {
        const scene = yield* HtmlScene.make(RevealRoutePageNoDeps, { token: "tok-clara" });
        scene
          .resolve(
            FetchReveal,
            RevealMessage.CompletedLoadReveal({
              guard: { seq: 1, token: "tok-clara" },
              data: SEALED_REVEAL,
            }),
          )
          .expect(Locator.testId("reveal-gift-box"))
          .toHaveAttribute("data-gift-stage", "sealed")
          .click(HtmlLocator.role("button", { name: "Unwrap Your Secret Santa" }))
          .keepPending(UnwrapReveal)
          .expect(Locator.testId("reveal-gift-box"))
          .toHaveAttribute("data-gift-stage", "sealed")
          .expect(HtmlLocator.role("button", { name: "Unwrapping…" }))
          .toBeDisabled()
          .resolve(
            UnwrapReveal,
            RevealMessage.SucceededUnwrapReveal({
              guard: { seq: 2, token: "tok-clara" },
              data: UNWRAPPED_REVEAL,
            }),
          )
          .expect(Locator.testId("reveal-gift-box"))
          .toHaveAttribute("data-gift-stage", "unwrapping");
      }).pipe(Effect.scoped),
  );
});
