import * as Command from "@effect/ui/Command";
import * as Component from "@effect/ui/Component";
import * as Head from "@effect/ui/Head";
import * as Html from "@effect/ui/html/Html";
import * as HtmlHead from "@effect/ui/html/HtmlHead";
import * as HtmlSubscription from "@effect/ui/html/HtmlSubscription";
import * as Subscription from "@effect/ui/Subscription";
import * as UiSchema from "@effect/ui/UiSchema";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { AlertTriangle, Calendar, Gift, Mail, RefreshCw, RotateCcw, Sparkles, Tag } from "lucide";
import { ApiClient, type RevealData, RevealDataSchema } from "#shared/api/client";
import { AmbientSnowLayer } from "#shared/illustrations/ambient-snow";
import {
  ChristmasGiftBoxIllustration,
  type GiftBoxStage,
} from "#shared/illustrations/christmas-gift-box";
import { FairyLightsGarlandIllustration } from "#shared/illustrations/fairy-lights-garland";
import { SnowmanHelperIllustration } from "#shared/illustrations/snowman-helper";
import { formatUtcDate } from "#shared/lib/date";
import { Alert } from "#shared/ui/alert";
import { Badge } from "#shared/ui/badge";
import { Button } from "#shared/ui/button";
import { Icon } from "#shared/ui/icon";
import { Skeleton } from "#shared/ui/skeleton";
import { Spinner } from "#shared/ui/spinner";
import { ThemeSwitcher } from "#shared/ui/theme-switcher";

const UNWRAP_ANIMATION_DURATION = "1800 millis" as const;
const REDUCED_REPLAY_DURATION = "260 millis" as const;

export const RevealProps = Schema.Struct({
  token: Schema.String,
});
export type RevealProps = typeof RevealProps.Type;

export const RevealRequestGuardSchema = Schema.Struct({
  seq: Schema.Number,
  token: Schema.String,
});
export type RevealRequestGuard = typeof RevealRequestGuardSchema.Type;

export const RevealAnimationGuardSchema = Schema.Struct({
  seq: Schema.Number,
  token: Schema.String,
  runId: Schema.Number,
});
export type RevealAnimationGuard = typeof RevealAnimationGuardSchema.Type;

const RevealStageSchema = Schema.Literals([
  "loading",
  "sealed",
  "unwrapping_request",
  "unwrapping_animation",
  "revealed",
  "not_found",
  "error",
]);

export const RevealMessage = UiSchema.TaggedEnum({
  CompletedLoadReveal: { guard: RevealRequestGuardSchema, data: RevealDataSchema },
  ReportedNotFound: { guard: RevealRequestGuardSchema },
  FailedLoadReveal: { guard: RevealRequestGuardSchema, message: Schema.String },
  ClickedRetryLoad: {},
  ClickedUnwrap: {},
  SucceededUnwrapReveal: { guard: RevealRequestGuardSchema, data: RevealDataSchema },
  FailedUnwrapReveal: { guard: RevealRequestGuardSchema, message: Schema.String },
  FinishedUnwrapAnimation: { guard: RevealAnimationGuardSchema },
  ClickedReplayAnimation: {},
  ChangedReducedMotion: { reducedMotion: Schema.Boolean },
});
export type RevealMessage = typeof RevealMessage.Type;

function isCurrentGuard(
  model: { readonly requestSeq: number; readonly token: string },
  guard: RevealRequestGuard,
): boolean {
  return model.requestSeq === guard.seq && model.token === guard.token;
}

function isCurrentAnimationGuard(
  model: { readonly requestSeq: number; readonly token: string; readonly animationRunId: number },
  guard: RevealAnimationGuard,
): boolean {
  return (
    model.requestSeq === guard.seq &&
    model.token === guard.token &&
    model.animationRunId === guard.runId
  );
}

function friendlyRevealErrorMessage(err: { readonly _tag: string; readonly message?: string }) {
  if (err._tag === "RateLimitedError") {
    return "Too many unwrap attempts right now. Please wait a moment and try again.";
  }
  if (err._tag === "ServiceUnavailableError") {
    return "The North Pole workshop is briefly busy. Please try again in a moment.";
  }
  return "We couldn't reach your Secret Santa gift right now. Please check your connection and try again.";
}

