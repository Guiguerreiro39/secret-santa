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
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Shuffle,
  Trash2,
  UserPlus,
  X,
} from "lucide";
import {
  extractApiFormFailure,
  isMatchingListGuard,
  ListRequestGuardSchema,
  trimToNull,
} from "#features/lists/model/list-form";
import {
  applyParticipantApiFormError,
  extractParticipantApiFormFailure,
  getParticipantInitials,
  MIN_PARTICIPANTS_TO_DRAW,
  ParticipantValidation,
} from "#features/lists/model/participant-form";
import {
  renderAddLateParticipantDialog,
  renderEditDrawnParticipantDialog,
  renderMinParticipantsGuidanceDialog,
  renderRedrawListDialog,
  renderRemoveDrawnParticipantDialog,
  renderResetToDraftDialog,
} from "#features/lists/ui/drawn-mutations-dialogs";
import {
  AffectedGiverSummarySchema,
  ApiClient,
  type AssignmentEmailStatus,
  type Participant,
  ParticipantSchema,
  ResendScopeSchema,
  SecretSantaListSchema,
} from "#shared/api/client";
import { ApiErrorDetailIssueSchema } from "#shared/api/errors";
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
import { FormErrorBanner, FormFocusInvalid } from "#shared/ui/form";
import { Icon } from "#shared/ui/icon";
import { Separator } from "#shared/ui/separator";
import { Spinner } from "#shared/ui/spinner";
import { Switch, switchRootClass, switchThumbClass } from "#shared/ui/switch";

const DrawnHeadingRef = Html.ref("DrawnAssignmentsHeading", "h2");
const AddLateParticipantFormRef = Html.ref("AddLateParticipantForm", "form");
const EditDrawnParticipantFormRef = Html.ref("EditDrawnParticipantForm", "form");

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
  ListReplaced: { list: SecretSantaListSchema },
  RedrawStarted: {},
  RedrawFailed: {},
  RefreshRequested: {},
  ListLocked: {},
  ListMissing: {},
});
export type DrawnAssignmentsEvent = typeof DrawnAssignmentsEvents.Type;

const ActionLaneSchema = Schema.Literals([
  "bulkResend",
  "rowResend",
  "copyLink",
  "splice",
  "edit",
  "collapse",
  "redraw",
  "reset",
]);
type ActionLane = typeof ActionLaneSchema.Type;

export const DrawnAssignmentsMessage = UiSchema.TaggedEnum({
  ToggledRevealAll: { checked: Schema.Boolean },
  ToggledRowPairing: { participantId: Schema.String },
  DismissedMutationFeedback: {},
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
  SetAddDialogOpen: { open: Schema.Boolean },
  ChangedAddName: { value: Schema.String },
  BlurredAddName: {},
  ChangedAddEmail: { value: Schema.String },
  BlurredAddEmail: {},
  ChangedAddGiftHint: { value: Schema.String },
  BlurredAddGiftHint: {},
  SubmittedAddLateParticipant: {},
  SucceededAddLateParticipant: {
    guard: ListRequestGuardSchema,
    participant: ParticipantSchema,
    affectedGiver: Schema.NullOr(AffectedGiverSummarySchema),
  },
  FailedAddLateParticipant: {
    guard: ListRequestGuardSchema,
    status: Schema.optional(Schema.Number),
    code: Schema.optional(Schema.String),
    message: Schema.String,
    issues: Schema.optional(Schema.Array(ApiErrorDetailIssueSchema)),
  },
  RequestedEditParticipant: { participant: ParticipantSchema },
  ClosedEditDialog: {},
  ChangedEditName: { value: Schema.String },
  BlurredEditName: {},
  ChangedEditEmail: { value: Schema.String },
  BlurredEditEmail: {},
  ChangedEditGiftHint: { value: Schema.String },
  BlurredEditGiftHint: {},
  SubmittedEditParticipant: {},
  SucceededEditParticipant: {
    guard: ListRequestGuardSchema,
    participant: ParticipantSchema,
    emailRotated: Schema.Boolean,
  },
  FailedEditParticipant: {
    guard: ListRequestGuardSchema,
    status: Schema.optional(Schema.Number),
    code: Schema.optional(Schema.String),
    message: Schema.String,
    issues: Schema.optional(Schema.Array(ApiErrorDetailIssueSchema)),
  },
  RequestedRemoveParticipant: { participantId: Schema.String },
  ClosedRemoveDialog: {},
  ClosedMinParticipantsDialog: {},
  ChoseAddFirstFromMinDialog: {},
  ChoseResetFromMinDialog: {},
  ConfirmedRemoveParticipant: {},
  SucceededRemoveParticipant: {
    guard: ListRequestGuardSchema,
    deletedParticipantId: Schema.String,
    removedName: Schema.String,
    affectedGiver: Schema.NullOr(AffectedGiverSummarySchema),
  },
  FailedRemoveParticipant: {
    guard: ListRequestGuardSchema,
    code: Schema.optional(Schema.String),
    message: Schema.String,
  },
  SetRedrawDialogOpen: { open: Schema.Boolean },
  ConfirmedRedrawList: {},
  SucceededRedrawList: {
    guard: ListRequestGuardSchema,
    list: SecretSantaListSchema,
  },
  FailedRedrawList: {
    guard: ListRequestGuardSchema,
    message: Schema.String,
  },
  SetResetDialogOpen: { open: Schema.Boolean },
  ConfirmedResetList: {},
  SucceededResetList: {
    guard: ListRequestGuardSchema,
    list: SecretSantaListSchema,
  },
  FailedResetList: {
    guard: ListRequestGuardSchema,
    message: Schema.String,
  },
  ReportedLocked: { lane: ActionLaneSchema, guard: ListRequestGuardSchema },
  ReportedMissing: { lane: ActionLaneSchema, guard: ListRequestGuardSchema },
});
type DrawnAssignmentsMessage = typeof DrawnAssignmentsMessage.Type;

