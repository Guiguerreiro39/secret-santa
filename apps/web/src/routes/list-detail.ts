import * as Command from "@effect/ui/Command";
import * as Component from "@effect/ui/Component";
import * as Head from "@effect/ui/Head";
import * as Html from "@effect/ui/html/Html";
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
  Home,
  Lock,
  Pencil,
  RefreshCw,
  Tag,
  Trash2,
  Users,
  X,
} from "lucide";
import {
  PassphraseUnlockGate,
  PassphraseUnlockGateEvents,
} from "#features/lists/ui/passphrase-unlock-gate";
import { ApiClient, type SecretSantaList, SecretSantaListSchema } from "#shared/api/client";
import { ApiErrorDetailIssueSchema } from "#shared/api/errors";
import { SnowmanHelperIllustration } from "#shared/illustrations/snowman-helper";
import { ClipboardService } from "#shared/lib/clipboard";
import { cn } from "#shared/lib/cn";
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
import {
  cardClass,
  cardContentClass,
  cardDescriptionClass,
  cardHeaderClass,
  cardTitleClass,
} from "#shared/ui/card";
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
import { Separator } from "#shared/ui/separator";
import { Spinner } from "#shared/ui/spinner";

const EditListValidation = Validation.make(
  {
    name: {
      required: "List name is required",
      rules: [
        [(value) => value.trim().length > 0, "List name is required"],
        [(value) => value.trim().length <= 120, "List name must be 120 characters or fewer"],
      ],
    },
    exchangeDate: {
      rules: [
        [(value) => value.trim().length <= 64, "Exchange date must be 64 characters or fewer"],
      ],
    },
    budget: {
      rules: [[(value) => value.trim().length <= 64, "Budget must be 64 characters or fewer"]],
    },
    description: {
      rules: [
        [
          (value) => value.trim().length <= 1000,
          "Holiday message must be 1,000 characters or fewer",
        ],
      ],
    },
  },
  { mode: "onBlur" },
);

const EditListFormRef = Html.ref("EditListDetailsForm", "form");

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

const ListDetailMessage = UiSchema.TaggedEnum({
  LoadedOrigin: { origin: Schema.String },
  RouteChanged: { id: Schema.String, created: Schema.Boolean },
  CompletedLoadList: { seq: Schema.Number, listId: Schema.String, list: SecretSantaListSchema },
  ReportedLocked: { seq: Schema.Number, listId: Schema.String },
  ReportedNotFound: { seq: Schema.Number, listId: Schema.String },
  FailedLoadList: { seq: Schema.Number, listId: Schema.String, message: Schema.String },
  ClickedRetryLoad: {},
  GateUnlocked: { list: SecretSantaListSchema },
  GateReportedMissing: {},
  DismissedCreatedBanner: {},
  ClickedCopyManageLink: {},
  CompletedCopyManageLink: { copied: Schema.Boolean },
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
  SucceededEditList: { seq: Schema.Number, listId: Schema.String, list: SecretSantaListSchema },
  FailedEditList: {
    seq: Schema.Number,
    listId: Schema.String,
    status: Schema.optional(Schema.Number),
    message: Schema.String,
    issues: Schema.optional(Schema.Array(ApiErrorDetailIssueSchema)),
  },
  ClickedLockList: {},
  CompletedLockList: { seq: Schema.Number, listId: Schema.String },
  FailedLockList: { seq: Schema.Number, listId: Schema.String, message: Schema.String },
  SetDeleteDialogOpen: { open: Schema.Boolean },
  ConfirmedDeleteList: {},
  SucceededDeleteList: {},
  FailedDeleteList: { seq: Schema.Number, listId: Schema.String, message: Schema.String },
  IgnoredRoute: {},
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

class ReadClipboardOrigin extends Command.Service<ReadClipboardOrigin>()(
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

class FetchListDetail extends Command.Service<FetchListDetail>()(
  "routes/list-detail/FetchListDetail",
  {
    args: { listId: Schema.String, seq: Schema.Number },
    success: ListDetailMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const recentLists = yield* RecentListsStorage;

      return ({ listId, seq }) =>
        api.getList(listId).pipe(
          Effect.flatMap((list) =>
            recentLists
              .upsert({ id: list.id, name: list.name })
              .pipe(
                Effect.as<ListDetailMessage>(
                  ListDetailMessage.CompletedLoadList({ seq, listId, list }),
                ),
              ),
          ),
          Effect.catch((err): Effect.Effect<ListDetailMessage> => {
            if (err._tag === "UnauthorizedError") {
              return Effect.succeed(ListDetailMessage.ReportedLocked({ seq, listId }));
            }
            if (err._tag === "NotFoundError") {
              return recentLists
                .remove(listId)
                .pipe(Effect.as(ListDetailMessage.ReportedNotFound({ seq, listId })));
            }
            const message =
              err._tag === "RateLimitedError"
                ? "Too many requests right now. Please wait a moment and try again."
                : "message" in err && typeof err.message === "string"
                  ? err.message
                  : "Unable to load this Secret Santa List.";
            return Effect.succeed(ListDetailMessage.FailedLoadList({ seq, listId, message }));
          }),
        );
    }),
  );
}

class CopyManageLink extends Command.Service<CopyManageLink>()(
  "routes/list-detail/CopyManageLink",
  {
    args: { url: Schema.String },
    success: ListDetailMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const clipboard = yield* ClipboardService;
      const toaster = yield* Toaster;

      return ({ url }) =>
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
          Effect.map((copied) => ListDetailMessage.CompletedCopyManageLink({ copied })),
        );
    }),
  );
}

