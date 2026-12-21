import * as Command from "@effect/ui/Command";
import * as Component from "@effect/ui/Component";
import * as Head from "@effect/ui/Head";
import * as Html from "@effect/ui/html/Html";
import * as Renderer from "@effect/ui/Renderer";
import * as Router from "@effect/ui/Router";
import * as Subscription from "@effect/ui/Subscription";
import * as UiSchema from "@effect/ui/UiSchema";
import * as Validation from "@effect/ui/Validation";
import * as View from "@effect/ui/View";
import { Toaster } from "@effect/ui-kit/Toaster";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import {
  Calendar,
  Check,
  Copy,
  Gift,
  Home,
  Lock,
  Pencil,
  RefreshCw,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide";
import {
  extractApiFormFailure,
  isMatchingListGuard,
  LIST_DETAILS_VALIDATION_FIELDS,
  type ListRequestGuard,
  ListRequestGuardSchema,
  trimToNull,
} from "#features/lists/model/list-form";
import { MIN_PARTICIPANTS_TO_DRAW } from "#features/lists/model/participant-form";
import {
  DrawnAssignmentsEvents,
  DrawnAssignmentsSection,
} from "#features/lists/ui/drawn-assignments-section";
import {
  ParticipantRosterEvents,
  ParticipantRosterSection,
} from "#features/lists/ui/participant-roster-section";
import {
  PassphraseUnlockGate,
  PassphraseUnlockGateEvents,
} from "#features/lists/ui/passphrase-unlock-gate";
import {
  ApiClient,
  ParticipantSchema,
  type SecretSantaList,
  SecretSantaListSchema,
} from "#shared/api/client";
import { ApiErrorDetailIssueSchema } from "#shared/api/errors";
import { type ListLiveEvent, ListLiveStream } from "#shared/api/list-live";
import { SnowmanHelperIllustration } from "#shared/illustrations/snowman-helper";
import { ClipboardService } from "#shared/lib/clipboard";
import { cn } from "#shared/lib/cn";
import { formatUtcDate } from "#shared/lib/date";
import { RecentListsStorage } from "#shared/lib/recent-lists";
import { AppRoute, PRIMARY_NAV_LINKS } from "#shared/routing/routes";
import {
  AlertDialog,
  alertDialogBackdropClass,
  alertDialogDescriptionClass,
  alertDialogFooterClass,
  alertDialogPopupClass,
  alertDialogPortalClass,
  alertDialogTitleClass,
  alertDialogViewportClass,
} from "#shared/ui/alert-dialog";
import { AppShell } from "#shared/ui/app-shell";
import { Badge } from "#shared/ui/badge";
import { Button, buttonVariants } from "#shared/ui/button";
import { cardClass } from "#shared/ui/card";
import {
  Dialog,
  dialogBackdropClass,
  dialogDescriptionClass,
  dialogFooterClass,
  dialogPopupClass,
  dialogPortalClass,
  dialogTitleClass,
  dialogViewportClass,
} from "#shared/ui/dialog";
import {
  applyApiFormError,
  Form,
  FormErrorBanner,
  FormFocusInvalid,
  SubmitButton,
  TextareaField,
  TextField,
} from "#shared/ui/form";
import { Icon } from "#shared/ui/icon";
import { RoutePendingView } from "#shared/ui/router-feedback";
import { Spinner } from "#shared/ui/spinner";

const EditListValidation = Validation.make(LIST_DETAILS_VALIDATION_FIELDS, { mode: "onBlur" });

const EditListFormRef = Html.ref("EditListDetailsForm", "form");
const DraftHeadingRef = Html.ref("DraftDrawActionHeading", "h2");

const FocusElementRef = Command.make(
  "ListDetail.focusElement",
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

export const ListDetailProps = Schema.Struct({
  id: Schema.String,
  created: Schema.Boolean,
});
export type ListDetailProps = typeof ListDetailProps.Type;

const WorkspaceStatusSchema = Schema.Literals([
  "loading",
  "locked",
  "not_found",
  "error",
  "unlocked",
]);

const LiveConnectionStatusSchema = Schema.Literals([
  "idle",
  "connecting",
  "live",
  "reconnecting",
  "offline",
]);

export const ListDetailMessage = UiSchema.TaggedEnum({
  LoadedOrigin: { origin: Schema.String },
  CompletedLoadList: { guard: ListRequestGuardSchema, list: SecretSantaListSchema },
  ReportedLocked: { guard: ListRequestGuardSchema },
  ReportedNotFound: { guard: ListRequestGuardSchema },
  FailedLoadList: { guard: ListRequestGuardSchema, message: Schema.String },
  ClickedRetryLoad: {},
  GateUnlocked: { list: SecretSantaListSchema },
  GateReportedMissing: {},
  DismissedCreatedBanner: {},
  DismissedResetFeedback: {},
  ClickedCopyManageLink: {},
  CompletedCopyManageLink: { guard: ListRequestGuardSchema, copied: Schema.Boolean },
  SetEditDialogOpen: { open: Schema.Boolean },
  ChangedEditName: { value: Schema.String },
  BlurredEditName: {},
  ChangedEditExchangeDate: { value: Schema.String },
  BlurredEditExchangeDate: {},
  ChangedEditBudget: { value: Schema.String },
  BlurredEditBudget: {},
  ChangedEditDescription: { value: Schema.String },
  BlurredEditDescription: {},
  SubmittedEditList: {},
  SucceededEditList: { guard: ListRequestGuardSchema, list: SecretSantaListSchema },
  FailedEditList: {
    guard: ListRequestGuardSchema,
    status: Schema.optional(Schema.Number),
    message: Schema.String,
    issues: Schema.optional(Schema.Array(ApiErrorDetailIssueSchema)),
  },
  ClickedLockList: {},
  CompletedLockList: { guard: ListRequestGuardSchema },
  FailedLockList: { guard: ListRequestGuardSchema, message: Schema.String },
  SetDeleteDialogOpen: { open: Schema.Boolean },
  ConfirmedDeleteList: {},
  SucceededDeleteList: { guard: ListRequestGuardSchema },
  FailedDeleteList: { guard: ListRequestGuardSchema, message: Schema.String },
  SetDrawDialogOpen: { open: Schema.Boolean },
  ConfirmedDrawList: {},
  SucceededDrawList: { guard: ListRequestGuardSchema, list: SecretSantaListSchema },
  FailedDrawList: { guard: ListRequestGuardSchema, message: Schema.String },
  RosterParticipantCreated: { participant: ParticipantSchema },
  RosterParticipantUpdated: { participant: ParticipantSchema },
  RosterParticipantDeleted: { participantId: Schema.String },
  RosterReportedLocked: {},
  RosterReportedMissing: {},
  DrawnRefreshRequested: {},
  DrawnRedrawStarted: {},
  DrawnRedrawFailed: {},
  DrawnListReplaced: { list: SecretSantaListSchema },
  CompletedRefreshList: { guard: ListRequestGuardSchema, list: SecretSantaListSchema },
  ReportedRefreshLocked: { guard: ListRequestGuardSchema },
  ReportedRefreshMissing: { guard: ListRequestGuardSchema },
  IgnoredRefreshFailure: { guard: ListRequestGuardSchema },
  LiveConnectionChanged: { status: LiveConnectionStatusSchema },
  LiveSnapshotReceived: { list: SecretSantaListSchema },
  LiveDeliveryUpdated: {
    listId: Schema.String,
    participantId: Schema.String,
    emailStatus: Schema.Literals(["sent", "failed"]),
    lastEmailSentAt: Schema.NullOr(Schema.String),
    lastEmailError: Schema.NullOr(Schema.String),
  },
  LiveParticipantRevealed: {
    listId: Schema.String,
    participantId: Schema.String,
    revealedAt: Schema.String,
  },
  LiveListUpdated: {
    listId: Schema.String,
    reason: Schema.String,
  },
  LiveReportedLocked: {},
  LiveReportedMissing: {},
});
type ListDetailMessage = typeof ListDetailMessage.Type;

function initEditFormFromList(list: SecretSantaList | null) {
  return EditListValidation.init({
    name: list?.name ?? "",
    exchangeDate: list?.exchangeDate ?? "",
    budget: list?.budget ?? "",
    description: list?.description ?? "",
  });
}

function mapLiveEventToMessage(event: ListLiveEvent): ListDetailMessage {
  switch (event._tag) {
    case "Connecting":
      return ListDetailMessage.LiveConnectionChanged({ status: "connecting" });
    case "Connected":
      return ListDetailMessage.LiveSnapshotReceived({ list: event.list });
    case "DeliveryUpdated":
      return ListDetailMessage.LiveDeliveryUpdated({
        listId: event.listId,
        participantId: event.participantId,
        emailStatus: event.emailStatus,
        lastEmailSentAt: event.lastEmailSentAt,
        lastEmailError: event.lastEmailError,
      });
    case "ParticipantRevealed":
      return ListDetailMessage.LiveParticipantRevealed({
        listId: event.listId,
        participantId: event.participantId,
        revealedAt: event.revealedAt,
      });
    case "ListUpdated":
      return ListDetailMessage.LiveListUpdated({
        listId: event.listId,
        reason: event.reason,
      });
    case "Reconnecting":
      return ListDetailMessage.LiveConnectionChanged({ status: "reconnecting" });
    case "Offline":
    case "Disconnected":
      return ListDetailMessage.LiveConnectionChanged({ status: "offline" });
    case "Locked":
      return ListDetailMessage.LiveReportedLocked();
    case "NotFound":
      return ListDetailMessage.LiveReportedMissing();
  }
}

function isCurrentGuard(
  model: { readonly requestSeq: number; readonly listId: string },
  guard: ListRequestGuard,
): boolean {
  return isMatchingListGuard(model.requestSeq, model.listId, guard);
}

function hasAssignmentRecipientsChanged(
  prev: SecretSantaList | null,
  next: SecretSantaList,
): boolean {
  if (prev === null || prev.status !== "drawn" || next.status !== "drawn") {
    return false;
  }
  const prevRecipients = new Map<string, string>();
  for (const participant of prev.participants) {
    if (participant.assignment !== null) {
      prevRecipients.set(participant.id, participant.assignment.recipientId);
    }
  }
  for (const participant of next.participants) {
    const prior = prevRecipients.get(participant.id);
    if (
      prior !== undefined &&
      participant.assignment !== null &&
      participant.assignment.recipientId !== prior
    ) {
      return true;
    }
  }
  return false;
}

export class ReadClipboardOrigin extends Command.Service<ReadClipboardOrigin>()(
  "routes/list-detail/ReadClipboardOrigin",
  {
    success: ListDetailMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const clipboard = yield* ClipboardService;
      return () =>
        clipboard.currentOrigin.pipe(
          Effect.map((origin) => ListDetailMessage.LoadedOrigin({ origin })),
        );
    }),
  );
}