const CLOSED_DIALOGS = {
  addDialogOpen: false,
  editingParticipantId: null as string | null,
  removingParticipantId: null as string | null,
  minParticipantsTargetId: null as string | null,
  redrawDialogOpen: false,
  resetDialogOpen: false,
};

function initBlankParticipantForm() {
  return ParticipantValidation.init({ name: "", email: "", giftHint: "" });
}

function initEditParticipantForm(participant: Participant | null) {
  return ParticipantValidation.init({
    name: participant?.name ?? "",
    email: participant?.email ?? "",
    giftHint: participant?.giftHint ?? "",
  });
}

function seqForLane(
  model: {
    readonly bulkResendSeq: number;
    readonly rowResendSeq: number;
    readonly copyLinkSeq: number;
    readonly spliceSeq: number;
    readonly editSeq: number;
    readonly collapseSeq: number;
    readonly redrawSeq: number;
    readonly resetSeq: number;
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
    case "splice":
      return model.spliceSeq;
    case "edit":
      return model.editSeq;
    case "collapse":
      return model.collapseSeq;
    case "redraw":
      return model.redrawSeq;
    case "reset":
      return model.resetSeq;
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

export class SpliceParticipantCommand extends Command.Service<SpliceParticipantCommand>()(
  "features/lists/SpliceParticipantCommand",
  {
    args: {
      guard: ListRequestGuardSchema,
      name: Schema.String,
      email: Schema.String,
      giftHint: Schema.String,
    },
    success: DrawnAssignmentsMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const toaster = yield* Toaster;

      return ({ guard, name, email, giftHint }) =>
        api
          .createParticipant(guard.listId, {
            payload: {
              name: name.trim(),
              email: email.trim().toLowerCase(),
              giftHint: trimToNull(giftHint),
            },
          })
          .pipe(
            Effect.tap((created) =>
              toaster.add({
                id: `splice-added-${created.id}`,
                title: `${created.name} spliced into the cycle`,
                description:
                  created.affectedGiver !== null
                    ? `Only ${created.affectedGiver.name} was reassigned and emailed an updated Reveal Link.`
                    : "Fresh invite emails have been queued.",
                type: "success",
              }),
            ),
            Effect.map((created) =>
              DrawnAssignmentsMessage.SucceededAddLateParticipant({
                guard,
                participant: {
                  id: created.id,
                  listId: created.listId,
                  name: created.name,
                  email: created.email,
                  giftHint: created.giftHint,
                  assignment: created.assignment,
                  createdAt: created.createdAt,
                  updatedAt: created.updatedAt,
                },
                affectedGiver: created.affectedGiver,
              }),
            ),
            Effect.catch((err): Effect.Effect<DrawnAssignmentsMessage> => {
              if (err._tag === "UnauthorizedError") {
                return Effect.succeed(
                  DrawnAssignmentsMessage.ReportedLocked({ lane: "splice", guard }),
                );
              }
              if (err._tag === "NotFoundError") {
                return Effect.succeed(
                  DrawnAssignmentsMessage.ReportedMissing({ lane: "splice", guard }),
                );
              }
              return Effect.succeed(
                DrawnAssignmentsMessage.FailedAddLateParticipant({
                  guard,
                  ...extractParticipantApiFormFailure(err, {
                    fallbackMessage: "Could not add this late Participant. Please try again.",
                  }),
                }),
              );
            }),
          );
    }),
  );
}

export class UpdateDrawnParticipantCommand extends Command.Service<UpdateDrawnParticipantCommand>()(
  "features/lists/UpdateDrawnParticipantCommand",
  {
    args: {
      guard: ListRequestGuardSchema,
      participantId: Schema.String,
      name: Schema.String,
      email: Schema.String,
      giftHint: Schema.String,
      emailRotated: Schema.Boolean,
    },
    success: DrawnAssignmentsMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const toaster = yield* Toaster;

      return ({ guard, participantId, name, email, giftHint, emailRotated }) =>
        api
          .updateParticipant(guard.listId, participantId, {
            payload: {
              name: name.trim(),
              email: email.trim().toLowerCase(),
              giftHint: trimToNull(giftHint),
            },
          })
          .pipe(
            Effect.tap((participant) =>
              toaster.add({
                id: `drawn-edit-${participant.id}`,
                title: emailRotated
                  ? `Updated ${participant.name} & rotated Reveal Link`
                  : `Updated ${participant.name}`,
                description: emailRotated
                  ? `Their old Reveal Link was revoked and a fresh invite was queued to ${participant.email}.`
                  : "Saved in place with no extra emails sent.",
                type: "success",
              }),
            ),
            Effect.map((participant) =>
              DrawnAssignmentsMessage.SucceededEditParticipant({
                guard,
                participant,
                emailRotated,
              }),
            ),
            Effect.catch((err): Effect.Effect<DrawnAssignmentsMessage> => {
              if (err._tag === "UnauthorizedError") {
                return Effect.succeed(
                  DrawnAssignmentsMessage.ReportedLocked({ lane: "edit", guard }),
                );
              }
              if (err._tag === "NotFoundError") {
                return Effect.succeed(
                  DrawnAssignmentsMessage.FailedEditParticipant({
                    guard,
                    status: 404,
                    message: "This Participant could not be found. Refresh the list and try again.",
                  }),
                );
              }
              return Effect.succeed(
                DrawnAssignmentsMessage.FailedEditParticipant({
                  guard,
                  ...extractParticipantApiFormFailure(err, {
                    fallbackMessage: "Could not save Participant changes. Please try again.",
                  }),
                }),
              );
            }),
          );
    }),
  );
}