class SaveEditList extends Command.Service<SaveEditList>()("routes/list-detail/SaveEditList", {
  args: {
    seq: Schema.Number,
    listId: Schema.String,
    name: Schema.String,
    exchangeDate: Schema.String,
    budget: Schema.String,
    description: Schema.String,
  },
  success: ListDetailMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const recentLists = yield* RecentListsStorage;
      const toaster = yield* Toaster;

      return ({ seq, listId, name, exchangeDate, budget, description }) => {
        const trimmedDate = exchangeDate.trim();
        const trimmedBudget = budget.trim();
        const trimmedDesc = description.trim();

        return api
          .updateList(listId, {
            payload: {
              name: name.trim(),
              exchangeDate: trimmedDate.length > 0 ? trimmedDate : null,
              budget: trimmedBudget.length > 0 ? trimmedBudget : null,
              description: trimmedDesc.length > 0 ? trimmedDesc : null,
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
                Effect.as<ListDetailMessage>(
                  ListDetailMessage.SucceededEditList({ seq, listId, list }),
                ),
              ),
            ),
            Effect.catch((err): Effect.Effect<ListDetailMessage> => {
              if (err._tag === "UnauthorizedError") {
                return Effect.succeed(ListDetailMessage.ReportedLocked({ seq, listId }));
              }
              if (err._tag === "NotFoundError") {
                return Effect.succeed(ListDetailMessage.ReportedNotFound({ seq, listId }));
              }
              const message =
                "message" in err && typeof err.message === "string"
                  ? err.message
                  : "Unable to save list changes.";
              const status =
                "status" in err && typeof err.status === "number" ? err.status : undefined;
              const issues = err._tag === "ValidationError" ? err.issues : undefined;
              return Effect.succeed(
                ListDetailMessage.FailedEditList({
                  seq,
                  listId,
                  ...(status !== undefined ? { status } : {}),
                  message,
                  ...(issues !== undefined ? { issues } : {}),
                }),
              );
            }),
          );
      };
    }),
  );
}

class LockCurrentList extends Command.Service<LockCurrentList>()(
  "routes/list-detail/LockCurrentList",
  {
    args: { seq: Schema.Number, listId: Schema.String },
    success: ListDetailMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const toaster = yield* Toaster;

      return ({ seq, listId }) =>
        api.lockList(listId).pipe(
          Effect.tap(() =>
            toaster.add({
              id: `list-locked-${listId}`,
              title: "List locked on this browser",
              description: "Enter your List Passphrase to unlock it again.",
              type: "info",
            }),
          ),
          Effect.as<ListDetailMessage>(ListDetailMessage.CompletedLockList({ seq, listId })),
          Effect.catch(
            (err): Effect.Effect<ListDetailMessage> =>
              Effect.succeed(
                ListDetailMessage.FailedLockList({
                  seq,
                  listId,
                  message:
                    "message" in err && typeof err.message === "string"
                      ? err.message
                      : "Unable to lock this list right now.",
                }),
              ),
          ),
        );
    }),
  );
}

