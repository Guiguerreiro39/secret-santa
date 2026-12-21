import * as Command from "@effect/ui/Command";
import * as Component from "@effect/ui/Component";
import * as Html from "@effect/ui/html/Html";
import * as Renderer from "@effect/ui/Renderer";
import * as UiSchema from "@effect/ui/UiSchema";
import { Toaster } from "@effect/ui-kit/Toaster";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import {
  AlertCircle,
  Check,
  CircleCheck,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Gift,
  Lock,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide";
import {
  extractApiFormFailure,
  isMatchingListGuard,
  ListRequestGuardSchema,
} from "#features/lists/model/list-form";
import { getParticipantInitials } from "#features/lists/model/participant-form";
import {
  ApiClient,
  type AssignmentEmailStatus,
  type Participant,
  ParticipantSchema,
  ResendScopeSchema,
} from "#shared/api/client";
import { ClipboardService } from "#shared/lib/clipboard";
import { cn } from "#shared/lib/cn";
import { Badge } from "#shared/ui/badge";
import { Button } from "#shared/ui/button";
import {
  cardClass,
  cardContentClass,
  cardDescriptionClass,
  cardHeaderClass,
  cardTitleClass,
} from "#shared/ui/card";
import { FormErrorBanner } from "#shared/ui/form";
import { Icon } from "#shared/ui/icon";
import { Separator } from "#shared/ui/separator";
import { Spinner } from "#shared/ui/spinner";
import { Switch, switchRootClass, switchThumbClass } from "#shared/ui/switch";

const DrawnHeadingRef = Html.ref("DrawnAssignmentsHeading", "h2");

export const FocusDrawnHeading = Command.make(
  "DrawnAssignments.focusHeading",
  { args: { ref: Renderer.Ref } },
  ({ ref }) =>
    Renderer.Refs.use((refs) => refs.lookup(ref)).pipe(
      Effect.tap((found) =>
        Effect.sync(() => {
          if (
            Option.isSome(found) &&
            typeof found.value === "object" &&
            found.value !== null &&
            "focus" in found.value &&
            typeof (found.value as { focus?: unknown }).focus === "function"
          ) {
            (found.value as { focus: () => void }).focus();
          }
        }),
      ),
      Effect.as(Component.noop),
    ),
);

export const DrawnAssignmentsProps = Schema.Struct({
  listId: Schema.String,
  participants: Schema.Array(ParticipantSchema),
  focusHeadingOnMount: Schema.optional(Schema.Boolean),
});
export type DrawnAssignmentsProps = typeof DrawnAssignmentsProps.Type;

export const DrawnAssignmentsEvents = UiSchema.TaggedEnum({
  ParticipantUpdated: { participant: ParticipantSchema },
  RefreshRequested: {},
  ListLocked: {},
  ListMissing: {},
});
export type DrawnAssignmentsEvent = typeof DrawnAssignmentsEvents.Type;

const ActionLaneSchema = Schema.Literals(["bulkResend", "rowResend", "copyLink"]);
type ActionLane = typeof ActionLaneSchema.Type;

export const DrawnAssignmentsMessage = UiSchema.TaggedEnum({
  ToggledRevealAll: { checked: Schema.Boolean },
  ToggledRowPairing: { participantId: Schema.String },
  ClickedCopyRevealLink: { participantId: Schema.String, participantName: Schema.String },
  SucceededCopyRevealLink: {
    guard: ListRequestGuardSchema,
    participantId: Schema.String,
    copied: Schema.Boolean,
  },
  FailedCopyRevealLink: {
    guard: ListRequestGuardSchema,
    participantId: Schema.String,
    message: Schema.String,
  },
  ClickedResendParticipant: { participantId: Schema.String, participantName: Schema.String },
  SucceededResendParticipant: {
    guard: ListRequestGuardSchema,
    participant: ParticipantSchema,
  },
  FailedResendParticipant: {
    guard: ListRequestGuardSchema,
    participantId: Schema.String,
    message: Schema.String,
  },
  ClickedBulkResend: { scope: ResendScopeSchema },
  SucceededBulkResend: {
    guard: ListRequestGuardSchema,
    scope: ResendScopeSchema,
    queuedCount: Schema.Number,
    skippedCooldownCount: Schema.Number,
  },
  FailedBulkResend: {
    guard: ListRequestGuardSchema,
    message: Schema.String,
  },
  ReportedLocked: { lane: ActionLaneSchema, guard: ListRequestGuardSchema },
  ReportedMissing: { lane: ActionLaneSchema, guard: ListRequestGuardSchema },
});
type DrawnAssignmentsMessage = typeof DrawnAssignmentsMessage.Type;

function seqForLane(
  model: {
    readonly bulkResendSeq: number;
    readonly rowResendSeq: number;
    readonly copyLinkSeq: number;
  },
  lane: ActionLane,
): number {
  switch (lane) {
    case "bulkResend":
      return model.bulkResendSeq;
    case "rowResend":
      return model.rowResendSeq;
    case "copyLink":
      return model.copyLinkSeq;
  }
}

function extractRetryAfterSeconds(details: unknown): number | null {
  if (typeof details === "object" && details !== null && "retryAfterSeconds" in details) {
    const raw = (details as { retryAfterSeconds?: unknown }).retryAfterSeconds;
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
      return Math.ceil(raw);
    }
  }
  return null;
}