export class CollapseParticipantCommand extends Command.Service<CollapseParticipantCommand>()(
  "features/lists/CollapseParticipantCommand",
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
        api.deleteParticipant(guard.listId, participantId).pipe(
          Effect.tap(({ affectedGiver }) =>
            toaster.add({
              id: `collapse-removed-${participantId}`,
              title: `${participantName} removed via Cycle Collapse`,
              description:
                affectedGiver !== null
                  ? `Only ${affectedGiver.name} was reassigned and emailed an updated Reveal Link.`
                  : "Participant removed from the exchange.",
              type: "info",
            }),
          ),
          Effect.map(({ deletedParticipantId, affectedGiver }) =>
            DrawnAssignmentsMessage.SucceededRemoveParticipant({
              guard,
              deletedParticipantId,
              removedName: participantName,
              affectedGiver,
            }),
          ),
          Effect.catch((err): Effect.Effect<DrawnAssignmentsMessage> => {
            if (err._tag === "UnauthorizedError") {
              return Effect.succeed(
                DrawnAssignmentsMessage.ReportedLocked({ lane: "collapse", guard }),
              );
            }
            if (err._tag === "NotFoundError") {
              return Effect.succeed(
                DrawnAssignmentsMessage.FailedRemoveParticipant({
                  guard,
                  message: "This Participant was already removed. Refresh the list to sync.",
                }),
              );
            }
            const failure = extractParticipantApiFormFailure(err, {
              fallbackMessage: "Could not remove this Participant right now. Please try again.",
            });
            return Effect.succeed(
              DrawnAssignmentsMessage.FailedRemoveParticipant({
                guard,
                ...(failure.code !== undefined ? { code: failure.code } : {}),
                message: failure.message,
              }),
            );
          }),
        );
    }),
  );
}

export class RedrawListCommand extends Command.Service<RedrawListCommand>()(
  "features/lists/RedrawListCommand",
  {
    args: {
      guard: ListRequestGuardSchema,
    },
    success: DrawnAssignmentsMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const toaster = yield* Toaster;

      return ({ guard }) =>
        api.redrawList(guard.listId).pipe(
          Effect.tap((list) =>
            toaster.add({
              id: `list-redrawn-${list.id}`,
              title: "Secret Santa redrawn!",
              description: `All prior Reveal Links were revoked and updated invites were queued for all ${list.participants.length} Participants.`,
              type: "success",
            }),
          ),
          Effect.map((list) => DrawnAssignmentsMessage.SucceededRedrawList({ guard, list })),
          Effect.catch((err): Effect.Effect<DrawnAssignmentsMessage> => {
            if (err._tag === "UnauthorizedError") {
              return Effect.succeed(
                DrawnAssignmentsMessage.ReportedLocked({ lane: "redraw", guard }),
              );
            }
            if (err._tag === "NotFoundError") {
              return Effect.succeed(
                DrawnAssignmentsMessage.ReportedMissing({ lane: "redraw", guard }),
              );
            }
            const failure = extractApiFormFailure(err, {
              fallbackMessage: "Could not redraw this Secret Santa List. Please try again.",
              rateLimitMessage: "Too many requests right now. Wait a moment and try again.",
            });
            return Effect.succeed(
              DrawnAssignmentsMessage.FailedRedrawList({ guard, message: failure.message }),
            );
          }),
        );
    }),
  );
}