class ClearCreatedQueryParam extends Command.Service<ClearCreatedQueryParam>()(
  "routes/list-detail/ClearCreatedQueryParam",
  {
    args: { listId: Schema.String },
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const router = yield* Router.Router;
      return ({ listId }) => router.replace(AppRoute.ListDetail({ params: { id: listId } }));
    }),
  );
}

class NavigateHome extends Command.Service<NavigateHome>()("routes/list-detail/NavigateHome") {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const router = yield* Router.Router;
      return () => router.push(AppRoute.Home());
    }),
  );
}

export class FetchListDetail extends Command.Service<FetchListDetail>()(
  "routes/list-detail/FetchListDetail",
  {
    args: { guard: ListRequestGuardSchema },
    success: ListDetailMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const recentLists = yield* RecentListsStorage;

      return ({ guard }) =>
        api.getList(guard.listId).pipe(
          Effect.flatMap((list) =>
            recentLists
              .upsert({ id: list.id, name: list.name })
              .pipe(
                Effect.as<ListDetailMessage>(ListDetailMessage.CompletedLoadList({ guard, list })),
              ),
          ),
          Effect.catch((err): Effect.Effect<ListDetailMessage> => {
            if (err._tag === "UnauthorizedError") {
              return Effect.succeed(ListDetailMessage.ReportedLocked({ guard }));
            }
            if (err._tag === "NotFoundError") {
              return recentLists
                .remove(guard.listId)
                .pipe(Effect.as(ListDetailMessage.ReportedNotFound({ guard })));
            }
            const failure = extractApiFormFailure(err, {
              fallbackMessage: "Unable to load this Secret Santa List.",
              rateLimitMessage: "Too many requests right now. Please wait a moment and try again.",
            });
            return Effect.succeed(
              ListDetailMessage.FailedLoadList({ guard, message: failure.message }),
            );
          }),
        );
    }),
  );
}

class CopyManageLink extends Command.Service<CopyManageLink>()(
  "routes/list-detail/CopyManageLink",
  {
    args: { guard: ListRequestGuardSchema, url: Schema.String },
    success: ListDetailMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const clipboard = yield* ClipboardService;
      const toaster = yield* Toaster;

      return ({ guard, url }) =>
        clipboard.writeText(url).pipe(
          Effect.tap((copied) =>
            toaster.add({
              id: "manage-link-copied",
              title: copied ? "Manage link copied" : "Could not copy automatically",
              description: copied
                ? "Save it somewhere handy along with your List Passphrase."
                : "Copy the URL shown in the callout box manually.",
              type: copied ? "success" : "warning",
            }),
          ),
          Effect.map((copied) => ListDetailMessage.CompletedCopyManageLink({ guard, copied })),
        );
    }),
  );
}

export class SaveEditList extends Command.Service<SaveEditList>()(
  "routes/list-detail/SaveEditList",
  {
    args: {
      guard: ListRequestGuardSchema,
      name: Schema.String,
      exchangeDate: Schema.String,
      budget: Schema.String,
      description: Schema.String,
    },
    success: ListDetailMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const recentLists = yield* RecentListsStorage;
      const toaster = yield* Toaster;

      return ({ guard, name, exchangeDate, budget, description }) =>
        api
          .updateList(guard.listId, {
            payload: {
              name: name.trim(),
              exchangeDate: trimToNull(exchangeDate),
              budget: trimToNull(budget),
              description: trimToNull(description),
            },
          })
          .pipe(
            Effect.flatMap((list) =>
              recentLists.upsert({ id: list.id, name: list.name }).pipe(
                Effect.tap(() =>
                  toaster.add({
                    id: `list-updated-${list.id}`,
                    title: "List details updated",
                    description: `Saved changes to ${list.name}.`,
                    type: "success",
                  }),
                ),
                Effect.as<ListDetailMessage>(ListDetailMessage.SucceededEditList({ guard, list })),
              ),
            ),
            Effect.catch((err): Effect.Effect<ListDetailMessage> => {
              if (err._tag === "UnauthorizedError") {
                return Effect.succeed(ListDetailMessage.ReportedLocked({ guard }));
              }
              if (err._tag === "NotFoundError") {
                return Effect.succeed(ListDetailMessage.ReportedNotFound({ guard }));
              }
              return Effect.succeed(
                ListDetailMessage.FailedEditList({
                  guard,
                  ...extractApiFormFailure(err, {
                    fallbackMessage: "Unable to save list changes.",
                  }),
                }),
              );
            }),
          );
    }),
  );
}

export class LockCurrentList extends Command.Service<LockCurrentList>()(
  "routes/list-detail/LockCurrentList",
  {
    args: { guard: ListRequestGuardSchema },
    success: ListDetailMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const toaster = yield* Toaster;

      return ({ guard }) =>
        api.lockList(guard.listId).pipe(
          Effect.tap(() =>
            toaster.add({
              id: `list-locked-${guard.listId}`,
              title: "List locked on this browser",
              description: "Enter your List Passphrase to unlock it again.",
              type: "info",
            }),
          ),
          Effect.as<ListDetailMessage>(ListDetailMessage.CompletedLockList({ guard })),
          Effect.catch((err): Effect.Effect<ListDetailMessage> => {
            const failure = extractApiFormFailure(err, {
              fallbackMessage: "Unable to lock this list right now. Please try again.",
              rateLimitMessage: "Too many requests right now. Please wait a moment and try again.",
            });
            return toaster
              .add({
                id: `list-lock-failed-${guard.listId}`,
                title: "Could not lock list",
                description: failure.message,
                type: "error",
              })
              .pipe(
                Effect.as(ListDetailMessage.FailedLockList({ guard, message: failure.message })),
              );
          }),
        );
    }),
  );
}