export class FetchReveal extends Command.Service<FetchReveal>()("routes/reveal/FetchReveal", {
  args: { guard: RevealRequestGuardSchema },
  success: RevealMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;

      return ({ guard }) =>
        api.getReveal(guard.token).pipe(
          Effect.map((data) => RevealMessage.CompletedLoadReveal({ guard, data })),
          Effect.catch((err): Effect.Effect<RevealMessage> => {
            if (err._tag === "NotFoundError") {
              return Effect.succeed(RevealMessage.ReportedNotFound({ guard }));
            }
            return Effect.succeed(
              RevealMessage.FailedLoadReveal({
                guard,
                message: friendlyRevealErrorMessage(err),
              }),
            );
          }),
        );
    }),
  );
}

export class UnwrapReveal extends Command.Service<UnwrapReveal>()("routes/reveal/UnwrapReveal", {
  args: { guard: RevealRequestGuardSchema },
  success: RevealMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;

      return ({ guard }) =>
        api.unwrapReveal(guard.token).pipe(
          Effect.map((data) => RevealMessage.SucceededUnwrapReveal({ guard, data })),
          Effect.catch((err): Effect.Effect<RevealMessage> => {
            if (err._tag === "NotFoundError") {
              return Effect.succeed(RevealMessage.ReportedNotFound({ guard }));
            }
            return Effect.succeed(
              RevealMessage.FailedUnwrapReveal({
                guard,
                message: friendlyRevealErrorMessage(err),
              }),
            );
          }),
        );
    }),
  );
}

const RevealCommandsLayer = Layer.mergeAll(FetchReveal.layer, UnwrapReveal.layer);

function unwrapTimerSubscription(
  guard: RevealAnimationGuard,
  reducedMotion: boolean,
): Subscription.Subscription<RevealMessage> {
  const duration = reducedMotion ? REDUCED_REPLAY_DURATION : UNWRAP_ANIMATION_DURATION;
  return Subscription.make(
    `routes/reveal/unwrap-timer:${guard.token}:${guard.seq}:${guard.runId}`,
    Stream.fromEffect(
      Effect.sleep(duration).pipe(Effect.as(RevealMessage.FinishedUnwrapAnimation({ guard }))),
    ),
  );
}

function renderMetadataPills<Msg>(h: Html.H<Msg>, data: RevealData) {
  const exchangeDate =
    data.exchangeDate !== null && data.exchangeDate.trim().length > 0 ? data.exchangeDate : null;
  const budget = data.budget !== null && data.budget.trim().length > 0 ? data.budget : null;

  if (exchangeDate === null && budget === null) {
    return null;
  }

  return h.div.class("flex flex-wrap items-center justify-center gap-2 pt-1").children(
    exchangeDate !== null &&
      Badge(h, {
        variant: "secondary",
        className: "normal-case tracking-normal px-3 py-1 text-xs",
      }).children(Icon(h, Calendar, { className: "size-3.5" }), formatUtcDate(exchangeDate)),
    budget !== null &&
      Badge(h, {
        variant: "tertiary",
        className: "normal-case tracking-normal px-3 py-1 text-xs",
      }).children(Icon(h, Tag, { className: "size-3.5" }), budget),
  );
}

function renderLoadingCard<Msg>(h: Html.H<Msg>) {
  return h.section
    .attr("aria-busy", "true")
    .attr("data-testid", "reveal-loading")
    .class(
      "rounded-2xl border border-outline-variant/50 bg-card p-6 sm:p-8 text-card-foreground shadow-tactile text-center space-y-6",
    )
    .children(
      h.div
        .class("inline-flex items-center justify-center gap-2 text-body-sm text-on-surface-variant")
        .children(
          Spinner(h, { className: "size-4 text-primary" }),
          h.span.children("Preparing your Secret Santa gift…"),
        ),
      h.div
        .class("mx-auto flex flex-col items-center gap-3")
        .children(
          Skeleton(h, "h-9 w-3/4 max-w-xs rounded-xl"),
          Skeleton(h, "h-5 w-1/2 max-w-52 rounded-lg"),
        ),
      h.div.class("mx-auto flex justify-center py-4").children(Skeleton(h, "size-44 rounded-2xl")),
      h.div.class("flex justify-center").children(Skeleton(h, "h-11 w-60 rounded-xl")),
    );
}