class DeleteCurrentList extends Command.Service<DeleteCurrentList>()(
  "routes/list-detail/DeleteCurrentList",
  {
    args: { seq: Schema.Number, listId: Schema.String, listName: Schema.String },
    success: ListDetailMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const recentLists = yield* RecentListsStorage;
      const toaster = yield* Toaster;
      const router = yield* Router.Router;

      return ({ seq, listId, listName }) =>
        api.deleteList(listId).pipe(
          Effect.flatMap(() =>
            recentLists.remove(listId).pipe(
              Effect.tap(() =>
                toaster.add({
                  id: `list-deleted-${listId}`,
                  title: "Secret Santa List deleted",
                  description: `${listName} and all its data have been permanently removed.`,
                  type: "info",
                }),
              ),
              Effect.flatMap(() => router.push(AppRoute.Home())),
              Effect.as<ListDetailMessage>(ListDetailMessage.SucceededDeleteList()),
            ),
          ),
          Effect.catch((err): Effect.Effect<ListDetailMessage> => {
            if (err._tag === "UnauthorizedError") {
              return Effect.succeed(ListDetailMessage.ReportedLocked({ seq, listId }));
            }
            if (err._tag === "NotFoundError") {
              return recentLists
                .remove(listId)
                .pipe(Effect.as(ListDetailMessage.ReportedNotFound({ seq, listId })));
            }
            return Effect.succeed(
              ListDetailMessage.FailedDeleteList({
                seq,
                listId,
                message:
                  "message" in err && typeof err.message === "string"
                    ? err.message
                    : "Could not delete this Secret Santa List.",
              }),
            );
          }),
        );
    }),
  );
}

const ListDetailCommandsLayer = Layer.mergeAll(
  ReadClipboardOrigin.layer,
  FetchListDetail.layer,
  CopyManageLink.layer,
  SaveEditList.layer,
  LockCurrentList.layer,
  DeleteCurrentList.layer,
);

const listRouteChangesSubscription = Subscription.make(
  "routes/list-detail/route-changes",
  Stream.unwrap(
    Router.Router.use((router) =>
      Effect.succeed(
        router.changes.pipe(
          Stream.drop(1),
          Stream.map((location) => {
            const resolved = AppRoute.resolve(location.url);
            if (Option.isSome(resolved) && resolved.value.route._tag === "ListDetail") {
              return ListDetailMessage.RouteChanged({
                id: resolved.value.route.params.id,
                created: resolved.value.route.search.created === "1",
              });
            }
            return ListDetailMessage.IgnoredRoute();
          }),
        ),
      ),
    ),
  ),
);

function buildInitialModel(id: string, created: boolean, seq: number, origin: string) {
  return {
    listId: id,
    requestSeq: seq,
    origin,
    status: "loading" as const,
    list: null as SecretSantaList | null,
    loadError: Option.none<string>(),
    showCreatedBanner: created,
    copiedManageLink: false,
    editDialogOpen: false,
    editForm: initEditFormFromList(null),
    editSubmitting: false,
    editError: Option.none<string>(),
    locking: false,
    deleteDialogOpen: false,
    deleting: false,
    deleteError: Option.none<string>(),
  };
}