class DeleteCurrentList extends Command.Service<DeleteCurrentList>()(
  "routes/list-detail/DeleteCurrentList",
  {
    args: { guard: ListRequestGuardSchema, listName: Schema.String },
    success: ListDetailMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const recentLists = yield* RecentListsStorage;
      const toaster = yield* Toaster;

      return ({ guard, listName }) =>
        api.deleteList(guard.listId).pipe(
          Effect.flatMap(() =>
            recentLists.remove(guard.listId).pipe(
              Effect.tap(() =>
                toaster.add({
                  id: `list-deleted-${guard.listId}`,
                  title: "Secret Santa List deleted",
                  description: `${listName} and all its data have been permanently removed.`,
                  type: "info",
                }),
              ),
              Effect.as<ListDetailMessage>(ListDetailMessage.SucceededDeleteList({ guard })),
            ),
          ),
          Effect.catch((err): Effect.Effect<ListDetailMessage> => {
            if (err._tag === "UnauthorizedError") {
              return Effect.succeed(ListDetailMessage.ReportedLocked({ guard }));
            }
            if (err._tag === "NotFoundError") {
              return recentLists
                .remove(guard.listId)
                .pipe(Effect.as(ListDetailMessage.ReportedNotFound({ guard })));
            }
            const failure = extractApiFormFailure(err, {
              fallbackMessage: "Could not delete this Secret Santa List.",
            });
            return Effect.succeed(
              ListDetailMessage.FailedDeleteList({ guard, message: failure.message }),
            );
          }),
        );
    }),
  );
}

export class DrawSecretSantaList extends Command.Service<DrawSecretSantaList>()(
  "routes/list-detail/DrawSecretSantaList",
  {
    args: { guard: ListRequestGuardSchema },
    success: ListDetailMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const toaster = yield* Toaster;

      return ({ guard }) =>
        api.drawList(guard.listId).pipe(
          Effect.tap((list) =>
            toaster.add({
              id: `list-drawn-${list.id}`,
              title: "Secret Santa draw complete!",
              description: `Invite emails are on their way to all ${list.participants.length} Participants.`,
              type: "success",
            }),
          ),
          Effect.map((list) => ListDetailMessage.SucceededDrawList({ guard, list })),
          Effect.catch((err): Effect.Effect<ListDetailMessage> => {
            if (err._tag === "UnauthorizedError") {
              return Effect.succeed(ListDetailMessage.ReportedLocked({ guard }));
            }
            if (err._tag === "NotFoundError") {
              return Effect.succeed(ListDetailMessage.ReportedNotFound({ guard }));
            }
            const failure = extractApiFormFailure(err, {
              fallbackMessage: "Could not complete the Secret Santa draw. Please try again.",
              rateLimitMessage: "Too many requests right now. Wait a moment and try again.",
            });
            return Effect.succeed(
              ListDetailMessage.FailedDrawList({ guard, message: failure.message }),
            );
          }),
        );
    }),
  );
}

export class RefreshListSnapshot extends Command.Service<RefreshListSnapshot>()(
  "routes/list-detail/RefreshListSnapshot",
  {
    args: { guard: ListRequestGuardSchema },
    success: ListDetailMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;

      return ({ guard }) =>
        api.getList(guard.listId).pipe(
          Effect.map((list) => ListDetailMessage.CompletedRefreshList({ guard, list })),
          Effect.catch((err): Effect.Effect<ListDetailMessage> => {
            if (err._tag === "UnauthorizedError") {
              return Effect.succeed(ListDetailMessage.ReportedLocked({ guard }));
            }
            if (err._tag === "NotFoundError") {
              return Effect.succeed(ListDetailMessage.ReportedNotFound({ guard }));
            }
            return Effect.succeed(ListDetailMessage.IgnoredRefreshFailure({ guard }));
          }),
        );
    }),
  );
}

const ListDetailCommandsLayer = Layer.mergeAll(
  ReadClipboardOrigin.layer,
  ClearCreatedQueryParam.layer,
  NavigateHome.layer,
  FetchListDetail.layer,
  RefreshListSnapshot.layer,
  CopyManageLink.layer,
  SaveEditList.layer,
  LockCurrentList.layer,
  DeleteCurrentList.layer,
  DrawSecretSantaList.layer,
);

function resetUnlockedState(nextSeq: number) {
  return {
    requestSeq: nextSeq,
    refreshSeq: nextSeq,
    list: null as SecretSantaList | null,
    loadError: Option.none<string>(),
    actionError: Option.none<string>(),
    showCreatedBanner: false,
    copiedManageLink: false,
    editDialogOpen: false,
    editForm: initEditFormFromList(null),
    editSubmitting: false,
    editError: Option.none<string>(),
    locking: false,
    deleteDialogOpen: false,
    deleting: false,
    deleteError: Option.none<string>(),
    drawDialogOpen: false,
    drawing: false,
    drawError: Option.none<string>(),
    focusDrawnHeading: false,
    resetFeedback: Option.none<string>(),
    drawEpoch: 1,
    pendingSelfRedrawSse: 0,
    refreshInFlight: false,
    liveEventDuringRefresh: false,
    liveStatus: "idle" as const,
  };
}

function buildInitialModel(id: string, created: boolean, seq: number, origin: string) {
  return {
    listId: id,
    origin,
    status: "loading" as const,
    ...resetUnlockedState(seq),
    showCreatedBanner: created,
  };
}