function renderNotFoundCard<Msg>(h: Html.H<Msg>) {
  return h.section
    .attr("data-testid", "reveal-not-found")
    .class(
      "rounded-2xl border border-outline-variant/50 bg-card p-6 sm:p-8 text-card-foreground shadow-tactile text-center space-y-6",
    )
    .children(
      h.div.class("mx-auto flex justify-center").children(
        SnowmanHelperIllustration(h, {
          className: "w-36",
          label: "Friendly snowman holding a glowing lantern",
        }),
      ),
      h.div
        .class("space-y-2.5")
        .children(
          h.h1
            .class("font-display text-headline-lg text-foreground text-balance")
            .children("This Reveal Link Is No Longer Active"),
          h.p
            .class("mx-auto max-w-prose text-body-md text-on-surface-variant text-pretty")
            .children(
              "Your Secret Santa Organizer may have updated the roster, rotated assignments, or reset the draw.",
            ),
        ),
      h.div
        .class(
          "rounded-xl border border-outline-variant/50 bg-surface-container-low p-4 text-left space-y-2",
        )
        .children(
          h.div
            .class("flex items-center gap-2 text-label-lg text-foreground")
            .children(
              Icon(h, Mail, { className: "size-4 text-primary" }),
              h.span.children("What to do next"),
            ),
          h.p
            .class("text-body-sm text-on-surface-variant text-pretty")
            .children(
              "Check your inbox (and spam folder) for a newer Secret Santa email, or reach out to your Organizer to ask for your fresh Reveal Link.",
            ),
        ),
    );
}

function renderErrorCard<Msg>(h: Html.H<Msg>, message: string, onRetry: Msg) {
  return h.section
    .attr("role", "alert")
    .attr("data-testid", "reveal-error")
    .class(
      "rounded-2xl border border-destructive/30 bg-card p-6 sm:p-8 text-card-foreground shadow-tactile text-center space-y-5",
    )
    .children(
      h.div
        .class(
          "mx-auto flex size-14 items-center justify-center rounded-2xl bg-destructive-container text-on-destructive-container",
        )
        .children(Icon(h, AlertTriangle, { className: "size-7" })),
      h.div
        .class("space-y-2")
        .children(
          h.h1
            .class("font-display text-headline-md text-foreground text-balance")
            .children("Sleigh Hit a Snowbank"),
          h.p
            .class("mx-auto max-w-prose text-body-md text-on-surface-variant text-pretty")
            .children(message),
        ),
      h.div.class("pt-1").children(
        Button(h, {
          variant: "default",
          size: "lg",
          onPress: onRetry,
        }).children(Icon(h, RefreshCw, { className: "size-4" }), "Try Again"),
      ),
    );
}