export class CopyParticipantRevealLinkCommand extends Command.Service<CopyParticipantRevealLinkCommand>()(
  "features/lists/CopyParticipantRevealLinkCommand",
  {
    args: {
      guard: ListRequestGuardSchema,
      participantId: Schema.String,
      participantName: Schema.String,
    },
    success: DrawnAssignmentsMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const clipboard = yield* ClipboardService;
      const toaster = yield* Toaster;

      return ({ guard, participantId, participantName }) =>
        api.getParticipantRevealLink(guard.listId, participantId).pipe(
          Effect.flatMap(({ revealUrl }) =>
            clipboard.writeText(revealUrl).pipe(
              Effect.tap((copied) =>
                toaster.add({
                  id: `reveal-link-copied-${participantId}`,
                  title: copied
                    ? `Reveal Link copied for ${participantName}`
                    : "Could not copy Reveal Link",
                  description: copied
                    ? "Send it privately to them—it opens their personal gift unwrap screen."
                    : "Your browser blocked clipboard access. Try again or resend their email.",
                  type: copied ? "success" : "warning",
                }),
              ),
              Effect.map((copied) =>
                DrawnAssignmentsMessage.SucceededCopyRevealLink({
                  guard,
                  participantId,
                  copied,
                }),
              ),
            ),
          ),
          Effect.catch((err): Effect.Effect<DrawnAssignmentsMessage> => {
            if (err._tag === "UnauthorizedError") {
              return Effect.succeed(
                DrawnAssignmentsMessage.ReportedLocked({ lane: "copyLink", guard }),
              );
            }
            if (err._tag === "NotFoundError") {
              const notFoundMsg =
                "This Participant could not be found. Refresh the list and try again.";
              return toaster
                .add({
                  id: `reveal-link-missing-${participantId}`,
                  title: "Participant not found",
                  description: notFoundMsg,
                  type: "warning",
                })
                .pipe(
                  Effect.as(
                    DrawnAssignmentsMessage.FailedCopyRevealLink({
                      guard,
                      participantId,
                      message: notFoundMsg,
                    }),
                  ),
                );
            }
            const failure = extractApiFormFailure(err, {
              fallbackMessage: "Could not fetch this Participant’s Reveal Link. Try again.",
              rateLimitMessage: "Too many requests right now. Wait a moment and try again.",
            });
            return toaster
              .add({
                id: `reveal-link-failed-${participantId}`,
                title: "Could not copy Reveal Link",
                description: failure.message,
                type: "error",
              })
              .pipe(
                Effect.as(
                  DrawnAssignmentsMessage.FailedCopyRevealLink({
                    guard,
                    participantId,
                    message: failure.message,
                  }),
                ),
              );
          }),
        );
    }),
  );
}