export const ListDetailRoutePageNoDeps = Html.component({
  name: "ListDetailRoutePage",
  props: ListDetailProps,
  model: Schema.Struct({
    listId: Schema.String,
    requestSeq: Schema.Number,
    refreshSeq: Schema.Number,
    origin: Schema.String,
    status: WorkspaceStatusSchema,
    list: Schema.NullOr(SecretSantaListSchema),
    loadError: Schema.Option(Schema.String),
    actionError: Schema.Option(Schema.String),
    showCreatedBanner: Schema.Boolean,
    copiedManageLink: Schema.Boolean,
    editDialogOpen: Schema.Boolean,
    editForm: EditListValidation.State,
    editSubmitting: Schema.Boolean,
    editError: Schema.Option(Schema.String),
    locking: Schema.Boolean,
    deleteDialogOpen: Schema.Boolean,
    deleting: Schema.Boolean,
    deleteError: Schema.Option(Schema.String),
    drawDialogOpen: Schema.Boolean,
    drawing: Schema.Boolean,
    drawError: Schema.Option(Schema.String),
    focusDrawnHeading: Schema.Boolean,
    resetFeedback: Schema.Option(Schema.String),
    drawEpoch: Schema.Number,
    pendingSelfRedrawSse: Schema.Number,
    refreshInFlight: Schema.Boolean,
    liveEventDuringRefresh: Schema.Boolean,
    liveStatus: LiveConnectionStatusSchema,
  }),
  message: ListDetailMessage,
}).make({
  init: ($) =>
    $.set(buildInitialModel($.props.id, $.props.created, 1, "")).run(
      ReadClipboardOrigin.make(),
      FetchListDetail.make({ guard: { seq: 1, listId: $.props.id } }),
    ),
  update: {
    LoadedOrigin: ($, { origin }) => $.evolve({ origin }),
    CompletedLoadList: ($, { guard, list }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      const next = $.evolve({
        status: "unlocked",
        list,
        loadError: Option.none(),
        actionError: Option.none(),
        editForm: initEditFormFromList(list),
      });
      // Strip `?created=1` once shown so refreshing or bookmarking never resurrects the one-time banner.
      return $.model.showCreatedBanner
        ? next.run(ClearCreatedQueryParam.make({ listId: guard.listId }))
        : next;
    },
    ReportedLocked: ($, { guard }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      return $.evolve({
        status: "locked",
        ...resetUnlockedState($.model.requestSeq + 1),
      });
    },
    ReportedNotFound: ($, { guard }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      return $.evolve({
        status: "not_found",
        ...resetUnlockedState($.model.requestSeq + 1),
      });
    },
    FailedLoadList: ($, { guard, message }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      return $.evolve({
        status: "error",
        list: null,
        loadError: Option.some(message),
      });
    },
    ClickedRetryLoad: ($) => {
      const nextSeq = $.model.requestSeq + 1;
      return $.evolve({
        status: "loading",
        requestSeq: nextSeq,
        loadError: Option.none(),
      }).run(FetchListDetail.make({ guard: { seq: nextSeq, listId: $.model.listId } }));
    },
    GateUnlocked: ($, { list }) => {
      const next = $.evolve({
        status: "unlocked",
        requestSeq: $.model.requestSeq + 1,
        list,
        loadError: Option.none(),
        actionError: Option.none(),
        editForm: initEditFormFromList(list),
      });
      return $.model.showCreatedBanner
        ? next.run(ClearCreatedQueryParam.make({ listId: $.model.listId }))
        : next;
    },
    GateReportedMissing: ($) =>
      $.evolve({
        status: "not_found",
        ...resetUnlockedState($.model.requestSeq + 1),
      }),
    DismissedCreatedBanner: ($) => $.evolve({ showCreatedBanner: false }),
    DismissedResetFeedback: ($) => $.evolve({ resetFeedback: Option.none() }),
    ClickedCopyManageLink: ($) => {
      const path = AppRoute.ListDetail.href({ params: { id: $.model.listId } });
      const url = $.model.origin ? `${$.model.origin}${path}` : path;
      return $.run(
        CopyManageLink.make({
          guard: { seq: $.model.requestSeq, listId: $.model.listId },
          url,
        }),
      );
    },
    CompletedCopyManageLink: ($, { guard, copied }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      return $.evolve({ copiedManageLink: copied });
    },
    SetEditDialogOpen: ($, { open }) => {
      if (!open && $.model.editSubmitting) {
        return $.model;
      }
      return $.evolve({
        editDialogOpen: open,
        editError: Option.none(),
        ...(open ? { editForm: initEditFormFromList($.model.list) } : {}),
      });
    },
    ChangedEditName: ($, { value }) =>
      $.evolve({
        editForm: EditListValidation.change("name", value),
        editError: Option.none(),
      }),
    BlurredEditName: ($) => $.evolve({ editForm: EditListValidation.blur("name") }),
    ChangedEditExchangeDate: ($, { value }) =>
      $.evolve({
        editForm: EditListValidation.change("exchangeDate", value),
        editError: Option.none(),
      }),
    BlurredEditExchangeDate: ($) => $.evolve({ editForm: EditListValidation.blur("exchangeDate") }),
    ChangedEditBudget: ($, { value }) =>
      $.evolve({
        editForm: EditListValidation.change("budget", value),
        editError: Option.none(),
      }),
    BlurredEditBudget: ($) => $.evolve({ editForm: EditListValidation.blur("budget") }),
    ChangedEditDescription: ($, { value }) =>
      $.evolve({
        editForm: EditListValidation.change("description", value),
        editError: Option.none(),
      }),
    BlurredEditDescription: ($) => $.evolve({ editForm: EditListValidation.blur("description") }),
    SubmittedEditList: ($) => {
      if ($.model.editSubmitting || $.model.list === null) {
        return $.model;
      }
      const nextForm = EditListValidation.submit($.model.editForm);
      const validated = EditListValidation.validate(nextForm);
      return Option.match(validated.value, {
        onNone: () =>
          $.evolve({ editForm: nextForm }).run(FormFocusInvalid.make({ ref: EditListFormRef })),
        onSome: (values) =>
          $.evolve({
            editForm: nextForm,
            editSubmitting: true,
            editError: Option.none(),
          }).run(
            SaveEditList.make({
              guard: { seq: $.model.requestSeq, listId: $.model.listId },
              ...values,
            }),
          ),
      });
    },
    SucceededEditList: ($, { guard, list }) => {
      if (!isCurrentGuard($.model, guard) || $.model.status !== "unlocked") {
        return $.model;
      }
      return $.evolve({
        list,
        refreshSeq: $.model.refreshSeq + 1,
        editDialogOpen: false,
        editSubmitting: false,
        editError: Option.none(),
        editForm: initEditFormFromList(list),
      });
    },
    FailedEditList: ($, { guard, status, message, issues }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      const applied = applyApiFormError(EditListValidation, $.model.editForm, {
        _tag: status === 422 ? "ValidationError" : "ApiError",
        status,
        message,
        issues,
      });
      return $.evolve({
        editSubmitting: false,
        editForm: applied.state,
        editError: applied.formError,
      }).run(FormFocusInvalid.make({ ref: EditListFormRef }));
    },
    ClickedLockList: ($) => {
      if ($.model.locking) {
        return $.model;
      }
      const nextSeq = $.model.requestSeq + 1;
      return $.evolve({
        locking: true,
        requestSeq: nextSeq,
        actionError: Option.none(),
      }).run(LockCurrentList.make({ guard: { seq: nextSeq, listId: $.model.listId } }));
    },
    CompletedLockList: ($, { guard }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      return $.evolve({
        status: "locked",
        ...resetUnlockedState($.model.requestSeq + 1),
      });
    },
    FailedLockList: ($, { guard, message }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      return $.evolve({
        locking: false,
        actionError: Option.some(message),
      });
    },
    SetDeleteDialogOpen: ($, { open }) => {
      if (!open && $.model.deleting) {
        return $.model;
      }
      return $.evolve({
        deleteDialogOpen: open,
        deleteError: Option.none(),
      });
    },
    ConfirmedDeleteList: ($) => {
      if ($.model.deleting || $.model.list === null) {
        return $.model;
      }
      const nextSeq = $.model.requestSeq + 1;
      return $.evolve({
        deleting: true,
        requestSeq: nextSeq,
        deleteError: Option.none(),
      }).run(
        DeleteCurrentList.make({
          guard: { seq: nextSeq, listId: $.model.listId },
          listName: $.model.list.name,
        }),
      );
    },
    SucceededDeleteList: ($, { guard }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      return $.evolve({ deleting: false, deleteDialogOpen: false }).run(NavigateHome.make());
    },
    FailedDeleteList: ($, { guard, message }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      return $.evolve({
        deleting: false,
        deleteError: Option.some(message),
      });
    },
    SetDrawDialogOpen: ($, { open }) => {
      if (!open && $.model.drawing) {
        return $.model;
      }
      return $.evolve({
        drawDialogOpen: open,
        drawError: Option.none(),
      });
    },
    ConfirmedDrawList: ($) => {
      if ($.model.drawing || $.model.list === null || $.model.list.status !== "draft") {
        return $.model;
      }
      const nextSeq = $.model.requestSeq + 1;
      return $.evolve({
        drawing: true,
        requestSeq: nextSeq,
        drawError: Option.none(),
      }).run(
        DrawSecretSantaList.make({
          guard: { seq: nextSeq, listId: $.model.listId },
        }),
      );
    },
    SucceededDrawList: ($, { guard, list }) => {
      if (!isCurrentGuard($.model, guard) || $.model.status !== "unlocked") {
        return $.model;
      }
      return $.evolve({
        list,
        refreshSeq: $.model.refreshSeq + 1,
        refreshInFlight: false,
        liveEventDuringRefresh: false,
        drawing: false,
        drawDialogOpen: false,
        drawError: Option.none(),
        resetFeedback: Option.none(),
        focusDrawnHeading: true,
      });
    },
    FailedDrawList: ($, { guard, message }) => {
      if (!isCurrentGuard($.model, guard)) {
        return $.model;
      }
      return $.evolve({
        drawing: false,
        drawError: Option.some(message),
      });
    },
    DrawnRefreshRequested: ($) => {
      const nextRefreshSeq = $.model.refreshSeq + 1;
      return $.evolve({
        refreshSeq: nextRefreshSeq,
        refreshInFlight: true,
        liveEventDuringRefresh: false,
      }).run(RefreshListSnapshot.make({ guard: { seq: nextRefreshSeq, listId: $.model.listId } }));
    },
    DrawnRedrawStarted: ($) => $.evolve({ pendingSelfRedrawSse: $.model.pendingSelfRedrawSse + 1 }),
    DrawnRedrawFailed: ($) =>
      $.evolve({
        pendingSelfRedrawSse: Math.max(0, $.model.pendingSelfRedrawSse - 1),
      }),
    DrawnListReplaced: ($, { list }) => {
      if ($.model.status !== "unlocked" || list.id !== $.model.listId) {
        return $.model;
      }
      const transitionedToDraft = $.model.list?.status === "drawn" && list.status === "draft";
      const next = $.evolve({
        list,
        refreshSeq: $.model.refreshSeq + 1,
        refreshInFlight: false,
        liveEventDuringRefresh: false,
        editForm: initEditFormFromList(list),
        focusDrawnHeading: false,
        ...(transitionedToDraft
          ? {
              resetFeedback: Option.some(
                "Secret Santa List reset to Draft. All prior Assignments and Reveal Links were revoked—edit your roster and draw again whenever you’re ready.",
              ),
            }
          : {}),
      });
      return transitionedToDraft ? next.run(FocusElementRef.make({ ref: DraftHeadingRef })) : next;
    },
    LiveConnectionChanged: ($, { status }) => {
      if ($.model.status !== "unlocked") {
        return $.model;
      }
      return $.evolve({ liveStatus: status });
    },
    LiveSnapshotReceived: ($, { list }) => {
      if ($.model.status !== "unlocked" || list.id !== $.model.listId) {
        return $.model;
      }
      const shouldResetSpoilerShield =
        $.model.pendingSelfRedrawSse === 0 && hasAssignmentRecipientsChanged($.model.list, list);
      return $.evolve({
        list,
        refreshSeq: $.model.refreshSeq + 1,
        refreshInFlight: false,
        liveEventDuringRefresh: false,
        liveStatus: "live",
        ...(shouldResetSpoilerShield ? { drawEpoch: $.model.drawEpoch + 1 } : {}),
      });
    },
    LiveDeliveryUpdated: (
      $,
      { listId, participantId, emailStatus, lastEmailSentAt, lastEmailError },
    ) => {
      if ($.model.status !== "unlocked" || $.model.list === null || $.model.list.id !== listId) {
        return $.model;
      }
      const hasParticipant = $.model.list.participants.some((p) => p.id === participantId);
      const patchedList = {
        ...$.model.list,
        participants: $.model.list.participants.map((p) =>
          p.id === participantId && p.assignment !== null
            ? {
                ...p,
                assignment: {
                  ...p.assignment,
                  emailStatus,
                  lastEmailSentAt,
                  lastEmailError,
                },
              }
            : p,
        ),
      };
      if (!hasParticipant && !$.model.refreshInFlight) {
        const nextRefreshSeq = $.model.refreshSeq + 1;
        return $.evolve({
          liveStatus: "live",
          refreshSeq: nextRefreshSeq,
          refreshInFlight: true,
          liveEventDuringRefresh: false,
          list: patchedList,
        }).run(RefreshListSnapshot.make({ guard: { seq: nextRefreshSeq, listId } }));
      }
      return $.evolve({
        liveStatus: "live",
        ...($.model.refreshInFlight ? { liveEventDuringRefresh: true } : {}),
        list: patchedList,
      });
    },
    LiveParticipantRevealed: ($, { listId, participantId, revealedAt }) => {
      if ($.model.status !== "unlocked" || $.model.list === null || $.model.list.id !== listId) {
        return $.model;
      }
      const hasParticipant = $.model.list.participants.some((p) => p.id === participantId);
      const patchedList = {
        ...$.model.list,
        participants: $.model.list.participants.map((p) =>
          p.id === participantId && p.assignment !== null
            ? {
                ...p,
                assignment: {
                  ...p.assignment,
                  revealedAt,
                },
              }
            : p,
        ),
      };
      if (!hasParticipant && !$.model.refreshInFlight) {
        const nextRefreshSeq = $.model.refreshSeq + 1;
        return $.evolve({
          liveStatus: "live",
          refreshSeq: nextRefreshSeq,
          refreshInFlight: true,
          liveEventDuringRefresh: false,
          list: patchedList,
        }).run(RefreshListSnapshot.make({ guard: { seq: nextRefreshSeq, listId } }));
      }
      return $.evolve({
        liveStatus: "live",
        ...($.model.refreshInFlight ? { liveEventDuringRefresh: true } : {}),
        list: patchedList,
      });
    },
    LiveListUpdated: ($, { listId, reason }) => {
      if ($.model.status !== "unlocked" || $.model.listId !== listId) {
        return $.model;
      }
      if (reason === "list_deleted") {
        // Ignore self-triggered delete broadcast so DeleteCurrentList finishes navigating Home.
        if ($.model.deleting) {
          return $.model;
        }
        return $.evolve({
          status: "not_found",
          ...resetUnlockedState($.model.requestSeq + 1),
        });
      }
      if (reason === "redraw" && $.model.pendingSelfRedrawSse > 0) {
        // Suppress self-triggered redraw remount so DrawnAssignmentsSection keeps its
        // in-flight command / confirmation banner and resets Spoiler Shield in place.
        return $.evolve({
          liveStatus: "live",
          pendingSelfRedrawSse: $.model.pendingSelfRedrawSse - 1,
        });
      }
      const nextRefreshSeq = $.model.refreshSeq + 1;
      return $.evolve({
        liveStatus: "live",
        refreshSeq: nextRefreshSeq,
        refreshInFlight: true,
        liveEventDuringRefresh: false,
        ...(reason === "redraw" ? { drawEpoch: $.model.drawEpoch + 1 } : {}),
      }).run(RefreshListSnapshot.make({ guard: { seq: nextRefreshSeq, listId } }));
    },
    LiveReportedLocked: ($) =>
      $.evolve({
        status: "locked",
        ...resetUnlockedState($.model.requestSeq + 1),
      }),
    LiveReportedMissing: ($) =>
      $.evolve({
        status: "not_found",
        ...resetUnlockedState($.model.requestSeq + 1),
      }),
    CompletedRefreshList: ($, { guard, list }) => {
      if (
        !isMatchingListGuard($.model.refreshSeq, $.model.listId, guard) ||
        $.model.status !== "unlocked"
      ) {
        return $.model;
      }
      if ($.model.liveEventDuringRefresh) {
        const nextRefreshSeq = $.model.refreshSeq + 1;
        return $.evolve({
          list,
          refreshSeq: nextRefreshSeq,
          refreshInFlight: true,
          liveEventDuringRefresh: false,
        }).run(
          RefreshListSnapshot.make({ guard: { seq: nextRefreshSeq, listId: $.model.listId } }),
        );
      }
      return $.evolve({
        list,
        refreshInFlight: false,
        liveEventDuringRefresh: false,
      });
    },
    ReportedRefreshLocked: ($, { guard }) => {
      if (!isMatchingListGuard($.model.refreshSeq, $.model.listId, guard)) {
        return $.model;
      }
      return $.evolve({
        status: "locked",
        ...resetUnlockedState($.model.requestSeq + 1),
      });
    },
    ReportedRefreshMissing: ($, { guard }) => {
      if (!isMatchingListGuard($.model.refreshSeq, $.model.listId, guard)) {
        return $.model;
      }
      return $.evolve({
        status: "not_found",
        ...resetUnlockedState($.model.requestSeq + 1),
      });
    },
    IgnoredRefreshFailure: ($, { guard }) =>
      isMatchingListGuard($.model.refreshSeq, $.model.listId, guard)
        ? $.evolve({ refreshInFlight: false, liveEventDuringRefresh: false })
        : $.model,
    RosterParticipantCreated: ($, { participant }) => {
      if ($.model.list === null || participant.listId !== $.model.list.id) {
        return $.model;
      }
      return $.evolve({
        refreshSeq: $.model.refreshSeq + 1,
        list: {
          ...$.model.list,
          participants: [...$.model.list.participants, participant],
        },
      });
    },
    RosterParticipantUpdated: ($, { participant }) => {
      if ($.model.list === null || participant.listId !== $.model.list.id) {
        return $.model;
      }
      return $.evolve({
        refreshSeq: $.model.refreshSeq + 1,
        list: {
          ...$.model.list,
          participants: $.model.list.participants.map((existing) =>
            existing.id === participant.id ? participant : existing,
          ),
        },
      });
    },
    RosterParticipantDeleted: ($, { participantId }) => {
      if ($.model.list === null) {
        return $.model;
      }
      return $.evolve({
        refreshSeq: $.model.refreshSeq + 1,
        list: {
          ...$.model.list,
          participants: $.model.list.participants.filter(
            (existing) => existing.id !== participantId,
          ),
        },
      });
    },
    RosterReportedLocked: ($) =>
      $.evolve({
        status: "locked",
        ...resetUnlockedState($.model.requestSeq + 1),
      }),
    RosterReportedMissing: ($) =>
      $.evolve({
        status: "not_found",
        ...resetUnlockedState($.model.requestSeq + 1),
      }),
  },
  subscriptions: ({ model }) => [
    model.status === "unlocked" &&
      model.list !== null &&
      Subscription.make("listLive", model.listId, (listId) =>
        Stream.unwrap(
          Effect.map(ListLiveStream, (live) =>
            live.subscribe(listId).pipe(Stream.map(mapLiveEventToMessage)),
          ),
        ),
      ),
  ],
  head: ({ model }) => [
    Head.title(
      model.status === "unlocked" && model.list !== null
        ? model.list.name
        : model.status === "not_found"
          ? "List Not Found"
          : "Secret Santa List",
    ),
  ],
  view: (h, model) => {
    const managePath = AppRoute.ListDetail.href({ params: { id: model.listId } });
    const manageUrl = model.origin ? `${model.origin}${managePath}` : managePath;
    const validatedEdit = EditListValidation.validate(model.editForm);

    const renderBody = () => {
      switch (model.status) {
        case "loading":
          return View.toNode(RoutePendingView(h));

        case "locked":
          return View.toNode(
            PassphraseUnlockGate(h, {
              key: `unlock-gate-${model.listId}`,
              props: { listId: model.listId },
              onEmit: (event) =>
                PassphraseUnlockGateEvents.match(event, {
                  Unlocked: ({ list }) => ListDetailMessage.GateUnlocked({ list }),
                  ListMissing: () => ListDetailMessage.GateReportedMissing(),
                }),
            }),
          );

        case "not_found":
          return View.toNode(
            h.section
              .class("mx-auto flex max-w-xl flex-col items-center justify-center py-10 text-center")
              .children(
                h.div
                  .class(
                    "w-full rounded-2xl border border-outline-variant/50 bg-card p-8 text-card-foreground shadow-tactile space-y-6",
                  )
                  .children(
                    h.div.class("mx-auto flex justify-center").children(
                      SnowmanHelperIllustration(h, {
                        className: "w-36",
                        label: "Friendly snowman holding a glowing lantern",
                      }),
                    ),
                    h.div
                      .class("space-y-2")
                      .children(
                        h.h1
                          .class("font-display text-headline-lg text-foreground text-balance")
                          .children("List Not Found"),
                        h.p
                          .class("text-body-md text-on-surface-variant text-pretty")
                          .children(
                            "We couldn’t find a Secret Santa List with this link. It may have been deleted by the Organizer or contain a typo.",
                          ),
                      ),
                    h.p
                      .attr("translate", "no")
                      .class(
                        "mx-auto inline-flex max-w-full items-center rounded-xl bg-surface-container px-3 py-1.5 font-mono text-xs text-on-surface-variant truncate",
                      )
                      .children(model.listId),
                    h.div.class("flex flex-wrap items-center justify-center gap-3 pt-1").children(
                      h.a
                        .attr("href", AppRoute.Home.href())
                        .class(cn(buttonVariants({ variant: "default" })))
                        .children(Icon(h, Home, { className: "size-4" }), "Create or Open a List"),
                    ),
                  ),
              ),
          );

        case "error":
          return View.toNode(
            h.section
              .attr("role", "alert")
              .class("mx-auto flex max-w-xl flex-col items-center justify-center py-12 text-center")
              .children(
                h.div.class(cardClass("w-full p-8 space-y-5")).children(
                  h.h1
                    .class("font-display text-headline-md text-foreground")
                    .children("Could Not Load Secret Santa List"),
                  h.p
                    .class("text-body-md text-on-surface-variant")
                    .children(
                      Option.getOrElse(
                        model.loadError,
                        () => "Something interrupted loading your list. Try again in a moment.",
                      ),
                    ),
                  h.div.class("flex flex-wrap items-center justify-center gap-3").children(
                    Button(h, { variant: "default" })
                      .on("click", ListDetailMessage.ClickedRetryLoad())
                      .children(Icon(h, RefreshCw, { className: "size-4" }), "Try Again"),
                    h.a
                      .attr("href", AppRoute.Home.href())
                      .class(cn(buttonVariants({ variant: "outline" })))
                      .children("Back to North Pole"),
                  ),
                ),
              ),
          );

        case "unlocked": {
          const list = model.list;
          if (list === null) {
            return View.toNode(RoutePendingView(h));
          }

          return View.toNode(
            h.div.class("space-y-8").children(
              FormErrorBanner(h, { error: model.actionError }),

              // One-time "Copy Manage Link" Callout Banner
              model.showCreatedBanner
                ? h.section
                    .attr("data-testid", "manage-link-banner")
                    .attr("aria-label", "Save your private manage link")
                    .class(
                      "rounded-2xl border border-tertiary/40 bg-tertiary-container p-5 text-on-tertiary-container shadow-xs space-y-3",
                    )
                    .children(
                      h.div.class("flex items-start justify-between gap-4").children(
                        h.div
                          .class("space-y-1 min-w-0")
                          .children(
                            h.h2
                              .class("font-display text-title-md text-on-tertiary-container")
                              .children("Bookmark Your Private Manage Link"),
                            h.p
                              .class("text-body-sm text-on-tertiary-container/90 text-pretty")
                              .children(
                                "Your Secret Santa List is unlocked! Copy or bookmark this URL so you can return later with your List Passphrase.",
                              ),
                          ),
                        h.button
                          .attr("type", "button")
                          .attr("aria-label", "Dismiss manage link reminder")
                          .on("click", ListDetailMessage.DismissedCreatedBanner())
                          .class(
                            "inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-on-tertiary-container/80 transition-colors hover:bg-surface-container-lowest/20 hover:text-on-tertiary-container focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35 cursor-pointer",
                          )
                          .children(Icon(h, X, { className: "size-4" })),
                      ),
                      h.div.class("flex flex-col gap-2.5 sm:flex-row sm:items-center").children(
                        h.code
                          .attr("translate", "no")
                          .class(
                            "flex-1 truncate rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3.5 py-2 font-mono text-xs text-foreground",
                          )
                          .children(manageUrl),
                        Button(h, { variant: "default", size: "sm", className: "shrink-0" })
                          .on("click", ListDetailMessage.ClickedCopyManageLink())
                          .children(
                            Icon(h, model.copiedManageLink ? Check : Copy, { className: "size-4" }),
                            model.copiedManageLink ? "Manage Link Copied" : "Copy Manage Link",
                          ),
                      ),
                    )
                : undefined,

              // List Workspace Header Card
              h.section.class(cardClass("p-6 sm:p-8 space-y-6")).children(
                h.div
                  .class("flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between")
                  .children(
                    h.div.class("space-y-3 min-w-0").children(
                      h.div.class("flex flex-wrap items-center gap-3").children(
                        h.h1
                          .class(
                            "font-display text-headline-lg text-foreground text-balance break-words",
                          )
                          .children(list.name),
                        Badge(h, {
                          variant: list.status === "drawn" ? "secondary" : "tertiary",
                        }).children(list.status === "drawn" ? "Drawn" : "Draft"),
                        model.liveStatus === "live"
                          ? h.span
                              .attr("data-testid", "live-status-pill")
                              .attr("role", "status")
                              .class(
                                "inline-flex items-center gap-1.5 rounded-full bg-info-container px-2.5 py-0.5 text-label-sm font-semibold text-on-info-container",
                              )
                              .children(
                                h.span
                                  .attr("aria-hidden", "true")
                                  .class(
                                    "size-2 rounded-full bg-info animate-pulse motion-reduce:animate-none",
                                  ),
                                "Live",
                              )
                          : model.liveStatus === "reconnecting"
                            ? Badge(h, { variant: "tertiary" })
                                .attr("data-testid", "live-status-pill")
                                .attr("role", "status")
                                .children("Reconnecting…")
                            : model.liveStatus === "offline"
                              ? Badge(h, { variant: "outline" })
                                  .attr("data-testid", "live-status-pill")
                                  .attr("role", "status")
                                  .children("Offline")
                              : undefined,
                      ),
                      h.div
                        .class(
                          "flex flex-wrap items-center gap-x-5 gap-y-2 text-body-sm text-on-surface-variant",
                        )
                        .children(
                          list.exchangeDate !== null
                            ? h.span
                                .class("inline-flex items-center gap-1.5")
                                .children(
                                  Icon(h, Calendar, { className: "size-4 text-primary" }),
                                  `Exchange Date: ${formatUtcDate(list.exchangeDate)}`,
                                )
                            : undefined,
                          list.budget !== null
                            ? h.span
                                .class("inline-flex items-center gap-1.5")
                                .children(
                                  Icon(h, Tag, { className: "size-4 text-secondary" }),
                                  `Budget: ${list.budget}`,
                                )
                            : undefined,
                          h.span
                            .attr("translate", "no")
                            .class("inline-flex items-center gap-1.5 font-mono text-xs")
                            .children(`ID: ${list.id}`),
                        ),
                    ),

                    // Action Bar: Copy Link, Edit Details, Lock List, Delete List
                    h.div.class("flex flex-wrap items-center gap-2.5 min-w-0 max-w-full").children(
                      Button(h, { variant: "outline", size: "sm" })
                        .on("click", ListDetailMessage.ClickedCopyManageLink())
                        .children(
                          Icon(h, model.copiedManageLink ? Check : Copy, { className: "size-4" }),
                          model.copiedManageLink ? "Copied" : "Copy Manage Link",
                        ),

                      // Edit List Details Dialog
                      Dialog(h, {
                        key: `edit-list-dialog-${list.id}`,
                        props: { open: model.editDialogOpen },
                        onEmit: {
                          RequestedOpen: () => ListDetailMessage.SetEditDialogOpen({ open: true }),
                          RequestedClose: () =>
                            ListDetailMessage.SetEditDialogOpen({ open: false }),
                          Settled: () => undefined,
                        },
                        view: (dialog) =>
                          h.div.class("inline-flex").children(
                            Button(h, {
                              element: dialog.trigger(h.button),
                              variant: "outline",
                              size: "sm",
                            }).children(Icon(h, Pencil, { className: "size-4" }), "Edit Details"),
                            dialog.portal(h.div.class(dialogPortalClass()))?.children(
                              dialog.backdrop(h.div.class(dialogBackdropClass())),
                              dialog.viewport(h.div.class(dialogViewportClass())).children(
                                dialog.popup(h.div.class(dialogPopupClass())).children(
                                  dialog
                                    .title(h.h2.class(dialogTitleClass()))
                                    .children("Edit Secret Santa List Details"),
                                  dialog
                                    .description(h.p.class(dialogDescriptionClass()))
                                    .children(
                                      "Update your exchange name, date, budget, or holiday note anytime.",
                                    ),
                                  Form(h, {
                                    onEmit: () => ListDetailMessage.SubmittedEditList(),
                                    view: (form) =>
                                      form
                                        .root(h.form.ref(EditListFormRef).class("space-y-4"))
                                        .children(
                                          FormErrorBanner(h, { error: model.editError }),
                                          TextField(h, {
                                            key: "edit-list-name",
                                            label: "List Name",
                                            name: "name",
                                            placeholder: "Family Christmas 2026…",
                                            autoComplete: "off",
                                            field: validatedEdit.fields.name,
                                            disabled: model.editSubmitting,
                                            onUpdate: (value) =>
                                              ListDetailMessage.ChangedEditName({ value }),
                                            onBlur: ListDetailMessage.BlurredEditName(),
                                          }),
                                          h.div.class("grid gap-4 sm:grid-cols-2").children(
                                            TextField(h, {
                                              key: "edit-list-date",
                                              label: "Exchange Date (optional)",
                                              name: "exchangeDate",
                                              type: "date",
                                              field: validatedEdit.fields.exchangeDate,
                                              disabled: model.editSubmitting,
                                              onUpdate: (value) =>
                                                ListDetailMessage.ChangedEditExchangeDate({
                                                  value,
                                                }),
                                              onBlur: ListDetailMessage.BlurredEditExchangeDate(),
                                            }),
                                            TextField(h, {
                                              key: "edit-list-budget",
                                              label: "Budget (optional)",
                                              name: "budget",
                                              placeholder: "$40 per gift…",
                                              autoComplete: "off",
                                              field: validatedEdit.fields.budget,
                                              disabled: model.editSubmitting,
                                              onUpdate: (value) =>
                                                ListDetailMessage.ChangedEditBudget({ value }),
                                              onBlur: ListDetailMessage.BlurredEditBudget(),
                                            }),
                                          ),
                                          TextareaField(h, {
                                            key: "edit-list-description",
                                            label: "Holiday Message (optional)",
                                            name: "description",
                                            rows: 3,
                                            placeholder:
                                              "Wrap your gifts before Christmas Eve dinner…",
                                            field: validatedEdit.fields.description,
                                            disabled: model.editSubmitting,
                                            onUpdate: (value) =>
                                              ListDetailMessage.ChangedEditDescription({ value }),
                                            onBlur: ListDetailMessage.BlurredEditDescription(),
                                          }),
                                          h.div.class(dialogFooterClass()).children(
                                            Button(h, {
                                              element: dialog.close(h.button),
                                              variant: "outline",
                                              props: { disabled: model.editSubmitting },
                                            }).children("Cancel"),
                                            SubmitButton(h, {
                                              label: "Save Changes",
                                              submittingLabel: "Saving…",
                                              submitting: model.editSubmitting,
                                            }),
                                          ),
                                        ),
                                  }),
                                ),
                              ),
                            ),
                          ),
                      }),

                      // Lock List Button
                      Button(h, {
                        variant: "secondary",
                        size: "sm",
                        props: { disabled: model.locking },
                      })
                        .on("click", ListDetailMessage.ClickedLockList())
                        .children(
                          model.locking
                            ? Spinner(h, { className: "size-4" })
                            : Icon(h, Lock, { className: "size-4" }),
                          model.locking ? "Locking…" : "Lock List",
                        ),

                      // Delete List AlertDialog
                      AlertDialog(h, {
                        key: `delete-list-dialog-${list.id}`,
                        props: { open: model.deleteDialogOpen },
                        onEmit: {
                          RequestedOpen: () =>
                            ListDetailMessage.SetDeleteDialogOpen({ open: true }),
                          RequestedClose: () =>
                            ListDetailMessage.SetDeleteDialogOpen({ open: false }),
                          Settled: () => undefined,
                        },
                        view: (dialog) =>
                          h.div.class("inline-flex").children(
                            Button(h, {
                              element: dialog.trigger(h.button),
                              variant: "destructive",
                              size: "sm",
                            }).children(Icon(h, Trash2, { className: "size-4" }), "Delete List"),
                            dialog.portal(h.div.class(alertDialogPortalClass()))?.children(
                              dialog.backdrop(h.div.class(alertDialogBackdropClass())),
                              dialog.viewport(h.div.class(alertDialogViewportClass())).children(
                                dialog.popup(h.div.class(alertDialogPopupClass())).children(
                                  dialog
                                    .title(h.h2.class(alertDialogTitleClass()))
                                    .children(`Delete “${list.name}”?`),
                                  dialog
                                    .description(h.p.class(alertDialogDescriptionClass()))
                                    .children(
                                      "This permanently deletes the Secret Santa List, all Participants, Assignments, and Reveal Links. This action cannot be undone.",
                                    ),
                                  FormErrorBanner(h, { error: model.deleteError }),
                                  h.div.class(alertDialogFooterClass()).children(
                                    Button(h, {
                                      element: dialog.close(h.button),
                                      variant: "outline",
                                      props: { disabled: model.deleting },
                                    }).children("Keep List"),
                                    Button(h, {
                                      variant: "destructive",
                                      props: { disabled: model.deleting },
                                    })
                                      .on("click", ListDetailMessage.ConfirmedDeleteList())
                                      .children(
                                        model.deleting
                                          ? Spinner(h, { className: "size-4" })
                                          : Icon(h, Trash2, { className: "size-4" }),
                                        model.deleting ? "Deleting…" : "Delete Permanently",
                                      ),
                                  ),
                                ),
                              ),
                            ),
                          ),
                      }),
                    ),
                  ),

                list.description !== null
                  ? h.div
                      .class(
                        "rounded-xl border border-outline-variant/50 bg-surface-container-low px-4 py-3 text-body-md text-foreground text-pretty",
                      )
                      .children(list.description)
                  : undefined,
              ),

              // Draft Draw CTA Bar OR Drawn Assignments Workspace
              list.status === "draft"
                ? h.div.class("space-y-8").children(
                    Option.isSome(model.resetFeedback)
                      ? h.div
                          .attr("data-testid", "reset-feedback-banner")
                          .attr("role", "status")
                          .attr("aria-live", "polite")
                          .class(
                            "flex items-start justify-between gap-3 rounded-xl border border-tertiary/45 bg-tertiary-container px-4 py-3 text-body-sm text-on-tertiary-container",
                          )
                          .children(
                            h.p.class("text-pretty").children(model.resetFeedback.value),
                            h.button
                              .attr("type", "button")
                              .attr("aria-label", "Dismiss reset notice")
                              .on("click", ListDetailMessage.DismissedResetFeedback())
                              .class(
                                "inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-on-tertiary-container/80 hover:bg-surface-container-lowest/20 hover:text-on-tertiary-container focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35 cursor-pointer",
                              )
                              .children(Icon(h, X, { className: "size-4" })),
                          )
                      : undefined,
                    h.section
                      .attr("data-testid", "draw-action-bar")
                      .class(
                        "rounded-2xl border border-primary/30 bg-surface-container-low p-5 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between",
                      )
                      .children(
                        h.div.class("space-y-1 min-w-0").children(
                          h.div
                            .class("flex items-center gap-2 text-primary")
                            .children(
                              Icon(h, Sparkles, { className: "size-4 shrink-0" }),
                              h.h2
                                .ref(DraftHeadingRef)
                                .attr("tabindex", "-1")
                                .class(
                                  "font-display text-title-md text-foreground rounded-lg focus:outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                                )
                                .children("Ready to Draw Names?"),
                            ),
                          h.p
                            .attr("id", "draw-readiness-hint")
                            .class("text-body-sm text-on-surface-variant text-pretty")
                            .children(
                              list.participants.length >= MIN_PARTICIPANTS_TO_DRAW
                                ? `All ${list.participants.length} Participants will be assigned in a single surprise cycle and emailed their private Reveal Link.`
                                : `Add ${MIN_PARTICIPANTS_TO_DRAW - list.participants.length} more ${MIN_PARTICIPANTS_TO_DRAW - list.participants.length === 1 ? "Participant" : "Participants"} (minimum ${MIN_PARTICIPANTS_TO_DRAW}) to unlock Draw & Send Emails.`,
                            ),
                        ),
                        AlertDialog(h, {
                          key: `draw-list-dialog-${list.id}`,
                          props: { open: model.drawDialogOpen },
                          onEmit: {
                            RequestedOpen: () =>
                              ListDetailMessage.SetDrawDialogOpen({ open: true }),
                            RequestedClose: () =>
                              ListDetailMessage.SetDrawDialogOpen({ open: false }),
                            Settled: () => undefined,
                          },
                          view: (dialog) =>
                            h.div.class("inline-flex shrink-0").children(
                              Button(h, {
                                element: dialog.trigger(h.button),
                                variant: "default",
                                props: {
                                  disabled:
                                    list.participants.length < MIN_PARTICIPANTS_TO_DRAW ||
                                    model.drawing,
                                },
                              })
                                .attr("aria-describedby", "draw-readiness-hint")
                                .children(
                                  Icon(h, Gift, { className: "size-4" }),
                                  "Draw & Send Emails",
                                ),
                              dialog.portal(h.div.class(alertDialogPortalClass()))?.children(
                                dialog.backdrop(h.div.class(alertDialogBackdropClass())),
                                dialog.viewport(h.div.class(alertDialogViewportClass())).children(
                                  dialog.popup(h.div.class(alertDialogPopupClass())).children(
                                    dialog
                                      .title(h.h2.class(alertDialogTitleClass()))
                                      .children("Draw Secret Santa & Send Emails?"),
                                    dialog
                                      .description(h.p.class(alertDialogDescriptionClass()))
                                      .children(
                                        `We’ll randomly assign all ${list.participants.length} Participants in one unbroken gift-giving cycle and email each person their private Reveal Link right away. Assignments stay hidden behind the Spoiler Shield so your own surprise stays safe.`,
                                      ),
                                    FormErrorBanner(h, { error: model.drawError }),
                                    h.div.class(alertDialogFooterClass()).children(
                                      Button(h, {
                                        element: dialog.close(h.button),
                                        variant: "outline",
                                        props: { disabled: model.drawing },
                                      }).children("Keep Editing"),
                                      Button(h, {
                                        variant: "default",
                                        props: { disabled: model.drawing },
                                      })
                                        .on("click", ListDetailMessage.ConfirmedDrawList())
                                        .children(
                                          model.drawing
                                            ? Spinner(h, { className: "size-4" })
                                            : Icon(h, Gift, { className: "size-4" }),
                                          model.drawing
                                            ? "Drawing & Sending…"
                                            : "Confirm Draw & Send",
                                        ),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                        }),
                      ),
                    ParticipantRosterSection(h, {
                      key: `participant-roster-${list.id}`,
                      props: {
                        listId: list.id,
                        participants: list.participants,
                      },
                      onEmit: (event) =>
                        ParticipantRosterEvents.match(event, {
                          Created: ({ participant }) =>
                            ListDetailMessage.RosterParticipantCreated({ participant }),
                          Updated: ({ participant }) =>
                            ListDetailMessage.RosterParticipantUpdated({ participant }),
                          Deleted: ({ participantId }) =>
                            ListDetailMessage.RosterParticipantDeleted({ participantId }),
                          ListLocked: () => ListDetailMessage.RosterReportedLocked(),
                          ListMissing: () => ListDetailMessage.RosterReportedMissing(),
                        }),
                    }),
                  )
                : DrawnAssignmentsSection(h, {
                    key: `drawn-assignments-${list.id}-${model.drawEpoch}`,
                    props: {
                      listId: list.id,
                      participants: list.participants,
                      focusHeadingOnMount: model.focusDrawnHeading,
                    },
                    onEmit: (event) =>
                      DrawnAssignmentsEvents.match(event, {
                        ParticipantUpdated: ({ participant }) =>
                          ListDetailMessage.RosterParticipantUpdated({ participant }),
                        ListReplaced: ({ list: replacedList }) =>
                          ListDetailMessage.DrawnListReplaced({ list: replacedList }),
                        RedrawStarted: () => ListDetailMessage.DrawnRedrawStarted(),
                        RedrawFailed: () => ListDetailMessage.DrawnRedrawFailed(),
                        RefreshRequested: () => ListDetailMessage.DrawnRefreshRequested(),
                        ListLocked: () => ListDetailMessage.RosterReportedLocked(),
                        ListMissing: () => ListDetailMessage.RosterReportedMissing(),
                      }),
                  }),
            ),
          );
        }
      }
    };

    return AppShell(h, {
      props: {
        activeRouteTag: "ListDetail",
        currentPath: managePath,
        navLinks: PRIMARY_NAV_LINKS,
      },
      slots: {
        actions: View.toNode(h.span.class("hidden")),
        children: renderBody(),
      },
    });
  },
});

export const ListDetailRoutePage = Component.provide(
  ListDetailRoutePageNoDeps,
  ListDetailCommandsLayer,
);