function renderRecipientKeepsakeCard<Msg>(
  h: Html.H<Msg>,
  data: RevealData,
  isAnimating: boolean,
  reducedMotion: boolean,
) {
  const recipientName = data.recipientName ?? "";
  const animationClass = isAnimating
    ? reducedMotion
      ? "animate-gift-reveal-immediate"
      : "animate-gift-reveal"
    : "animate-gift-reveal-immediate";

  return h.div
    .attr("data-testid", "reveal-recipient-card")
    .class(
      `rounded-2xl border-2 border-tertiary/55 bg-surface-container-low p-5 sm:p-6 text-center space-y-4 ${animationClass}`,
    )
    .children(
      h.div.class("flex flex-col items-center gap-2").children(
        h.span
          .attr("aria-hidden", "true")
          .class(
            "inline-flex size-10 items-center justify-center rounded-full bg-tertiary-container text-on-tertiary-container",
          )
          .children(Icon(h, Sparkles, { className: "size-5" })),
        h.p
          .class("text-body-sm font-semibold text-on-surface-variant")
          .children("You are Secret Santa for"),
        h.h2
          .attr("data-testid", "revealed-recipient-name")
          .class("font-display text-display-lg text-foreground text-balance break-words")
          .children(recipientName),
      ),
      data.recipientGiftHint !== null &&
        data.recipientGiftHint.trim().length > 0 &&
        h.div
          .attr("data-testid", "revealed-gift-hint")
          .class("rounded-xl bg-tertiary-container/85 px-4 py-3.5 text-left space-y-1.5")
          .children(
            h.div
              .class(
                "flex items-center gap-2 text-label-md uppercase tracking-wider text-on-tertiary-container",
              )
              .children(Icon(h, Gift, { className: "size-3.5" }), h.span.children("Gift Hint")),
            h.p
              .class("text-body-md text-on-tertiary-container text-pretty whitespace-pre-wrap")
              .children(data.recipientGiftHint),
          ),
      data.description !== null &&
        data.description.trim().length > 0 &&
        h.div
          .attr("data-testid", "revealed-organizer-note")
          .class("rounded-xl bg-surface-container px-4 py-3.5 text-left space-y-1.5")
          .children(
            h.div
              .class(
                "flex items-center gap-2 text-label-md uppercase tracking-wider text-on-surface-variant",
              )
              .children(
                Icon(h, Sparkles, { className: "size-3.5 text-secondary" }),
                h.span.children("Note from the Organizer"),
              ),
            h.p
              .class("text-body-sm text-on-surface text-pretty whitespace-pre-wrap")
              .children(data.description),
          ),
    );
}