export class ResendParticipantEmailCommand extends Command.Service<ResendParticipantEmailCommand>()(
  "features/lists/ResendParticipantEmailCommand",
  {
    args: {
      guard: ListRequestGuardSchema,
      participantId: Schema.String,
      participantName: Schema.String,
    },
    success: DrawnAssignmentsMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const toaster = yield* Toaster;

      return ({ guard, participantId, participantName }) =>
        api.resendParticipantEmail(guard.listId, participantId).pipe(
          Effect.tap(() =>
            toaster.add({
              id: `resend-participant-${participantId}`,
              title: `Invite queued for ${participantName}`,
              description: "Their existing Reveal Link email is on its way again.",
              type: "success",
            }),
          ),
          Effect.map((participant) =>
            DrawnAssignmentsMessage.SucceededResendParticipant({ guard, participant }),
          ),
          Effect.catch((err): Effect.Effect<DrawnAssignmentsMessage> => {
            if (err._tag === "UnauthorizedError") {
              return Effect.succeed(
                DrawnAssignmentsMessage.ReportedLocked({ lane: "rowResend", guard }),
              );
            }
            if (err._tag === "NotFoundError") {
              const notFoundMsg =
                "This Participant could not be found. Refresh the list and try again.";
              return toaster
                .add({
                  id: `resend-missing-${participantId}`,
                  title: "Participant not found",
                  description: notFoundMsg,
                  type: "warning",
                })
                .pipe(
                  Effect.as(
                    DrawnAssignmentsMessage.FailedResendParticipant({
                      guard,
                      participantId,
                      message: notFoundMsg,
                    }),
                  ),
                );
            }
            if (err._tag === "RateLimitedError") {
              const retryAfter = extractRetryAfterSeconds(err.details);
              const cooldownMessage =
                retryAfter !== null
                  ? `Already emailed recently. Wait ${retryAfter}s before resending to ${participantName}.`
                  : err.message ||
                    "Already emailed recently. Wait 30 seconds before resending again.";
              return toaster
                .add({
                  id: `resend-cooldown-${participantId}`,
                  title: "Resend cooldown active",
                  description: cooldownMessage,
                  type: "warning",
                })
                .pipe(
                  Effect.as(
                    DrawnAssignmentsMessage.FailedResendParticipant({
                      guard,
                      participantId,
                      message: cooldownMessage,
                    }),
                  ),
                );
            }
            const failure = extractApiFormFailure(err, {
              fallbackMessage: `Could not resend email to ${participantName}. Try again.`,
            });
            return toaster
              .add({
                id: `resend-error-${participantId}`,
                title: "Could not resend email",
                description: failure.message,
                type: "error",
              })
              .pipe(
                Effect.as(
                  DrawnAssignmentsMessage.FailedResendParticipant({
                    guard,
                    participantId,
                    message: failure.message,
                  }),
                ),
              );
          }),
        );
    }),
  );
}

export class BulkResendEmailsCommand extends Command.Service<BulkResendEmailsCommand>()(
  "features/lists/BulkResendEmailsCommand",
  {
    args: {
      guard: ListRequestGuardSchema,
      scope: ResendScopeSchema,
    },
    success: DrawnAssignmentsMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const toaster = yield* Toaster;

      return ({ guard, scope }) =>
        api.resendListEmails(guard.listId, { payload: { scope } }).pipe(
          Effect.tap(({ queuedCount, skippedCooldownCount }) => {
            const title =
              queuedCount > 0
                ? `Queued ${queuedCount} invite ${queuedCount === 1 ? "email" : "emails"}`
                : "No emails queued right now";
            const description =
              skippedCooldownCount > 0
                ? `${skippedCooldownCount} recently emailed ${skippedCooldownCount === 1 ? "Participant was" : "Participants were"} skipped due to the 30-second cooldown.`
                : queuedCount > 0
                  ? scope === "unopened"
                    ? "Resending Reveal Links to Participants who haven’t unwrapped yet."
                    : "Resending Reveal Links to everyone on the list."
                  : "Every Participant on this Secret Santa List has already revealed their Assignment.";

            return toaster.add({
              id: `bulk-resend-${scope}-${guard.listId}`,
              title,
              description,
              type: queuedCount > 0 ? "success" : "info",
            });
          }),
          Effect.map(({ queuedCount, skippedCooldownCount }) =>
            DrawnAssignmentsMessage.SucceededBulkResend({
              guard,
              scope,
              queuedCount,
              skippedCooldownCount,
            }),
          ),
          Effect.catch((err): Effect.Effect<DrawnAssignmentsMessage> => {
            if (err._tag === "UnauthorizedError") {
              return Effect.succeed(
                DrawnAssignmentsMessage.ReportedLocked({ lane: "bulkResend", guard }),
              );
            }
            if (err._tag === "NotFoundError") {
              return Effect.succeed(
                DrawnAssignmentsMessage.ReportedMissing({ lane: "bulkResend", guard }),
              );
            }
            const failure = extractApiFormFailure(err, {
              fallbackMessage: "Could not queue bulk resend emails. Please try again.",
              rateLimitMessage: "Too many requests right now. Please wait a moment and try again.",
            });
            return toaster
              .add({
                id: `bulk-resend-failed-${guard.listId}`,
                title: "Could not resend emails",
                description: failure.message,
                type: "error",
              })
              .pipe(
                Effect.as(
                  DrawnAssignmentsMessage.FailedBulkResend({
                    guard,
                    message: failure.message,
                  }),
                ),
              );
          }),
        );
    }),
  );
}

const DrawnAssignmentsCommandsLayer = Layer.mergeAll(
  CopyParticipantRevealLinkCommand.layer,
  ResendParticipantEmailCommand.layer,
  BulkResendEmailsCommand.layer,
);