const ListDetailRoutePageNoDeps = Html.component({
  name: "ListDetailRoutePage",
  props: ListDetailProps,
  model: Schema.Struct({
    listId: Schema.String,
    requestSeq: Schema.Number,
    origin: Schema.String,
    status: WorkspaceStatusSchema,
    list: Schema.NullOr(SecretSantaListSchema),
    loadError: Schema.Option(Schema.String),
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
  }),
  message: ListDetailMessage,
}).make({
  init: ($) =>
    $.set(buildInitialModel($.props.id, $.props.created, 1, "")).run(
      ReadClipboardOrigin.make(),
      FetchListDetail.make({ listId: $.props.id, seq: 1 }),
    ),
  update: {
    LoadedOrigin: ($, { origin }) => $.evolve({ origin }),
    RouteChanged: ($, { id, created }) => {
      if (id === $.model.listId) {
        return $.model;
      }
      const nextSeq = $.model.requestSeq + 1;
      return $.set(buildInitialModel(id, created, nextSeq, $.model.origin)).run(
        FetchListDetail.make({ listId: id, seq: nextSeq }),
      );
    },
    CompletedLoadList: ($, { seq, listId, list }) => {
      if (seq !== $.model.requestSeq || listId !== $.model.listId) {
        return $.model;
      }
      return $.evolve({
        status: "unlocked",
        list,
        loadError: Option.none(),
        editForm: initEditFormFromList(list),
      });
    },
    ReportedLocked: ($, { seq, listId }) => {
      if (seq !== $.model.requestSeq || listId !== $.model.listId) {
        return $.model;
      }
      return $.evolve({
        status: "locked",
        list: null,
        loadError: Option.none(),
        editDialogOpen: false,
        editSubmitting: false,
        deleteDialogOpen: false,
        deleting: false,
        locking: false,
      });
    },
    ReportedNotFound: ($, { seq, listId }) => {
      if (seq !== $.model.requestSeq || listId !== $.model.listId) {
        return $.model;
      }
      return $.evolve({
        status: "not_found",
        list: null,
        loadError: Option.none(),
        editDialogOpen: false,
        deleteDialogOpen: false,
        deleting: false,
        locking: false,
      });
    },
    FailedLoadList: ($, { seq, listId, message }) => {
      if (seq !== $.model.requestSeq || listId !== $.model.listId) {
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
      }).run(FetchListDetail.make({ listId: $.model.listId, seq: nextSeq }));
    },
    GateUnlocked: ($, { list }) =>
      $.evolve({
        status: "unlocked",
        list,
        loadError: Option.none(),
        editForm: initEditFormFromList(list),
      }),
    GateReportedMissing: ($) =>
      $.evolve({
        status: "not_found",
        list: null,
        loadError: Option.none(),
      }),
    DismissedCreatedBanner: ($) => $.evolve({ showCreatedBanner: false }),
    ClickedCopyManageLink: ($) => {
      const path = AppRoute.ListDetail.href({ params: { id: $.model.listId } });
      const url = $.model.origin ? `${$.model.origin}${path}` : path;
      return $.run(CopyManageLink.make({ url }));
    },
    CompletedCopyManageLink: ($, { copied }) => $.evolve({ copiedManageLink: copied }),
    SetEditDialogOpen: ($, { open }) =>
      $.evolve({
        editDialogOpen: open,
        editSubmitting: false,
        editError: Option.none(),
        ...(open ? { editForm: initEditFormFromList($.model.list) } : {}),
      }),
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
              seq: $.model.requestSeq,
              listId: $.model.listId,
              ...values,
            }),
          ),
      });
    },
    SucceededEditList: ($, { seq, listId, list }) => {
      if (seq !== $.model.requestSeq || listId !== $.model.listId) {
        return $.model;
      }
      return $.evolve({
        list,
        editDialogOpen: false,
        editSubmitting: false,
        editError: Option.none(),
        editForm: initEditFormFromList(list),
      });
    },
    FailedEditList: ($, { seq, listId, status, message, issues }) => {
      if (seq !== $.model.requestSeq || listId !== $.model.listId) {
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
      return $.evolve({ locking: true }).run(
        LockCurrentList.make({ seq: $.model.requestSeq, listId: $.model.listId }),
      );
    },
    CompletedLockList: ($, { seq, listId }) => {
      if (seq !== $.model.requestSeq || listId !== $.model.listId) {
        return $.model;
      }
      return $.evolve({
        status: "locked",
        list: null,
        locking: false,
        showCreatedBanner: false,
        editDialogOpen: false,
        deleteDialogOpen: false,
      });
    },
    FailedLockList: ($, { seq, listId, message }) => {
      if (seq !== $.model.requestSeq || listId !== $.model.listId) {
        return $.model;
      }
      return $.evolve({
        locking: false,
        loadError: Option.some(message),
      });
    },
    SetDeleteDialogOpen: ($, { open }) =>
      $.evolve({
        deleteDialogOpen: open,
        ...(open
          ? { deleteError: Option.none() }
          : { deleting: false, deleteError: Option.none() }),
      }),
    ConfirmedDeleteList: ($) => {
      if ($.model.deleting || $.model.list === null) {
        return $.model;
      }
      return $.evolve({ deleting: true, deleteError: Option.none() }).run(
        DeleteCurrentList.make({
          seq: $.model.requestSeq,
          listId: $.model.listId,
          listName: $.model.list.name,
        }),
      );
    },
    SucceededDeleteList: ($) => $.evolve({ deleting: false, deleteDialogOpen: false }),
    FailedDeleteList: ($, { seq, listId, message }) => {
      if (seq !== $.model.requestSeq || listId !== $.model.listId) {
        return $.model;
      }
      return $.evolve({
        deleting: false,
        deleteError: Option.some(message),
      });
    },
    IgnoredRoute: ($) => $.model,
  },
  subscriptions: () => [listRouteChangesSubscription],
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
          return RoutePendingView(h);

        case "locked":
          return PassphraseUnlockGate(h, {
            key: `unlock-gate-${model.listId}`,
            props: { listId: model.listId },
            onEmit: (event) =>
              PassphraseUnlockGateEvents.match(event, {
                Unlocked: ({ list }) => ListDetailMessage.GateUnlocked({ list }),
                ListMissing: () => ListDetailMessage.GateReportedMissing(),
              }),
          });

        case "not_found":
          return h.section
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
                          "We couldn't find a Secret Santa List with this link. It may have been deleted by the Organizer or contain a typo.",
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
            );

        case "error":
          return h.section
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
            );

        case "unlocked": {
          const list = model.list;
          if (list === null) {
            return RoutePendingView(h);
          }

          return h.div.class("space-y-8").children(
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
                                `Exchange Date: ${list.exchangeDate}`,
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
                  h.div.class("flex flex-wrap items-center gap-2.5 shrink-0").children(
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
                        RequestedClose: () => ListDetailMessage.SetEditDialogOpen({ open: false }),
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
                                              ListDetailMessage.ChangedEditExchangeDate({ value }),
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
                        RequestedOpen: () => ListDetailMessage.SetDeleteDialogOpen({ open: true }),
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

            // Participants Placeholder Section (built in T3)
            h.section
              .attr("aria-labelledby", "participants-section-heading")
              .class(cardClass())
              .children(
                h.div
                  .class(cardHeaderClass())
                  .children(
                    h.div
                      .class("flex items-center justify-between gap-3")
                      .children(
                        h.div
                          .class("flex items-center gap-2 text-secondary")
                          .children(
                            Icon(h, Users, { className: "size-5" }),
                            h.h2
                              .attr("id", "participants-section-heading")
                              .class(cardTitleClass())
                              .children("Participants"),
                          ),
                        Badge(h, { variant: "outline" }).children("0 Participants"),
                      ),
                    h.p
                      .class(cardDescriptionClass())
                      .children(
                        "Add at least 3 family members or friends to run your Secret Santa draw.",
                      ),
                  ),
                Separator(h, {}),
                h.div
                  .class(cardContentClass("flex flex-col items-center py-10 text-center space-y-4"))
                  .children(
                    SnowmanHelperIllustration(h, {
                      className: "w-32",
                      label: "Cozy snowman waiting for participants",
                    }),
                    h.div
                      .class("space-y-1.5 max-w-md")
                      .children(
                        h.h3
                          .class("font-display text-title-md text-foreground")
                          .children("Your Draft Roster Is Ready"),
                        h.p
                          .class("text-body-sm text-on-surface-variant text-pretty")
                          .children(
                            "Participant roster management, single-cycle draw, Spoiler Shield, and Invite Delivery tracking connect right here next.",
                          ),
                      ),
                  ),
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
        children: View.toNode(renderBody()),
      },
    });
  },
});

export const ListDetailRoutePage = Component.provide(
  ListDetailRoutePageNoDeps,
  ListDetailCommandsLayer,
);