export const RevealRoutePageNoDeps = Html.component({
  name: "RevealRoutePage",
  props: RevealProps,
  model: Schema.Struct({
    token: Schema.String,
    requestSeq: Schema.Number,
    stage: RevealStageSchema,
    reveal: Schema.NullOr(RevealDataSchema),
    errorMessage: Schema.Option(Schema.String),
    unwrapError: Schema.Option(Schema.String),
    animationRunId: Schema.Number,
    reducedMotion: Schema.Boolean,
  }),
  message: RevealMessage,
}).make({
  init: ($) =>
    $.set({
      token: $.props.token,
      requestSeq: 1,
      stage: "loading",
      reveal: null,
      errorMessage: Option.none(),
      unwrapError: Option.none(),
      animationRunId: 0,
      reducedMotion: false,
    }).run(FetchReveal.make({ guard: { seq: 1, token: $.props.token } })),

  update: {
    ChangedReducedMotion: ($, { reducedMotion }) => $.evolve({ reducedMotion }),

    CompletedLoadReveal: ($, { guard, data }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      return $.evolve({
        reveal: data,
        stage: data.revealed ? "revealed" : "sealed",
        errorMessage: Option.none(),
        unwrapError: Option.none(),
      });
    },

    ReportedNotFound: ($, { guard }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      return $.evolve({
        stage: "not_found",
        reveal: null,
        errorMessage: Option.none(),
        unwrapError: Option.none(),
      });
    },

    FailedLoadReveal: ($, { guard, message }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      return $.evolve({
        stage: "error",
        errorMessage: Option.some(message),
      });
    },

    ClickedRetryLoad: ($) => {
      const nextSeq = $.model.requestSeq + 1;
      return $.evolve({
        requestSeq: nextSeq,
        stage: "loading",
        errorMessage: Option.none(),
        unwrapError: Option.none(),
      }).run(FetchReveal.make({ guard: { seq: nextSeq, token: $.model.token } }));
    },

    ClickedUnwrap: ($) => {
      if ($.model.stage !== "sealed") {
        return $.model;
      }
      const nextSeq = $.model.requestSeq + 1;
      return $.evolve({
        requestSeq: nextSeq,
        stage: "unwrapping_request",
        unwrapError: Option.none(),
      }).run(UnwrapReveal.make({ guard: { seq: nextSeq, token: $.model.token } }));
    },

    SucceededUnwrapReveal: ($, { guard, data }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      if ($.model.reducedMotion) {
        return $.evolve({
          reveal: data,
          stage: "revealed",
          unwrapError: Option.none(),
        });
      }
      return $.evolve({
        reveal: data,
        stage: "unwrapping_animation",
        animationRunId: $.model.animationRunId + 1,
        unwrapError: Option.none(),
      });
    },

    FailedUnwrapReveal: ($, { guard, message }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      return $.evolve({
        stage: "sealed",
        unwrapError: Option.some(message),
      });
    },

    FinishedUnwrapAnimation: ($, { guard }) => {
      if ($.model.stage !== "unwrapping_animation" || !isCurrentAnimationGuard($.model, guard)) {
        return $.model;
      }
      return $.evolve({
        stage: "revealed",
      });
    },

    ClickedReplayAnimation: ($) => {
      if ($.model.stage !== "revealed" || $.model.reveal === null) {
        return $.model;
      }
      return $.evolve({
        stage: "unwrapping_animation",
        animationRunId: $.model.animationRunId + 1,
      });
    },
  },

  subscriptions: ({ model }) => {
    const subs: Array<Subscription.Subscription<RevealMessage>> = [
      HtmlSubscription.onMediaQuery("(prefers-reduced-motion: reduce)", (reducedMotion) =>
        RevealMessage.ChangedReducedMotion({ reducedMotion }),
      ),
    ];

    if (model.stage === "unwrapping_animation") {
      subs.push(
        unwrapTimerSubscription(
          {
            seq: model.requestSeq,
            token: model.token,
            runId: model.animationRunId,
          },
          model.reducedMotion,
        ),
      );
    }

    return subs;
  },

  head: ({ model }) => {
    const title =
      model.stage === "not_found"
        ? "Reveal Link Inactive"
        : model.stage === "error"
          ? "Could Not Open Reveal Link"
          : model.reveal !== null
            ? `${model.reveal.listName} — Gift Reveal`
            : "Your Secret Santa Gift";

    return [Head.title(title), HtmlHead.meta({ name: "robots", content: "noindex, nofollow" })];
  },

  view: (h, model) => {
    const data = model.reveal;
    const isUnwrappingRequest = model.stage === "unwrapping_request";
    const isUnwrappingAnimation = model.stage === "unwrapping_animation";
    const isRevealed = model.stage === "revealed";
    const showRecipientCard = (isUnwrappingAnimation || isRevealed) && data !== null;

    const giftBoxStage: GiftBoxStage =
      isUnwrappingRequest || isUnwrappingAnimation
        ? "unwrapping"
        : isRevealed
          ? "revealed"
          : "sealed";

    const liveAnnouncement =
      showRecipientCard && data.recipientName !== null
        ? data.recipientGiftHint !== null && data.recipientGiftHint.trim().length > 0
          ? `You are Secret Santa for ${data.recipientName}. Gift hint: ${data.recipientGiftHint}`
          : `You are Secret Santa for ${data.recipientName}.`
        : "";

    return h.div
      .class("relative min-h-screen flex flex-col bg-background text-foreground overflow-x-clip")
      .children(
        AmbientSnowLayer(h),
        h.a
          .attr("href", "#main-content")
          .class(
            "sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-primary-foreground focus:shadow-tactile",
          )
          .children("Skip to main content"),

        // Minimal quiet header — zero organizer navigation or passphrase chrome
        h.header
          .class(
            "relative z-20 mx-auto flex w-full max-w-xl items-center justify-between px-4 pt-5 pb-2 sm:px-6",
          )
          .children(
            h.div
              .class(
                "inline-flex items-center gap-2.5 text-foreground font-display text-base font-bold tracking-tight select-none",
              )
              .children(
                h.span
                  .class(
                    "inline-flex size-8 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs",
                  )
                  .children(Icon(h, Gift, { className: "size-4" })),
                h.span.attr("translate", "no").children("Secret Santa"),
              ),
            ThemeSwitcher(h, {}),
          ),

        // Centered single-column holiday reveal stage
        h.main
          .attr("id", "main-content")
          .class(
            "relative z-20 mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-6 sm:px-6 sm:py-10",
          )
          .children(
            h.div.class("w-full space-y-0").children(
              FairyLightsGarlandIllustration(h, { className: "mx-auto max-w-md -mb-2" }),

              model.stage === "loading" && renderLoadingCard(h),

              model.stage === "not_found" && renderNotFoundCard(h),

              model.stage === "error" &&
                renderErrorCard(
                  h,
                  Option.getOrElse(
                    model.errorMessage,
                    () => "We couldn't reach your Secret Santa gift right now.",
                  ),
                  RevealMessage.ClickedRetryLoad(),
                ),

              data !== null &&
                (model.stage === "sealed" ||
                  isUnwrappingRequest ||
                  isUnwrappingAnimation ||
                  isRevealed) &&
                h.section
                  .attr("data-testid", "reveal-stage-card")
                  .class(
                    "rounded-2xl border border-outline-variant/50 bg-card p-6 sm:p-8 text-card-foreground shadow-tactile text-center space-y-6",
                  )
                  .children(
                    // Greeting & event context
                    h.div
                      .class("space-y-2")
                      .children(
                        h.h1
                          .class("font-display text-headline-lg text-foreground text-balance")
                          .children(`Merry Christmas, ${data.giverName}!`),
                        h.p
                          .class("text-body-lg text-on-surface-variant font-medium text-pretty")
                          .children(data.listName),
                        renderMetadataPills(h, data),
                      ),

                    // Interactive layered SVG Gift Box + choreographed keepsake card
                    h.div
                      .key(`reveal-choreography-${model.token}-${model.animationRunId}`)
                      .class("space-y-5")
                      .children(
                        h.div.class("mx-auto flex justify-center pt-2").children(
                          ChristmasGiftBoxIllustration(h, {
                            stage: giftBoxStage,
                            testId: "reveal-gift-box",
                            className: showRecipientCard ? "w-44 sm:w-48" : "w-52 sm:w-56",
                            label:
                              giftBoxStage === "sealed"
                                ? "Wrapped Christmas gift box waiting to be unwrapped"
                                : giftBoxStage === "unwrapping"
                                  ? "Christmas gift box unwrapping with sparkling stars"
                                  : "Unwrapped Christmas gift box",
                          }),
                        ),

                        showRecipientCard &&
                          renderRecipientKeepsakeCard(
                            h,
                            data,
                            isUnwrappingAnimation,
                            model.reducedMotion,
                          ),
                      ),

                    // Inline alert if POST .../unwrap fails transiently
                    Option.isSome(model.unwrapError) &&
                      Alert(h, {
                        variant: "destructive",
                        title: "Couldn't unwrap just yet",
                        className: "text-left",
                        children: model.unwrapError.value,
                      }),

                    // Sealed CTA
                    (model.stage === "sealed" || isUnwrappingRequest) &&
                      h.div.class("space-y-3 pt-1").children(
                        Button(h, {
                          variant: "default",
                          size: "lg",
                          className: "w-full sm:w-auto sm:min-w-64",
                          props: { disabled: isUnwrappingRequest },
                          onPress: RevealMessage.ClickedUnwrap(),
                        }).children(
                          isUnwrappingRequest
                            ? Spinner(h, { className: "size-4" })
                            : Icon(h, Sparkles, { className: "size-4" }),
                          isUnwrappingRequest ? "Unwrapping…" : "Unwrap Your Secret Santa",
                        ),
                        h.p
                          .class("text-body-sm text-on-surface-variant")
                          .children("Tap when you're ready to see who you're buying for."),
                      ),

                    // Revealed / Revisit actions
                    isRevealed &&
                      h.div.class("space-y-3 pt-1").children(
                        Button(h, {
                          variant: "outline",
                          size: "default",
                          onPress: RevealMessage.ClickedReplayAnimation(),
                        }).children(
                          Icon(h, RotateCcw, { className: "size-4" }),
                          "Replay Animation",
                        ),
                        h.p
                          .class("text-body-sm text-on-surface-variant")
                          .children(
                            "Keep your email handy — you can revisit this Reveal Link anytime.",
                          ),
                      ),

                    // Accessible polite live announcement when recipient is revealed
                    h.div
                      .attr("aria-live", "polite")
                      .attr("aria-atomic", "true")
                      .class("sr-only")
                      .children(liveAnnouncement),
                  ),
            ),
          ),
      );
  },
});

export const RevealRoutePage = Component.provide(RevealRoutePageNoDeps, RevealCommandsLayer);