function renderEmailStatusBadge(h: Html.H<DrawnAssignmentsMessage>, status: AssignmentEmailStatus) {
  switch (status) {
    case "sent":
      return Badge(h, { variant: "success" }).children(
        Icon(h, CircleCheck, { className: "size-3" }),
        "Sent",
      );
    case "failed":
      return Badge(h, { variant: "destructive" }).children(
        Icon(h, AlertCircle, { className: "size-3" }),
        "Failed",
      );
    case "pending":
      return Badge(h, { variant: "tertiary" }).children(
        Icon(h, Clock, { className: "size-3" }),
        "Pending",
      );
  }
}

export const DrawnAssignmentsSectionNoDeps = Html.component({
  name: "DrawnAssignmentsSection",
  props: DrawnAssignmentsProps,
  restore: false,
  model: Schema.Struct({
    revealAllPairings: Schema.Boolean,
    revealedParticipantIds: Schema.Array(Schema.String),
    bulkResendSeq: Schema.Number,
    bulkResendingScope: Schema.NullOr(ResendScopeSchema),
    bulkFeedback: Schema.Option(Schema.String),
    bulkError: Schema.Option(Schema.String),
    rowResendSeq: Schema.Number,
    resendingParticipantId: Schema.NullOr(Schema.String),
    rowFeedbackById: Schema.Record(Schema.String, Schema.String),
    copyLinkSeq: Schema.Number,
    copyingParticipantId: Schema.NullOr(Schema.String),
    copiedParticipantId: Schema.NullOr(Schema.String),
  }),
  message: DrawnAssignmentsMessage,
  events: DrawnAssignmentsEvents,
}).make({
  init: ($) => {
    const initial = {
      revealAllPairings: false,
      revealedParticipantIds: [] as string[],
      bulkResendSeq: 1,
      bulkResendingScope: null,
      bulkFeedback: Option.none<string>(),
      bulkError: Option.none<string>(),
      rowResendSeq: 1,
      resendingParticipantId: null,
      rowFeedbackById: {},
      copyLinkSeq: 1,
      copyingParticipantId: null,
      copiedParticipantId: null,
    };
    return $.props.focusHeadingOnMount
      ? $.set(initial).run(FocusDrawnHeading.make({ ref: DrawnHeadingRef }))
      : initial;
  },
  update: {
    ToggledRevealAll: ($, { checked }) =>
      $.evolve({
        revealAllPairings: checked,
        // Turning Spoiler Shield back on hides every row consistently.
        ...(checked ? {} : { revealedParticipantIds: [] }),
      }),
    ToggledRowPairing: ($, { participantId }) => {
      const exists = $.model.revealedParticipantIds.includes(participantId);
      const nextIds = exists
        ? $.model.revealedParticipantIds.filter((id) => id !== participantId)
        : [...$.model.revealedParticipantIds, participantId];
      return $.evolve({
        revealedParticipantIds: nextIds,
      });
    },
    ClickedCopyRevealLink: ($, { participantId, participantName }) => {
      if ($.model.copyingParticipantId !== null) {
        return $.model;
      }
      const nextSeq = $.model.copyLinkSeq + 1;
      const { [participantId]: _removed, ...restFeedback } = $.model.rowFeedbackById;
      return $.evolve({
        copyLinkSeq: nextSeq,
        copyingParticipantId: participantId,
        rowFeedbackById: restFeedback,
      }).run(
        CopyParticipantRevealLinkCommand.make({
          guard: { seq: nextSeq, listId: $.props.listId },
          participantId,
          participantName,
        }),
      );
    },
    SucceededCopyRevealLink: ($, { guard, participantId, copied }) => {
      if (!isMatchingListGuard($.model.copyLinkSeq, $.props.listId, guard)) {
        return $.model;
      }
      const { [participantId]: _removed, ...restFeedback } = $.model.rowFeedbackById;
      return $.evolve({
        copyingParticipantId: null,
        copiedParticipantId: copied ? participantId : $.model.copiedParticipantId,
        rowFeedbackById: restFeedback,
      });
    },
    FailedCopyRevealLink: ($, { guard, participantId, message }) => {
      if (!isMatchingListGuard($.model.copyLinkSeq, $.props.listId, guard)) {
        return $.model;
      }
      return $.evolve({
        copyingParticipantId: null,
        rowFeedbackById: {
          ...$.model.rowFeedbackById,
          [participantId]: message,
        },
      });
    },
    ClickedResendParticipant: ($, { participantId, participantName }) => {
      if ($.model.resendingParticipantId !== null) {
        return $.model;
      }
      const nextSeq = $.model.rowResendSeq + 1;
      const { [participantId]: _removed, ...restFeedback } = $.model.rowFeedbackById;
      return $.evolve({
        rowResendSeq: nextSeq,
        resendingParticipantId: participantId,
        rowFeedbackById: restFeedback,
      }).run(
        ResendParticipantEmailCommand.make({
          guard: { seq: nextSeq, listId: $.props.listId },
          participantId,
          participantName,
        }),
      );
    },
    SucceededResendParticipant: ($, { guard, participant }) => {
      if (!isMatchingListGuard($.model.rowResendSeq, $.props.listId, guard)) {
        return $.model;
      }
      const { [participant.id]: _removed, ...restFeedback } = $.model.rowFeedbackById;
      return $.evolve({
        resendingParticipantId: null,
        rowFeedbackById: restFeedback,
      }).emit(DrawnAssignmentsEvents.ParticipantUpdated({ participant }));
    },
    FailedResendParticipant: ($, { guard, participantId, message }) => {
      if (!isMatchingListGuard($.model.rowResendSeq, $.props.listId, guard)) {
        return $.model;
      }
      return $.evolve({
        resendingParticipantId: null,
        rowFeedbackById: {
          ...$.model.rowFeedbackById,
          [participantId]: message,
        },
      });
    },
    ClickedBulkResend: ($, { scope }) => {
      if ($.model.bulkResendingScope !== null) {
        return $.model;
      }
      const nextSeq = $.model.bulkResendSeq + 1;
      return $.evolve({
        bulkResendSeq: nextSeq,
        bulkResendingScope: scope,
        bulkError: Option.none(),
        bulkFeedback: Option.none(),
      }).run(
        BulkResendEmailsCommand.make({
          guard: { seq: nextSeq, listId: $.props.listId },
          scope,
        }),
      );
    },
    SucceededBulkResend: ($, { guard, queuedCount, skippedCooldownCount }) => {
      if (!isMatchingListGuard($.model.bulkResendSeq, $.props.listId, guard)) {
        return $.model;
      }
      const parts: string[] = [];
      if (queuedCount > 0) {
        parts.push(`Queued ${queuedCount} invite ${queuedCount === 1 ? "email" : "emails"}.`);
      }
      if (skippedCooldownCount > 0) {
        parts.push(`Skipped ${skippedCooldownCount} recently emailed (30s cooldown).`);
      }
      if (parts.length === 0) {
        parts.push("No unopened invites needed resending.");
      }

      const next = $.evolve({
        bulkResendingScope: null,
        bulkError: Option.none(),
        bulkFeedback: Option.some(parts.join(" ")),
      });
      return queuedCount > 0 ? next.emit(DrawnAssignmentsEvents.RefreshRequested()) : next;
    },
    FailedBulkResend: ($, { guard, message }) => {
      if (!isMatchingListGuard($.model.bulkResendSeq, $.props.listId, guard)) {
        return $.model;
      }
      return $.evolve({
        bulkResendingScope: null,
        bulkError: Option.some(message),
      });
    },
    ReportedLocked: ($, { lane, guard }) => {
      if (!isMatchingListGuard(seqForLane($.model, lane), $.props.listId, guard)) {
        return $.model;
      }
      return $.evolve({
        bulkResendingScope: null,
        resendingParticipantId: null,
        copyingParticipantId: null,
      }).emit(DrawnAssignmentsEvents.ListLocked());
    },
    ReportedMissing: ($, { lane, guard }) => {
      if (!isMatchingListGuard(seqForLane($.model, lane), $.props.listId, guard)) {
        return $.model;
      }
      return $.evolve({
        bulkResendingScope: null,
        resendingParticipantId: null,
        copyingParticipantId: null,
      }).emit(DrawnAssignmentsEvents.ListMissing());
    },
  },
  view: (h, model) => {
    const participants = h.props.participants;
    const totalCount = participants.length;
    let sentCount = 0;
    let pendingCount = 0;
    let failedCount = 0;
    let revealedCount = 0;

    for (const participant of participants) {
      const assignment = participant.assignment;
      if (!assignment) {
        continue;
      }
      if (assignment.emailStatus === "sent") {
        sentCount += 1;
      } else if (assignment.emailStatus === "failed") {
        failedCount += 1;
      } else {
        pendingCount += 1;
      }
      if (assignment.revealedAt !== null) {
        revealedCount += 1;
      }
    }
    const unopenedCount = totalCount - revealedCount;

    return h.section
      .attr("aria-labelledby", "drawn-assignments-heading")
      .attr("data-testid", "drawn-assignments-section")
      .class(cardClass())
      .children(
        h.div.class(cardHeaderClass("space-y-5")).children(
          h.div
            .class("flex flex-wrap items-start justify-between gap-4")
            .children(
              h.div
                .class("space-y-1.5 min-w-0")
                .children(
                  h.div
                    .class("flex items-center gap-2 text-secondary")
                    .children(
                      Icon(h, Gift, { className: "size-5" }),
                      h.h2
                        .ref(DrawnHeadingRef)
                        .attr("id", "drawn-assignments-heading")
                        .attr("tabindex", "-1")
                        .class(
                          cardTitleClass(
                            "rounded-lg focus:outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                          ),
                        )
                        .children("Drawn Assignments & Delivery"),
                    ),
                  h.p
                    .class(cardDescriptionClass())
                    .children(
                      "Every Participant has a unique Secret Santa Assignment. Assignments stay masked behind the Spoiler Shield by default.",
                    ),
                ),
              Badge(h, { variant: "secondary", className: "tabular-nums shrink-0" }).children(
                `${totalCount} Participants`,
              ),
            ),

          // Festive Delivery & Reveal Summary Strip (flat surface-container-low wells — zero nested shadows)
          h.div
            .attr("data-testid", "delivery-summary-strip")
            .class("grid gap-3 sm:grid-cols-3")
            .children(
              h.div
                .class(
                  "rounded-xl border border-outline-variant/50 bg-surface-container-low px-4 py-3 space-y-1",
                )
                .children(
                  h.span
                    .class("text-label-sm uppercase tracking-wider text-on-surface-variant")
                    .children("Emails Sent"),
                  h.div
                    .class("flex items-baseline gap-2")
                    .children(
                      h.span
                        .class("font-display text-headline-sm text-foreground tabular-nums")
                        .children(`${sentCount} / ${totalCount}`),
                      pendingCount > 0
                        ? Badge(h, { variant: "tertiary", className: "tabular-nums" }).children(
                            `${pendingCount} Pending`,
                          )
                        : undefined,
                    ),
                ),
              h.div
                .class(
                  "rounded-xl border border-outline-variant/50 bg-surface-container-low px-4 py-3 space-y-1",
                )
                .children(
                  h.span
                    .class("text-label-sm uppercase tracking-wider text-on-surface-variant")
                    .children("Failed Deliveries"),
                  h.div
                    .class("flex items-baseline gap-2")
                    .children(
                      h.span
                        .class(
                          cn(
                            "font-display text-headline-sm tabular-nums",
                            failedCount > 0 ? "text-destructive" : "text-foreground",
                          ),
                        )
                        .children(`${failedCount}`),
                      failedCount > 0
                        ? Badge(h, { variant: "destructive" }).children("Needs Retry")
                        : Badge(h, { variant: "success" }).children("All Clear"),
                    ),
                ),
              h.div
                .class(
                  "rounded-xl border border-outline-variant/50 bg-surface-container-low px-4 py-3 space-y-1",
                )
                .children(
                  h.span
                    .class("text-label-sm uppercase tracking-wider text-on-surface-variant")
                    .children("Gifts Revealed"),
                  h.div
                    .class("flex items-baseline gap-2")
                    .children(
                      h.span
                        .class("font-display text-headline-sm text-foreground tabular-nums")
                        .children(`${revealedCount} / ${totalCount}`),
                      unopenedCount > 0
                        ? h.span
                            .class("text-body-sm text-on-surface-variant tabular-nums")
                            .children(`${unopenedCount} unopened`)
                        : Badge(h, { variant: "secondary" }).children("Everyone Unwrapped"),
                    ),
                ),
            ),

          // Spoiler Shield Toggle & Bulk Resend Controls
          h.div
            .class(
              "flex flex-col gap-4 rounded-xl border border-outline-variant/50 bg-surface-container-low p-4 lg:flex-row lg:items-center lg:justify-between",
            )
            .children(
              h.div.class("flex items-start gap-3 min-w-0").children(
                h.div.class("pt-0.5 shrink-0").children(
                  Switch(h, {
                    props: {
                      checked: model.revealAllPairings,
                    },
                    onToggle: ({ checked }) =>
                      DrawnAssignmentsMessage.ToggledRevealAll({ checked }),
                    view: (sw) =>
                      sw
                        .root(
                          h.button
                            .attr("id", "reveal-all-pairings-switch")
                            .attr("aria-label", "Reveal All Pairings")
                            .attr("aria-describedby", "spoiler-shield-warning")
                            .class(switchRootClass()),
                        )
                        .children(sw.thumb(h.span.class(switchThumbClass()))),
                  }),
                ),
                h.div.class("space-y-0.5 min-w-0").children(
                  h.label
                    .attr("for", "reveal-all-pairings-switch")
                    .class(
                      "inline-flex items-center gap-1.5 font-semibold text-body-md text-foreground cursor-pointer",
                    )
                    .children(
                      Icon(h, ShieldCheck, { className: "size-4 text-secondary shrink-0" }),
                      "Reveal All Pairings",
                    ),
                  h.p
                    .attr("id", "spoiler-shield-warning")
                    .class("text-body-sm text-on-surface-variant text-pretty")
                    .children(
                      model.revealAllPairings
                        ? "Spoiler Shield is off—careful if you’re participating in this gift exchange!"
                        : "Spoiler Shield is active so you won’t accidentally peek at who drew you.",
                    ),
                ),
              ),
              h.div.class("flex flex-wrap items-center gap-2 shrink-0").children(
                Button(h, {
                  variant: "outline",
                  size: "sm",
                  props: {
                    disabled: unopenedCount === 0 || model.bulkResendingScope !== null,
                  },
                  onPress: DrawnAssignmentsMessage.ClickedBulkResend({ scope: "unopened" }),
                }).children(
                  model.bulkResendingScope === "unopened"
                    ? Spinner(h, { className: "size-3.5" })
                    : Icon(h, Send, { className: "size-3.5" }),
                  model.bulkResendingScope === "unopened" ? "Resending…" : "Resend to Unopened",
                ),
                Button(h, {
                  variant: "outline",
                  size: "sm",
                  props: {
                    disabled: totalCount === 0 || model.bulkResendingScope !== null,
                  },
                  onPress: DrawnAssignmentsMessage.ClickedBulkResend({ scope: "all" }),
                }).children(
                  model.bulkResendingScope === "all"
                    ? Spinner(h, { className: "size-3.5" })
                    : Icon(h, RefreshCw, { className: "size-3.5" }),
                  model.bulkResendingScope === "all" ? "Resending…" : "Resend All",
                ),
              ),
            ),

          FormErrorBanner(h, { error: model.bulkError }),

          Option.isSome(model.bulkFeedback)
            ? h.div
                .attr("role", "status")
                .attr("aria-live", "polite")
                .class(
                  "rounded-xl border border-secondary/35 bg-secondary-container px-4 py-2.5 text-body-sm text-on-secondary-container",
                )
                .children(model.bulkFeedback.value)
            : undefined,
        ),

        Separator(h, {}),

        h.div.class(cardContentClass()).children(
          h.ul
            .attr("role", "list")
            .attr("aria-label", "Drawn assignments")
            .class(
              "divide-y divide-outline-variant/50 rounded-xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden",
            )
            .children(
              ...participants.map((participant) =>
                renderDrawnParticipantRow(h, {
                  participant,
                  isRevealed:
                    model.revealAllPairings ||
                    model.revealedParticipantIds.includes(participant.id),
                  revealAllActive: model.revealAllPairings,
                  isCopying: model.copyingParticipantId === participant.id,
                  isCopied: model.copiedParticipantId === participant.id,
                  isResending: model.resendingParticipantId === participant.id,
                  anyRowBusy:
                    model.copyingParticipantId !== null || model.resendingParticipantId !== null,
                  rowFeedback: model.rowFeedbackById[participant.id],
                }),
              ),
            ),
        ),
      );
  },
});

function renderDrawnParticipantRow(
  h: Html.H<DrawnAssignmentsMessage>,
  options: {
    readonly participant: Participant;
    readonly isRevealed: boolean;
    readonly revealAllActive: boolean;
    readonly isCopying: boolean;
    readonly isCopied: boolean;
    readonly isResending: boolean;
    readonly anyRowBusy: boolean;
    readonly rowFeedback: string | undefined;
  },
) {
  const { participant, isRevealed, revealAllActive } = options;
  const assignment = participant.assignment;

  return h.li
    .key(participant.id)
    .attr("data-testid", `drawn-participant-row-${participant.id}`)
    .class("p-4 sm:px-5 space-y-3")
    .children(
      h.div.class("flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between").children(
        h.div.class("flex items-start gap-3.5 min-w-0").children(
          h.span
            .attr("aria-hidden", "true")
            .class(
              "mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary-container font-display text-sm font-semibold select-none",
            )
            .children(getParticipantInitials(participant.name)),
          h.div.class("min-w-0 flex-1 space-y-1.5").children(
            h.div.class("flex flex-wrap items-center gap-2").children(
              h.p
                .class("font-semibold text-body-md text-foreground truncate")
                .children(participant.name),
              assignment ? renderEmailStatusBadge(h, assignment.emailStatus) : undefined,
              assignment
                ? Badge(h, {
                    variant: assignment.revealedAt !== null ? "secondary" : "outline",
                  }).children(
                    Icon(h, assignment.revealedAt !== null ? Gift : Lock, { className: "size-3" }),
                    assignment.revealedAt !== null ? "Revealed" : "Unopened",
                  )
                : undefined,
            ),
            h.p
              .class(
                "inline-flex max-w-full items-center gap-1.5 text-body-sm text-on-surface-variant",
              )
              .children(
                Icon(h, Mail, { className: "size-3.5 shrink-0" }),
                h.span.attr("translate", "no").class("truncate").children(participant.email),
              ),

            // Spoiler-shielded pairing pill
            assignment
              ? h.div.class("pt-0.5").children(
                  isRevealed
                    ? h.span
                        .attr("data-testid", `pairing-revealed-${participant.id}`)
                        .class(
                          "inline-flex items-center gap-1.5 rounded-full bg-secondary-container px-3 py-1 text-label-md text-on-secondary-container",
                        )
                        .children(
                          Icon(h, Gift, { className: "size-3.5 shrink-0" }),
                          `Buying for ${assignment.recipientName}`,
                        )
                    : h.span
                        .attr("data-testid", `pairing-masked-${participant.id}`)
                        .class(
                          "inline-flex items-center gap-1.5 rounded-full bg-surface-container px-3 py-1 text-label-md text-on-surface-variant",
                        )
                        .children(
                          Icon(h, EyeOff, { className: "size-3.5 shrink-0" }),
                          "Hidden behind Spoiler Shield",
                        ),
                )
              : undefined,

            assignment?.emailStatus === "failed" && assignment.lastEmailError !== null
              ? h.p
                  .attr("role", "alert")
                  .class("text-body-sm text-destructive break-words")
                  .children(`Delivery error: ${assignment.lastEmailError}`)
              : undefined,

            options.rowFeedback !== undefined
              ? h.p
                  .attr("role", "status")
                  .attr("aria-live", "polite")
                  .class(
                    "text-body-sm text-on-tertiary-container bg-tertiary-container rounded-lg px-3 py-1.5",
                  )
                  .children(options.rowFeedback)
              : undefined,
          ),
        ),

        // Per-row actions: Reveal Pairing, Copy Reveal Link, Resend Email
        assignment
          ? h.div.class("flex flex-wrap items-center gap-2 shrink-0").children(
              Button(h, {
                variant: "outline",
                size: "sm",
                props: {
                  disabled: revealAllActive,
                },
                onPress: DrawnAssignmentsMessage.ToggledRowPairing({
                  participantId: participant.id,
                }),
              })
                .attr("aria-pressed", isRevealed ? "true" : "false")
                .attr(
                  "aria-label",
                  isRevealed
                    ? `Hide pairing for ${participant.name}`
                    : `Reveal pairing for ${participant.name}`,
                )
                .children(
                  Icon(h, isRevealed ? EyeOff : Eye, { className: "size-3.5" }),
                  isRevealed ? "Hide Pairing" : "Reveal Pairing",
                ),

              Button(h, {
                variant: "outline",
                size: "sm",
                props: {
                  disabled: options.anyRowBusy,
                },
                onPress: DrawnAssignmentsMessage.ClickedCopyRevealLink({
                  participantId: participant.id,
                  participantName: participant.name,
                }),
              })
                .attr("aria-label", `Copy Reveal Link for ${participant.name}`)
                .children(
                  options.isCopying
                    ? Spinner(h, { className: "size-3.5" })
                    : Icon(h, options.isCopied ? Check : Copy, { className: "size-3.5" }),
                  options.isCopying
                    ? "Copying…"
                    : options.isCopied
                      ? "Link Copied"
                      : "Copy Reveal Link",
                ),

              Button(h, {
                variant: "secondary",
                size: "sm",
                props: {
                  disabled: options.anyRowBusy,
                },
                onPress: DrawnAssignmentsMessage.ClickedResendParticipant({
                  participantId: participant.id,
                  participantName: participant.name,
                }),
              })
                .attr("aria-label", `Resend email to ${participant.name}`)
                .children(
                  options.isResending
                    ? Spinner(h, { className: "size-3.5" })
                    : Icon(h, Send, { className: "size-3.5" }),
                  options.isResending ? "Resending…" : "Resend Email",
                ),
            )
          : undefined,
      ),
    );
}

export const DrawnAssignmentsSection = Component.provide(
  DrawnAssignmentsSectionNoDeps,
  DrawnAssignmentsCommandsLayer,
);