export class ResetListCommand extends Command.Service<ResetListCommand>()(
  "features/lists/ResetListCommand",
  {
    args: {
      guard: ListRequestGuardSchema,
    },
    success: DrawnAssignmentsMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const toaster = yield* Toaster;

      return ({ guard }) =>
        api.resetList(guard.listId).pipe(
          Effect.tap((list) =>
            toaster.add({
              id: `list-reset-${list.id}`,
              title: "List reset to Draft",
              description:
                "All Assignments and prior Reveal Links were cleared. Edit your roster and draw again whenever you’re ready.",
              type: "info",
            }),
          ),
          Effect.map((list) => DrawnAssignmentsMessage.SucceededResetList({ guard, list })),
          Effect.catch((err): Effect.Effect<DrawnAssignmentsMessage> => {
            if (err._tag === "UnauthorizedError") {
              return Effect.succeed(
                DrawnAssignmentsMessage.ReportedLocked({ lane: "reset", guard }),
              );
            }
            if (err._tag === "NotFoundError") {
              return Effect.succeed(
                DrawnAssignmentsMessage.ReportedMissing({ lane: "reset", guard }),
              );
            }
            const failure = extractApiFormFailure(err, {
              fallbackMessage: "Could not reset this Secret Santa List. Please try again.",
              rateLimitMessage: "Too many requests right now. Wait a moment and try again.",
            });
            return Effect.succeed(
              DrawnAssignmentsMessage.FailedResetList({ guard, message: failure.message }),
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
  SpliceParticipantCommand.layer,
  UpdateDrawnParticipantCommand.layer,
  CollapseParticipantCommand.layer,
  RedrawListCommand.layer,
  ResetListCommand.layer,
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
    mutationFeedback: Schema.Option(Schema.String),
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
    spliceSeq: Schema.Number,
    addDialogOpen: Schema.Boolean,
    addForm: ParticipantValidation.State,
    addSubmitting: Schema.Boolean,
    addError: Schema.Option(Schema.String),
    editSeq: Schema.Number,
    editingParticipantId: Schema.NullOr(Schema.String),
    editForm: ParticipantValidation.State,
    editSubmitting: Schema.Boolean,
    editError: Schema.Option(Schema.String),
    collapseSeq: Schema.Number,
    removingParticipantId: Schema.NullOr(Schema.String),
    minParticipantsTargetId: Schema.NullOr(Schema.String),
    removing: Schema.Boolean,
    removeError: Schema.Option(Schema.String),
    redrawSeq: Schema.Number,
    redrawDialogOpen: Schema.Boolean,
    redrawing: Schema.Boolean,
    redrawError: Schema.Option(Schema.String),
    resetSeq: Schema.Number,
    resetDialogOpen: Schema.Boolean,
    resetting: Schema.Boolean,
    resetError: Schema.Option(Schema.String),
  }),
  message: DrawnAssignmentsMessage,
  events: DrawnAssignmentsEvents,
}).make({
  init: ($) => {
    const initial = {
      revealAllPairings: false,
      revealedParticipantIds: [] as string[],
      mutationFeedback: Option.none<string>(),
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
      spliceSeq: 1,
      addDialogOpen: false,
      addForm: initBlankParticipantForm(),
      addSubmitting: false,
      addError: Option.none<string>(),
      editSeq: 1,
      editingParticipantId: null,
      editForm: initEditParticipantForm(null),
      editSubmitting: false,
      editError: Option.none<string>(),
      collapseSeq: 1,
      removingParticipantId: null,
      minParticipantsTargetId: null,
      removing: false,
      removeError: Option.none<string>(),
      redrawSeq: 1,
      redrawDialogOpen: false,
      redrawing: false,
      redrawError: Option.none<string>(),
      resetSeq: 1,
      resetDialogOpen: false,
      resetting: false,
      resetError: Option.none<string>(),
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
    DismissedMutationFeedback: ($) => $.evolve({ mutationFeedback: Option.none() }),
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
    SetAddDialogOpen: ($, { open }) => {
      if (!open && $.model.addSubmitting) {
        return $.model;
      }
      return $.evolve({
        ...(open ? CLOSED_DIALOGS : {}),
        addDialogOpen: open,
        addError: Option.none(),
        ...(open ? { addForm: initBlankParticipantForm() } : {}),
      });
    },
    ChangedAddName: ($, { value }) =>
      $.evolve({
        addForm: ParticipantValidation.change("name", value),
        addError: Option.none(),
      }),
    BlurredAddName: ($) => $.evolve({ addForm: ParticipantValidation.blur("name") }),
    ChangedAddEmail: ($, { value }) =>
      $.evolve({
        addForm: ParticipantValidation.change("email", value),
        addError: Option.none(),
      }),
    BlurredAddEmail: ($) => $.evolve({ addForm: ParticipantValidation.blur("email") }),
    ChangedAddGiftHint: ($, { value }) =>
      $.evolve({
        addForm: ParticipantValidation.change("giftHint", value),
        addError: Option.none(),
      }),
    BlurredAddGiftHint: ($) => $.evolve({ addForm: ParticipantValidation.blur("giftHint") }),
    SubmittedAddLateParticipant: ($) => {
      if ($.model.addSubmitting) {
        return $.model;
      }
      const nextForm = ParticipantValidation.submit($.model.addForm);
      const validated = ParticipantValidation.validate(nextForm);
      return Option.match(validated.value, {
        onNone: () =>
          $.evolve({ addForm: nextForm }).run(
            FormFocusInvalid.make({ ref: AddLateParticipantFormRef }),
          ),
        onSome: (values) => {
          const nextSeq = $.model.spliceSeq + 1;
          return $.evolve({
            spliceSeq: nextSeq,
            addForm: nextForm,
            addSubmitting: true,
            addError: Option.none(),
          }).run(
            SpliceParticipantCommand.make({
              guard: { seq: nextSeq, listId: $.props.listId },
              ...values,
            }),
          );
        },
      });
    },
    SucceededAddLateParticipant: ($, { guard, participant, affectedGiver }) => {
      if (!isMatchingListGuard($.model.spliceSeq, $.props.listId, guard)) {
        return $.model;
      }
      const feedback =
        affectedGiver !== null
          ? affectedGiver.wasRevealed
            ? `Cycle Splice complete! ${participant.name} joined the exchange. Only ${affectedGiver.name} was reassigned—heads up, they had already revealed their previous Assignment, so we’ve emailed them an updated Secret Santa notice.`
            : `Cycle Splice complete! ${participant.name} joined the exchange. Only ${affectedGiver.name} (who hadn’t revealed yet) was reassigned, and both received fresh Reveal Links.`
          : `${participant.name} joined the exchange via Cycle Splice.`;

      return $.evolve({
        addDialogOpen: false,
        addSubmitting: false,
        addError: Option.none(),
        addForm: initBlankParticipantForm(),
        // Re-mask affected giver behind Spoiler Shield and clear stale copied-link badge.
        ...(affectedGiver !== null
          ? {
              revealedParticipantIds: $.model.revealedParticipantIds.filter(
                (id) => id !== affectedGiver.id,
              ),
              ...($.model.copiedParticipantId === affectedGiver.id
                ? { copiedParticipantId: null }
                : {}),
            }
          : {}),
        mutationFeedback: Option.some(feedback),
      }).emit(DrawnAssignmentsEvents.RefreshRequested());
    },
    FailedAddLateParticipant: ($, { guard, status, code, message, issues }) => {
      if (!isMatchingListGuard($.model.spliceSeq, $.props.listId, guard)) {
        return $.model;
      }
      const applied = applyParticipantApiFormError($.model.addForm, {
        status,
        code,
        message,
        issues,
      });
      return $.evolve({
        addSubmitting: false,
        addForm: applied.state,
        addError: applied.formError,
      }).run(FormFocusInvalid.make({ ref: AddLateParticipantFormRef }));
    },
    RequestedEditParticipant: ($, { participant }) =>
      $.evolve({
        ...CLOSED_DIALOGS,
        editingParticipantId: participant.id,
        editForm: initEditParticipantForm(participant),
        editError: Option.none(),
      }),
    ClosedEditDialog: ($) => {
      if ($.model.editSubmitting) {
        return $.model;
      }
      return $.evolve({
        editingParticipantId: null,
        editError: Option.none(),
      });
    },
    ChangedEditName: ($, { value }) =>
      $.evolve({
        editForm: ParticipantValidation.change("name", value),
        editError: Option.none(),
      }),
    BlurredEditName: ($) => $.evolve({ editForm: ParticipantValidation.blur("name") }),
    ChangedEditEmail: ($, { value }) =>
      $.evolve({
        editForm: ParticipantValidation.change("email", value),
        editError: Option.none(),
      }),
    BlurredEditEmail: ($) => $.evolve({ editForm: ParticipantValidation.blur("email") }),
    ChangedEditGiftHint: ($, { value }) =>
      $.evolve({
        editForm: ParticipantValidation.change("giftHint", value),
        editError: Option.none(),
      }),
    BlurredEditGiftHint: ($) => $.evolve({ editForm: ParticipantValidation.blur("giftHint") }),
    SubmittedEditParticipant: ($) => {
      if ($.model.editSubmitting || $.model.editingParticipantId === null) {
        return $.model;
      }
      const target = $.props.participants.find((p) => p.id === $.model.editingParticipantId);
      if (!target) {
        return $.evolve({ editingParticipantId: null, editError: Option.none() });
      }
      const nextForm = ParticipantValidation.submit($.model.editForm);
      const validated = ParticipantValidation.validate(nextForm);
      return Option.match(validated.value, {
        onNone: () =>
          $.evolve({ editForm: nextForm }).run(
            FormFocusInvalid.make({ ref: EditDrawnParticipantFormRef }),
          ),
        onSome: (values) => {
          const nextSeq = $.model.editSeq + 1;
          const emailRotated = values.email.trim().toLowerCase() !== target.email.toLowerCase();
          return $.evolve({
            editSeq: nextSeq,
            editForm: nextForm,
            editSubmitting: true,
            editError: Option.none(),
          }).run(
            UpdateDrawnParticipantCommand.make({
              guard: { seq: nextSeq, listId: $.props.listId },
              participantId: target.id,
              ...values,
              emailRotated,
            }),
          );
        },
      });
    },
    SucceededEditParticipant: ($, { guard, participant, emailRotated }) => {
      if (!isMatchingListGuard($.model.editSeq, $.props.listId, guard)) {
        return $.model;
      }
      const feedback = emailRotated
        ? `Updated ${participant.name}’s email to ${participant.email}. Their old Reveal Link was revoked and a fresh invite has been queued.`
        : `Saved updates for ${participant.name} in place with zero extra emails sent.`;
      return $.evolve({
        editingParticipantId: null,
        editSubmitting: false,
        editError: Option.none(),
        ...(emailRotated && $.model.copiedParticipantId === participant.id
          ? { copiedParticipantId: null }
          : {}),
        mutationFeedback: Option.some(feedback),
      }).emit(DrawnAssignmentsEvents.RefreshRequested());
    },
    FailedEditParticipant: ($, { guard, status, code, message, issues }) => {
      if (!isMatchingListGuard($.model.editSeq, $.props.listId, guard)) {
        return $.model;
      }
      const applied = applyParticipantApiFormError($.model.editForm, {
        status,
        code,
        message,
        issues,
      });
      return $.evolve({
        editSubmitting: false,
        editForm: applied.state,
        editError: applied.formError,
      }).run(FormFocusInvalid.make({ ref: EditDrawnParticipantFormRef }));
    },
    RequestedRemoveParticipant: ($, { participantId }) => {
      if ($.props.participants.length <= MIN_PARTICIPANTS_TO_DRAW) {
        return $.evolve({
          ...CLOSED_DIALOGS,
          minParticipantsTargetId: participantId,
          removeError: Option.none(),
        });
      }
      return $.evolve({
        ...CLOSED_DIALOGS,
        removingParticipantId: participantId,
        removeError: Option.none(),
      });
    },
    ClosedRemoveDialog: ($) => {
      if ($.model.removing) {
        return $.model;
      }
      return $.evolve({
        removingParticipantId: null,
        removeError: Option.none(),
      });
    },
    ClosedMinParticipantsDialog: ($) => $.evolve({ minParticipantsTargetId: null }),
    ChoseAddFirstFromMinDialog: ($) =>
      $.evolve({
        minParticipantsTargetId: null,
        addDialogOpen: true,
        addForm: initBlankParticipantForm(),
        addError: Option.none(),
      }),
    ChoseResetFromMinDialog: ($) =>
      $.evolve({
        minParticipantsTargetId: null,
        resetDialogOpen: true,
        resetError: Option.none(),
      }),
    ConfirmedRemoveParticipant: ($) => {
      if ($.model.removing || $.model.removingParticipantId === null) {
        return $.model;
      }
      const target = $.props.participants.find((p) => p.id === $.model.removingParticipantId);
      if (!target) {
        return $.evolve({ removingParticipantId: null });
      }
      const nextSeq = $.model.collapseSeq + 1;
      return $.evolve({
        collapseSeq: nextSeq,
        removing: true,
        removeError: Option.none(),
      }).run(
        CollapseParticipantCommand.make({
          guard: { seq: nextSeq, listId: $.props.listId },
          participantId: target.id,
          participantName: target.name,
        }),
      );
    },
    SucceededRemoveParticipant: (
      $,
      { guard, deletedParticipantId, removedName, affectedGiver },
    ) => {
      if (!isMatchingListGuard($.model.collapseSeq, $.props.listId, guard)) {
        return $.model;
      }
      const feedback =
        affectedGiver !== null
          ? affectedGiver.wasRevealed
            ? `Cycle Collapse complete! ${removedName} was removed. Only ${affectedGiver.name} was reassigned—heads up, they had already revealed their previous Assignment, so we’ve emailed them an updated Secret Santa notice.`
            : `Cycle Collapse complete! ${removedName} was removed. Only ${affectedGiver.name} (who hadn’t revealed yet) was reassigned and emailed an updated Reveal Link.`
          : `${removedName} was removed from the exchange.`;

      return $.evolve({
        removingParticipantId: null,
        removing: false,
        removeError: Option.none(),
        revealedParticipantIds: $.model.revealedParticipantIds.filter(
          (id) => id !== deletedParticipantId && id !== affectedGiver?.id,
        ),
        ...($.model.copiedParticipantId === deletedParticipantId ||
        $.model.copiedParticipantId === affectedGiver?.id
          ? { copiedParticipantId: null }
          : {}),
        mutationFeedback: Option.some(feedback),
      })
        .emit(DrawnAssignmentsEvents.RefreshRequested())
        .run(FocusDrawnHeading.make({ ref: DrawnHeadingRef }));
    },
    FailedRemoveParticipant: ($, { guard, code, message }) => {
      if (!isMatchingListGuard($.model.collapseSeq, $.props.listId, guard)) {
        return $.model;
      }
      if (code === "MIN_PARTICIPANTS_DRAWN" && $.model.removingParticipantId !== null) {
        return $.evolve({
          removing: false,
          minParticipantsTargetId: $.model.removingParticipantId,
          removingParticipantId: null,
          removeError: Option.none(),
        });
      }
      return $.evolve({
        removing: false,
        removeError: Option.some(message),
      });
    },
    SetRedrawDialogOpen: ($, { open }) => {
      if (!open && $.model.redrawing) {
        return $.model;
      }
      return $.evolve({
        ...(open ? CLOSED_DIALOGS : {}),
        redrawDialogOpen: open,
        redrawError: Option.none(),
      });
    },
    ConfirmedRedrawList: ($) => {
      if ($.model.redrawing) {
        return $.model;
      }
      const nextSeq = $.model.redrawSeq + 1;
      return $.evolve({
        redrawSeq: nextSeq,
        redrawing: true,
        redrawError: Option.none(),
      })
        .emit(DrawnAssignmentsEvents.RedrawStarted())
        .run(RedrawListCommand.make({ guard: { seq: nextSeq, listId: $.props.listId } }));
    },
    SucceededRedrawList: ($, { guard, list }) => {
      if (!isMatchingListGuard($.model.redrawSeq, $.props.listId, guard)) {
        return $.model;
      }
      return $.evolve({
        redrawDialogOpen: false,
        redrawing: false,
        redrawError: Option.none(),
        revealAllPairings: false,
        revealedParticipantIds: [],
        copiedParticipantId: null,
        mutationFeedback: Option.some(
          `Redraw complete! All ${list.participants.length} Participants have fresh Assignments, all previous Reveal Links are revoked, and updated notices are on their way.`,
        ),
      }).emit(DrawnAssignmentsEvents.ListReplaced({ list }));
    },
    FailedRedrawList: ($, { guard, message }) => {
      if (!isMatchingListGuard($.model.redrawSeq, $.props.listId, guard)) {
        return $.model;
      }
      return $.evolve({
        redrawing: false,
        redrawError: Option.some(message),
      }).emit(DrawnAssignmentsEvents.RedrawFailed());
    },
    SetResetDialogOpen: ($, { open }) => {
      if (!open && $.model.resetting) {
        return $.model;
      }
      return $.evolve({
        ...(open ? CLOSED_DIALOGS : {}),
        resetDialogOpen: open,
        resetError: Option.none(),
      });
    },
    ConfirmedResetList: ($) => {
      if ($.model.resetting) {
        return $.model;
      }
      const nextSeq = $.model.resetSeq + 1;
      return $.evolve({
        resetSeq: nextSeq,
        resetting: true,
        resetError: Option.none(),
      }).run(ResetListCommand.make({ guard: { seq: nextSeq, listId: $.props.listId } }));
    },
    SucceededResetList: ($, { guard, list }) => {
      if (!isMatchingListGuard($.model.resetSeq, $.props.listId, guard)) {
        return $.model;
      }
      return $.evolve({
        resetDialogOpen: false,
        resetting: false,
        resetError: Option.none(),
      }).emit(DrawnAssignmentsEvents.ListReplaced({ list }));
    },
    FailedResetList: ($, { guard, message }) => {
      if (!isMatchingListGuard($.model.resetSeq, $.props.listId, guard)) {
        return $.model;
      }
      return $.evolve({
        resetting: false,
        resetError: Option.some(message),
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
        addSubmitting: false,
        editSubmitting: false,
        removing: false,
        redrawing: false,
        resetting: false,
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
        addSubmitting: false,
        editSubmitting: false,
        removing: false,
        redrawing: false,
        resetting: false,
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
    const validatedAdd = ParticipantValidation.validate(model.addForm);
    const validatedEdit = ParticipantValidation.validate(model.editForm);
    const editTarget =
      model.editingParticipantId !== null
        ? (participants.find((p) => p.id === model.editingParticipantId) ?? null)
        : null;
    const emailWillRotate =
      editTarget !== null &&
      model.editForm.values.email.trim().toLowerCase() !== editTarget.email.toLowerCase();
    const removeTarget =
      model.removingParticipantId !== null
        ? (participants.find((p) => p.id === model.removingParticipantId) ?? null)
        : null;
    const affectedCollapseGiver =
      removeTarget !== null
        ? (participants.find((p) => p.assignment?.recipientId === removeTarget.id) ?? null)
        : null;
    const minParticipantsTarget =
      model.minParticipantsTargetId !== null
        ? (participants.find((p) => p.id === model.minParticipantsTargetId) ?? null)
        : null;
    const anyDialogMutationBusy =
      model.addSubmitting ||
      model.editSubmitting ||
      model.removing ||
      model.redrawing ||
      model.resetting;

    return h.section
      .attr("aria-labelledby", "drawn-assignments-heading")
      .attr("data-testid", "drawn-assignments-section")
      .class(cardClass())
      .children(
        h.div.class(cardHeaderClass("space-y-5")).children(
          h.div.class("flex flex-wrap items-start justify-between gap-4").children(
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
            h.div.class("flex flex-wrap items-center gap-2 min-w-0 max-w-full").children(
              Badge(h, { variant: "secondary", className: "tabular-nums shrink-0" }).children(
                `${totalCount} Participants`,
              ),
              Button(h, {
                variant: "default",
                size: "sm",
                props: { disabled: anyDialogMutationBusy },
                onPress: DrawnAssignmentsMessage.SetAddDialogOpen({ open: true }),
              }).children(Icon(h, UserPlus, { className: "size-3.5" }), "Add Late Participant"),
              Button(h, {
                variant: "outline",
                size: "sm",
                props: { disabled: anyDialogMutationBusy },
                onPress: DrawnAssignmentsMessage.SetRedrawDialogOpen({ open: true }),
              }).children(Icon(h, Shuffle, { className: "size-3.5" }), "Redraw All"),
              Button(h, {
                variant: "ghost",
                size: "sm",
                className:
                  "text-destructive hover:bg-destructive-container hover:text-on-destructive-container",
                props: { disabled: anyDialogMutationBusy },
                onPress: DrawnAssignmentsMessage.SetResetDialogOpen({ open: true }),
              }).children(Icon(h, RotateCcw, { className: "size-3.5" }), "Reset to Draft"),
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
                            .attr("aria-label", "Reveal All Assignments")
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
                      "Reveal All Assignments",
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
              h.div.class("flex flex-wrap items-center gap-2 min-w-0 max-w-full").children(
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

          Option.isSome(model.mutationFeedback)
            ? h.div
                .attr("data-testid", "mutation-feedback-banner")
                .attr("role", "status")
                .attr("aria-live", "polite")
                .class(
                  "flex items-start justify-between gap-3 rounded-xl border border-tertiary/45 bg-tertiary-container px-4 py-3 text-body-sm text-on-tertiary-container",
                )
                .children(
                  h.p.class("text-pretty").children(model.mutationFeedback.value),
                  h.button
                    .attr("type", "button")
                    .attr("aria-label", "Dismiss update notice")
                    .on("click", DrawnAssignmentsMessage.DismissedMutationFeedback())
                    .class(
                      "inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-on-tertiary-container/80 hover:bg-surface-container-lowest/20 hover:text-on-tertiary-container focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35 cursor-pointer",
                    )
                    .children(Icon(h, X, { className: "size-4" })),
                )
            : undefined,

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
                    model.copyingParticipantId !== null ||
                    model.resendingParticipantId !== null ||
                    anyDialogMutationBusy,
                  rowFeedback: model.rowFeedbackById[participant.id],
                }),
              ),
            ),
        ),

        renderAddLateParticipantDialog(h, {
          listId: h.props.listId,
          open: model.addDialogOpen,
          formRef: AddLateParticipantFormRef,
          fields: validatedAdd.fields,
          submitting: model.addSubmitting,
          error: model.addError,
          onOpenChange: (open) => DrawnAssignmentsMessage.SetAddDialogOpen({ open }),
          onChangeName: (value) => DrawnAssignmentsMessage.ChangedAddName({ value }),
          onBlurName: DrawnAssignmentsMessage.BlurredAddName(),
          onChangeEmail: (value) => DrawnAssignmentsMessage.ChangedAddEmail({ value }),
          onBlurEmail: DrawnAssignmentsMessage.BlurredAddEmail(),
          onChangeGiftHint: (value) => DrawnAssignmentsMessage.ChangedAddGiftHint({ value }),
          onBlurGiftHint: DrawnAssignmentsMessage.BlurredAddGiftHint(),
          onSubmit: DrawnAssignmentsMessage.SubmittedAddLateParticipant(),
        }),

        renderEditDrawnParticipantDialog(h, {
          listId: h.props.listId,
          target: editTarget,
          formRef: EditDrawnParticipantFormRef,
          fields: validatedEdit.fields,
          emailWillRotate,
          submitting: model.editSubmitting,
          error: model.editError,
          onClose: DrawnAssignmentsMessage.ClosedEditDialog(),
          onChangeName: (value) => DrawnAssignmentsMessage.ChangedEditName({ value }),
          onBlurName: DrawnAssignmentsMessage.BlurredEditName(),
          onChangeEmail: (value) => DrawnAssignmentsMessage.ChangedEditEmail({ value }),
          onBlurEmail: DrawnAssignmentsMessage.BlurredEditEmail(),
          onChangeGiftHint: (value) => DrawnAssignmentsMessage.ChangedEditGiftHint({ value }),
          onBlurGiftHint: DrawnAssignmentsMessage.BlurredEditGiftHint(),
          onSubmit: DrawnAssignmentsMessage.SubmittedEditParticipant(),
        }),

        renderRemoveDrawnParticipantDialog(h, {
          listId: h.props.listId,
          target: removeTarget,
          affectedGiver: affectedCollapseGiver,
          removing: model.removing,
          error: model.removeError,
          onClose: DrawnAssignmentsMessage.ClosedRemoveDialog(),
          onConfirm: DrawnAssignmentsMessage.ConfirmedRemoveParticipant(),
        }),

        renderMinParticipantsGuidanceDialog(h, {
          listId: h.props.listId,
          target: minParticipantsTarget,
          onClose: DrawnAssignmentsMessage.ClosedMinParticipantsDialog(),
          onAddFirst: DrawnAssignmentsMessage.ChoseAddFirstFromMinDialog(),
          onResetToDraft: DrawnAssignmentsMessage.ChoseResetFromMinDialog(),
        }),

        renderRedrawListDialog(h, {
          listId: h.props.listId,
          open: model.redrawDialogOpen,
          totalCount,
          revealedCount,
          submitting: model.redrawing,
          error: model.redrawError,
          onOpenChange: (open) => DrawnAssignmentsMessage.SetRedrawDialogOpen({ open }),
          onConfirm: DrawnAssignmentsMessage.ConfirmedRedrawList(),
        }),

        renderResetToDraftDialog(h, {
          listId: h.props.listId,
          open: model.resetDialogOpen,
          totalCount,
          revealedCount,
          submitting: model.resetting,
          error: model.resetError,
          onOpenChange: (open) => DrawnAssignmentsMessage.SetResetDialogOpen({ open }),
          onConfirm: DrawnAssignmentsMessage.ConfirmedResetList(),
        }),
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

        // Per-row actions: Reveal Assignment, Copy Reveal Link, Resend Email
        assignment
          ? h.div.class("flex flex-wrap items-center gap-2 min-w-0 max-w-full").children(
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
                    ? `Hide assignment for ${participant.name}`
                    : `Reveal assignment for ${participant.name}`,
                )
                .children(
                  Icon(h, isRevealed ? EyeOff : Eye, { className: "size-3.5" }),
                  isRevealed ? "Hide Assignment" : "Reveal Assignment",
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

              Button(h, {
                variant: "outline",
                size: "sm",
                props: {
                  disabled: options.anyRowBusy,
                },
                onPress: DrawnAssignmentsMessage.RequestedEditParticipant({ participant }),
              })
                .attr("aria-label", `Edit ${participant.name}`)
                .children(Icon(h, Pencil, { className: "size-3.5" }), "Edit"),

              Button(h, {
                variant: "ghost",
                size: "sm",
                className:
                  "text-destructive hover:bg-destructive-container hover:text-on-destructive-container",
                props: {
                  disabled: options.anyRowBusy,
                },
                onPress: DrawnAssignmentsMessage.RequestedRemoveParticipant({
                  participantId: participant.id,
                }),
              })
                .attr("aria-label", `Remove ${participant.name}`)
                .children(Icon(h, Trash2, { className: "size-3.5" }), "Remove"),
            )
          : undefined,
      ),
    );
}

export const DrawnAssignmentsSection = Component.provide(
  DrawnAssignmentsSectionNoDeps,
  DrawnAssignmentsCommandsLayer,
);
