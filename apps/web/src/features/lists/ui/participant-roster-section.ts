import * as Command from "@effect/ui/Command";
import * as Component from "@effect/ui/Component";
import * as Html from "@effect/ui/html/Html";
import * as UiSchema from "@effect/ui/UiSchema";
import { Toaster } from "@effect/ui-kit/Toaster";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { CircleCheck, Gift, Mail, Pencil, Trash2, UserPlus, Users } from "lucide";
import { trimToNull } from "#features/lists/model/list-form";
import {
  applyParticipantApiFormError,
  extractParticipantApiFormFailure,
  getParticipantInitials,
  getParticipantReadiness,
  MIN_PARTICIPANTS_TO_DRAW,
  ParticipantValidation,
} from "#features/lists/model/participant-form";
import {
  ApiClient,
  type Participant,
  ParticipantSchema,
  SecretSantaListStatusSchema,
} from "#shared/api/client";
import { ApiErrorDetailIssueSchema } from "#shared/api/errors";
import { SnowmanHelperIllustration } from "#shared/illustrations/snowman-helper";
import { cn } from "#shared/lib/cn";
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
import { Badge } from "#shared/ui/badge";
import { Button } from "#shared/ui/button";
import {
  cardClass,
  cardContentClass,
  cardDescriptionClass,
  cardHeaderClass,
  cardTitleClass,
} from "#shared/ui/card";
import { Form, FormErrorBanner, FormFocusInvalid, SubmitButton, TextField } from "#shared/ui/form";
import { Icon } from "#shared/ui/icon";
import { Separator } from "#shared/ui/separator";
import { Spinner } from "#shared/ui/spinner";

const AddParticipantFormRef = Html.ref("AddParticipantForm", "form");
const EditParticipantFormRef = Html.ref("EditParticipantForm", "form");

const ParticipantRequestGuardSchema = Schema.Struct({
  seq: Schema.Number,
  listId: Schema.String,
});
type ParticipantRequestGuard = typeof ParticipantRequestGuardSchema.Type;

export const ParticipantRosterProps = Schema.Struct({
  listId: Schema.String,
  listStatus: SecretSantaListStatusSchema,
  participants: Schema.Array(ParticipantSchema),
});
export type ParticipantRosterProps = typeof ParticipantRosterProps.Type;

export const ParticipantRosterEvents = UiSchema.TaggedEnum({
  Created: { participant: ParticipantSchema },
  Updated: { participant: ParticipantSchema },
  Deleted: { participantId: Schema.String },
  ListLocked: {},
  ListMissing: {},
});
export type ParticipantRosterEvent = typeof ParticipantRosterEvents.Type;

export const ParticipantRosterMessage = UiSchema.TaggedEnum({
  ChangedAddName: { value: Schema.String },
  BlurredAddName: {},
  ChangedAddEmail: { value: Schema.String },
  BlurredAddEmail: {},
  ChangedAddGiftHint: { value: Schema.String },
  BlurredAddGiftHint: {},
  SubmittedAdd: {},
  SucceededAdd: { guard: ParticipantRequestGuardSchema, participant: ParticipantSchema },
  FailedAdd: {
    guard: ParticipantRequestGuardSchema,
    status: Schema.optional(Schema.Number),
    code: Schema.optional(Schema.String),
    message: Schema.String,
    issues: Schema.optional(Schema.Array(ApiErrorDetailIssueSchema)),
  },
  StartedEdit: { participant: ParticipantSchema },
  CancelledEdit: {},
  ChangedEditName: { value: Schema.String },
  BlurredEditName: {},
  ChangedEditEmail: { value: Schema.String },
  BlurredEditEmail: {},
  ChangedEditGiftHint: { value: Schema.String },
  BlurredEditGiftHint: {},
  SubmittedEdit: {},
  SucceededEdit: { guard: ParticipantRequestGuardSchema, participant: ParticipantSchema },
  FailedEdit: {
    guard: ParticipantRequestGuardSchema,
    status: Schema.optional(Schema.Number),
    code: Schema.optional(Schema.String),
    message: Schema.String,
    issues: Schema.optional(Schema.Array(ApiErrorDetailIssueSchema)),
  },
  RequestedDelete: { participantId: Schema.String },
  ClosedDeleteDialog: {},
  ConfirmedDelete: {},
  SucceededDelete: { guard: ParticipantRequestGuardSchema, participantId: Schema.String },
  FailedDelete: { guard: ParticipantRequestGuardSchema, message: Schema.String },
  ReportedLocked: { guard: ParticipantRequestGuardSchema },
  ReportedMissing: { guard: ParticipantRequestGuardSchema },
});
type ParticipantRosterMessage = typeof ParticipantRosterMessage.Type;

function initBlankParticipantForm() {
  return ParticipantValidation.init({
    name: "",
    email: "",
    giftHint: "",
  });
}

function initEditParticipantForm(participant: Participant | null) {
  return ParticipantValidation.init({
    name: participant?.name ?? "",
    email: participant?.email ?? "",
    giftHint: participant?.giftHint ?? "",
  });
}

function isMatchingGuard(
  model: { readonly requestSeq: number },
  props: { readonly listId: string },
  guard: ParticipantRequestGuard,
): boolean {
  return guard.seq === model.requestSeq && guard.listId === props.listId;
}

export class CreateParticipantCommand extends Command.Service<CreateParticipantCommand>()(
  "features/lists/CreateParticipantCommand",
  {
    args: {
      guard: ParticipantRequestGuardSchema,
      name: Schema.String,
      email: Schema.String,
      giftHint: Schema.String,
    },
    success: ParticipantRosterMessage,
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
            Effect.tap((participant) =>
              toaster.add({
                id: `participant-added-${participant.id}`,
                title: "Participant added",
                description: `${participant.name} joined the Secret Santa roster.`,
                type: "success",
              }),
            ),
            Effect.map((participant) =>
              ParticipantRosterMessage.SucceededAdd({ guard, participant }),
            ),
            Effect.catch((err): Effect.Effect<ParticipantRosterMessage> => {
              if (err._tag === "UnauthorizedError") {
                return Effect.succeed(ParticipantRosterMessage.ReportedLocked({ guard }));
              }
              if (err._tag === "NotFoundError") {
                return Effect.succeed(ParticipantRosterMessage.ReportedMissing({ guard }));
              }
              return Effect.succeed(
                ParticipantRosterMessage.FailedAdd({
                  guard,
                  ...extractParticipantApiFormFailure(err, {
                    fallbackMessage: "Could not add this Participant. Please try again.",
                  }),
                }),
              );
            }),
          );
    }),
  );
}

export class UpdateParticipantCommand extends Command.Service<UpdateParticipantCommand>()(
  "features/lists/UpdateParticipantCommand",
  {
    args: {
      guard: ParticipantRequestGuardSchema,
      participantId: Schema.String,
      name: Schema.String,
      email: Schema.String,
      giftHint: Schema.String,
    },
    success: ParticipantRosterMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const toaster = yield* Toaster;

      return ({ guard, participantId, name, email, giftHint }) =>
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
                id: `participant-updated-${participant.id}`,
                title: "Participant updated",
                description: `Saved changes for ${participant.name}.`,
                type: "success",
              }),
            ),
            Effect.map((participant) =>
              ParticipantRosterMessage.SucceededEdit({ guard, participant }),
            ),
            Effect.catch((err): Effect.Effect<ParticipantRosterMessage> => {
              if (err._tag === "UnauthorizedError") {
                return Effect.succeed(ParticipantRosterMessage.ReportedLocked({ guard }));
              }
              if (err._tag === "NotFoundError") {
                return Effect.succeed(
                  ParticipantRosterMessage.FailedEdit({
                    guard,
                    status: 404,
                    message: "This Participant could not be found. Refresh the list and try again.",
                  }),
                );
              }
              return Effect.succeed(
                ParticipantRosterMessage.FailedEdit({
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

export class DeleteParticipantCommand extends Command.Service<DeleteParticipantCommand>()(
  "features/lists/DeleteParticipantCommand",
  {
    args: {
      guard: ParticipantRequestGuardSchema,
      participantId: Schema.String,
      participantName: Schema.String,
    },
    success: ParticipantRosterMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const toaster = yield* Toaster;

      return ({ guard, participantId, participantName }) =>
        api.deleteParticipant(guard.listId, participantId).pipe(
          Effect.tap(() =>
            toaster.add({
              id: `participant-removed-${participantId}`,
              title: "Participant removed",
              description: `${participantName} was removed from the roster.`,
              type: "info",
            }),
          ),
          Effect.as<ParticipantRosterMessage>(
            ParticipantRosterMessage.SucceededDelete({ guard, participantId }),
          ),
          Effect.catch((err): Effect.Effect<ParticipantRosterMessage> => {
            if (err._tag === "UnauthorizedError") {
              return Effect.succeed(ParticipantRosterMessage.ReportedLocked({ guard }));
            }
            if (err._tag === "NotFoundError") {
              return Effect.succeed(
                ParticipantRosterMessage.FailedDelete({
                  guard,
                  message: "This Participant was already removed. Refresh the list to sync.",
                }),
              );
            }
            const failure = extractParticipantApiFormFailure(err, {
              fallbackMessage: "Could not remove this Participant right now. Please try again.",
            });
            return Effect.succeed(
              ParticipantRosterMessage.FailedDelete({ guard, message: failure.message }),
            );
          }),
        );
    }),
  );
}

const ParticipantRosterCommandsLayer = Layer.mergeAll(
  CreateParticipantCommand.layer,
  UpdateParticipantCommand.layer,
  DeleteParticipantCommand.layer,
);

export const ParticipantRosterSectionNoDeps = Html.component({
  name: "ParticipantRosterSection",
  props: ParticipantRosterProps,
  restore: false,
  model: Schema.Struct({
    requestSeq: Schema.Number,
    addForm: ParticipantValidation.State,
    addSubmitting: Schema.Boolean,
    addError: Schema.Option(Schema.String),
    editingParticipantId: Schema.NullOr(Schema.String),
    editForm: ParticipantValidation.State,
    editSubmitting: Schema.Boolean,
    editError: Schema.Option(Schema.String),
    deletingParticipantId: Schema.NullOr(Schema.String),
    deleting: Schema.Boolean,
    deleteError: Schema.Option(Schema.String),
  }),
  message: ParticipantRosterMessage,
  events: ParticipantRosterEvents,
}).make({
  init: () => ({
    requestSeq: 1,
    addForm: initBlankParticipantForm(),
    addSubmitting: false,
    addError: Option.none(),
    editingParticipantId: null,
    editForm: initEditParticipantForm(null),
    editSubmitting: false,
    editError: Option.none(),
    deletingParticipantId: null,
    deleting: false,
    deleteError: Option.none(),
  }),
  update: {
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
    SubmittedAdd: ($) => {
      if ($.model.addSubmitting) {
        return $.model;
      }
      const nextForm = ParticipantValidation.submit($.model.addForm);
      const validated = ParticipantValidation.validate(nextForm);
      return Option.match(validated.value, {
        onNone: () =>
          $.evolve({ addForm: nextForm }).run(
            FormFocusInvalid.make({ ref: AddParticipantFormRef }),
          ),
        onSome: (values) => {
          const nextSeq = $.model.requestSeq + 1;
          return $.evolve({
            requestSeq: nextSeq,
            addForm: nextForm,
            addSubmitting: true,
            addError: Option.none(),
          }).run(
            CreateParticipantCommand.make({
              guard: { seq: nextSeq, listId: $.props.listId },
              ...values,
            }),
          );
        },
      });
    },
    SucceededAdd: ($, { guard, participant }) => {
      if (!isMatchingGuard($.model, $.props, guard)) {
        return $.model;
      }
      return $.evolve({
        addSubmitting: false,
        addForm: initBlankParticipantForm(),
        addError: Option.none(),
      }).emit(ParticipantRosterEvents.Created({ participant }));
    },
    FailedAdd: ($, { guard, status, code, message, issues }) => {
      if (!isMatchingGuard($.model, $.props, guard)) {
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
      }).run(FormFocusInvalid.make({ ref: AddParticipantFormRef }));
    },
    StartedEdit: ($, { participant }) => {
      if ($.model.editSubmitting) {
        return $.model;
      }
      return $.evolve({
        editingParticipantId: participant.id,
        editForm: initEditParticipantForm(participant),
        editError: Option.none(),
      });
    },
    CancelledEdit: ($) => {
      if ($.model.editSubmitting) {
        return $.model;
      }
      return $.evolve({
        editingParticipantId: null,
        editForm: initEditParticipantForm(null),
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
    SubmittedEdit: ($) => {
      if ($.model.editSubmitting || $.model.editingParticipantId === null) {
        return $.model;
      }
      const participantId = $.model.editingParticipantId;
      const nextForm = ParticipantValidation.submit($.model.editForm);
      const validated = ParticipantValidation.validate(nextForm);
      return Option.match(validated.value, {
        onNone: () =>
          $.evolve({ editForm: nextForm }).run(
            FormFocusInvalid.make({ ref: EditParticipantFormRef }),
          ),
        onSome: (values) => {
          const nextSeq = $.model.requestSeq + 1;
          return $.evolve({
            requestSeq: nextSeq,
            editForm: nextForm,
            editSubmitting: true,
            editError: Option.none(),
          }).run(
            UpdateParticipantCommand.make({
              guard: { seq: nextSeq, listId: $.props.listId },
              participantId,
              ...values,
            }),
          );
        },
      });
    },
    SucceededEdit: ($, { guard, participant }) => {
      if (!isMatchingGuard($.model, $.props, guard)) {
        return $.model;
      }
      return $.evolve({
        editingParticipantId: null,
        editForm: initEditParticipantForm(null),
        editSubmitting: false,
        editError: Option.none(),
      }).emit(ParticipantRosterEvents.Updated({ participant }));
    },
    FailedEdit: ($, { guard, status, code, message, issues }) => {
      if (!isMatchingGuard($.model, $.props, guard)) {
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
      }).run(FormFocusInvalid.make({ ref: EditParticipantFormRef }));
    },
    RequestedDelete: ($, { participantId }) => {
      if ($.model.deleting) {
        return $.model;
      }
      return $.evolve({
        deletingParticipantId: participantId,
        deleteError: Option.none(),
      });
    },
    ClosedDeleteDialog: ($) => {
      if ($.model.deleting) {
        return $.model;
      }
      return $.evolve({
        deletingParticipantId: null,
        deleteError: Option.none(),
      });
    },
    ConfirmedDelete: ($) => {
      if ($.model.deleting || $.model.deletingParticipantId === null) {
        return $.model;
      }
      const target = $.props.participants.find((p) => p.id === $.model.deletingParticipantId);
      if (target === undefined) {
        return $.evolve({
          deletingParticipantId: null,
          deleteError: Option.none(),
        });
      }
      const nextSeq = $.model.requestSeq + 1;
      return $.evolve({
        requestSeq: nextSeq,
        deleting: true,
        deleteError: Option.none(),
      }).run(
        DeleteParticipantCommand.make({
          guard: { seq: nextSeq, listId: $.props.listId },
          participantId: target.id,
          participantName: target.name,
        }),
      );
    },
    SucceededDelete: ($, { guard, participantId }) => {
      if (!isMatchingGuard($.model, $.props, guard)) {
        return $.model;
      }
      return $.evolve({
        deleting: false,
        deletingParticipantId: null,
        deleteError: Option.none(),
        ...($.model.editingParticipantId === participantId
          ? {
              editingParticipantId: null,
              editForm: initEditParticipantForm(null),
              editError: Option.none(),
            }
          : {}),
      }).emit(ParticipantRosterEvents.Deleted({ participantId }));
    },
    FailedDelete: ($, { guard, message }) => {
      if (!isMatchingGuard($.model, $.props, guard)) {
        return $.model;
      }
      return $.evolve({
        deleting: false,
        deleteError: Option.some(message),
      });
    },
    ReportedLocked: ($, { guard }) => {
      if (!isMatchingGuard($.model, $.props, guard)) {
        return $.model;
      }
      return $.evolve({
        addSubmitting: false,
        editSubmitting: false,
        deleting: false,
        deletingParticipantId: null,
      }).emit(ParticipantRosterEvents.ListLocked());
    },
    ReportedMissing: ($, { guard }) => {
      if (!isMatchingGuard($.model, $.props, guard)) {
        return $.model;
      }
      return $.evolve({
        addSubmitting: false,
        editSubmitting: false,
        deleting: false,
        deletingParticipantId: null,
      }).emit(ParticipantRosterEvents.ListMissing());
    },
  },
  view: (h, model) => {
    const participants = h.props.participants;
    const readiness = getParticipantReadiness(participants.length);
    const validatedAdd = ParticipantValidation.validate(model.addForm);
    const validatedEdit = ParticipantValidation.validate(model.editForm);
    const deleteTarget =
      model.deletingParticipantId !== null
        ? (participants.find((p) => p.id === model.deletingParticipantId) ?? null)
        : null;

    return h.section
      .attr("aria-labelledby", "participants-section-heading")
      .class(cardClass())
      .children(
        // Section Header + Readiness Counter
        h.div.class(cardHeaderClass("space-y-4")).children(
          h.div.class("flex flex-wrap items-center justify-between gap-3").children(
            h.div
              .class("flex items-center gap-2 text-secondary")
              .children(
                Icon(h, Users, { className: "size-5" }),
                h.h2
                  .attr("id", "participants-section-heading")
                  .class(cardTitleClass())
                  .children("Participants"),
              ),
            Badge(h, {
              variant: readiness.ready ? "success" : "tertiary",
              className: "tabular-nums",
            }).children(readiness.badgeText),
          ),

          h.p
            .class(cardDescriptionClass())
            .children(
              "Add everyone joining your gift exchange. Each Participant gives one gift and receives one gift.",
            ),

          // Festive Readiness Progress Bar
          h.div
            .class(
              cn(
                "rounded-xl border px-4 py-3.5 space-y-2.5",
                readiness.ready
                  ? "border-secondary/40 bg-secondary-container/60 text-on-secondary-container"
                  : "border-outline-variant/50 bg-surface-container-low text-foreground",
              ),
            )
            .children(
              h.div
                .attr("aria-live", "polite")
                .class("flex flex-wrap items-center justify-between gap-2 text-body-sm font-medium")
                .children(
                  h.span
                    .class("inline-flex items-center gap-2")
                    .children(
                      readiness.ready
                        ? Icon(h, CircleCheck, { className: "size-4 text-secondary shrink-0" })
                        : Icon(h, Users, { className: "size-4 text-primary shrink-0" }),
                      readiness.summaryText,
                    ),
                  h.span
                    .class(
                      cn(
                        "text-label-sm tabular-nums",
                        readiness.ready ? "text-on-secondary-container" : "text-on-surface-variant",
                      ),
                    )
                    .children(`${readiness.clamped} / ${MIN_PARTICIPANTS_TO_DRAW}`),
                ),
              h.div
                .attr("role", "progressbar")
                .attr("aria-label", "Secret Santa draw readiness")
                .attr("aria-valuemin", "0")
                .attr("aria-valuemax", String(MIN_PARTICIPANTS_TO_DRAW))
                .attr("aria-valuenow", String(readiness.clamped))
                .attr("aria-valuetext", readiness.summaryText)
                .class("h-2.5 w-full overflow-hidden rounded-full bg-surface-container-highest")
                .children(
                  h.div.class(
                    cn(
                      "h-full rounded-full transition-[width] duration-300",
                      readiness.ready ? "bg-secondary" : "bg-primary",
                      readiness.barWidthClass,
                    ),
                  ),
                ),
            ),
        ),

        Separator(h, {}),

        h.div.class(cardContentClass("space-y-6")).children(
          // Add Participant Form Well
          h.div
            .class(
              "rounded-xl border border-outline-variant/50 bg-surface-container-low p-5 space-y-4",
            )
            .children(
              h.div
                .class("flex items-center gap-2")
                .children(
                  Icon(h, UserPlus, { className: "size-4 text-primary" }),
                  h.h3
                    .class("font-display text-title-md text-foreground")
                    .children("Add a Participant"),
                ),
              Form(h, {
                key: `add-participant-form-${h.props.listId}`,
                onEmit: () => ParticipantRosterMessage.SubmittedAdd(),
                view: (form) =>
                  form
                    .root(
                      h.form
                        .ref(AddParticipantFormRef)
                        .attr("data-testid", "add-participant-form")
                        .class("space-y-4"),
                    )
                    .children(
                      FormErrorBanner(h, { error: model.addError }),
                      h.div.class("grid gap-4 sm:grid-cols-2").children(
                        TextField(h, {
                          key: `add-participant-name-${h.props.listId}`,
                          label: "Participant Name",
                          name: "name",
                          placeholder: "Clara Guerreiro…",
                          autoComplete: "off",
                          field: validatedAdd.fields.name,
                          disabled: model.addSubmitting,
                          onUpdate: (value) => ParticipantRosterMessage.ChangedAddName({ value }),
                          onBlur: ParticipantRosterMessage.BlurredAddName(),
                        }),
                        TextField(h, {
                          key: `add-participant-email-${h.props.listId}`,
                          label: "Email Address",
                          name: "email",
                          type: "email",
                          placeholder: "clara@example.com…",
                          autoComplete: "off",
                          spellCheck: false,
                          field: validatedAdd.fields.email,
                          disabled: model.addSubmitting,
                          onUpdate: (value) => ParticipantRosterMessage.ChangedAddEmail({ value }),
                          onBlur: ParticipantRosterMessage.BlurredAddEmail(),
                        }),
                      ),
                      TextField(h, {
                        key: `add-participant-hint-${h.props.listId}`,
                        label: "Gift Hint (optional)",
                        name: "giftHint",
                        placeholder: "Loves warm wool socks and peppermint tea…",
                        description: "Shown only to the person who draws this Participant.",
                        autoComplete: "off",
                        field: validatedAdd.fields.giftHint,
                        disabled: model.addSubmitting,
                        onUpdate: (value) => ParticipantRosterMessage.ChangedAddGiftHint({ value }),
                        onBlur: ParticipantRosterMessage.BlurredAddGiftHint(),
                      }),
                      h.div.class("flex justify-end").children(
                        SubmitButton(h, {
                          label: "Add Participant",
                          submittingLabel: "Adding…",
                          submitting: model.addSubmitting,
                        }),
                      ),
                    ),
              }),
            ),

          // Roster Rows or Cozy Snowman Empty State
          participants.length === 0
            ? h.div.class("flex flex-col items-center py-8 text-center space-y-4").children(
                SnowmanHelperIllustration(h, {
                  className: "w-32",
                  label: "Cozy snowman waiting for participants",
                }),
                h.div
                  .class("space-y-1.5 max-w-md")
                  .children(
                    h.h3
                      .class("font-display text-title-md text-foreground")
                      .children("No Participants Yet"),
                    h.p
                      .class("text-body-sm text-on-surface-variant text-pretty")
                      .children(
                        "Add your first family member or friend above. Once you have at least 3 Participants, your Secret Santa List will be ready to draw.",
                      ),
                  ),
              )
            : h.ul
                .attr("role", "list")
                .attr("aria-label", "Participant roster")
                .class(
                  "divide-y divide-outline-variant/50 rounded-xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden",
                )
                .children(
                  ...participants.map((participant) => {
                    const isEditing = model.editingParticipantId === participant.id;

                    return h.li
                      .key(participant.id)
                      .attr("data-testid", `participant-row-${participant.id}`)
                      .class(
                        cn(
                          "transition-colors duration-150",
                          isEditing ? "bg-surface-container-low/70 p-4 sm:p-5" : "p-4 sm:px-5",
                        ),
                      )
                      .children(
                        isEditing
                          ? Form(h, {
                              key: `edit-participant-form-${participant.id}`,
                              onEmit: () => ParticipantRosterMessage.SubmittedEdit(),
                              view: (form) =>
                                form
                                  .root(
                                    h.form
                                      .ref(EditParticipantFormRef)
                                      .attr("data-testid", "edit-participant-form")
                                      .class("space-y-4"),
                                  )
                                  .children(
                                    h.p
                                      .class("font-display text-title-md text-foreground")
                                      .children(`Edit ${participant.name}`),
                                    FormErrorBanner(h, { error: model.editError }),
                                    h.div.class("grid gap-4 sm:grid-cols-2").children(
                                      TextField(h, {
                                        key: `edit-participant-name-${participant.id}`,
                                        label: "Participant Name",
                                        name: "name",
                                        placeholder: "Clara Guerreiro…",
                                        autoComplete: "off",
                                        field: validatedEdit.fields.name,
                                        disabled: model.editSubmitting,
                                        onUpdate: (value) =>
                                          ParticipantRosterMessage.ChangedEditName({ value }),
                                        onBlur: ParticipantRosterMessage.BlurredEditName(),
                                      }),
                                      TextField(h, {
                                        key: `edit-participant-email-${participant.id}`,
                                        label: "Email Address",
                                        name: "email",
                                        type: "email",
                                        placeholder: "clara@example.com…",
                                        autoComplete: "off",
                                        spellCheck: false,
                                        field: validatedEdit.fields.email,
                                        disabled: model.editSubmitting,
                                        onUpdate: (value) =>
                                          ParticipantRosterMessage.ChangedEditEmail({ value }),
                                        onBlur: ParticipantRosterMessage.BlurredEditEmail(),
                                      }),
                                    ),
                                    TextField(h, {
                                      key: `edit-participant-hint-${participant.id}`,
                                      label: "Gift Hint (optional)",
                                      name: "giftHint",
                                      placeholder: "Loves warm wool socks and peppermint tea…",
                                      autoComplete: "off",
                                      field: validatedEdit.fields.giftHint,
                                      disabled: model.editSubmitting,
                                      onUpdate: (value) =>
                                        ParticipantRosterMessage.ChangedEditGiftHint({ value }),
                                      onBlur: ParticipantRosterMessage.BlurredEditGiftHint(),
                                    }),
                                    h.div
                                      .class("flex flex-wrap items-center justify-end gap-2.5")
                                      .children(
                                        Button(h, {
                                          variant: "outline",
                                          size: "sm",
                                          props: { disabled: model.editSubmitting },
                                          onPress: ParticipantRosterMessage.CancelledEdit(),
                                        }).children("Cancel"),
                                        SubmitButton(h, {
                                          label: "Save Participant",
                                          submittingLabel: "Saving…",
                                          submitting: model.editSubmitting,
                                          size: "sm",
                                        }),
                                      ),
                                  ),
                            })
                          : h.div
                              .class(
                                "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
                              )
                              .children(
                                h.div.class("flex items-start gap-3.5 min-w-0").children(
                                  h.span
                                    .attr("aria-hidden", "true")
                                    .class(
                                      "mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary-container font-display text-sm font-semibold select-none",
                                    )
                                    .children(getParticipantInitials(participant.name)),
                                  h.div.class("min-w-0 flex-1 space-y-1").children(
                                    h.p
                                      .class("font-semibold text-body-md text-foreground truncate")
                                      .children(participant.name),
                                    h.p
                                      .class(
                                        "inline-flex max-w-full items-center gap-1.5 text-body-sm text-on-surface-variant",
                                      )
                                      .children(
                                        Icon(h, Mail, { className: "size-3.5 shrink-0" }),
                                        h.span
                                          .attr("translate", "no")
                                          .class("truncate")
                                          .children(participant.email),
                                      ),
                                    participant.giftHint !== null
                                      ? h.p
                                          .class(
                                            "flex items-start gap-1.5 pt-0.5 text-body-sm text-on-surface-variant break-words",
                                          )
                                          .children(
                                            Icon(h, Gift, {
                                              className: "mt-0.5 size-3.5 shrink-0 text-tertiary",
                                            }),
                                            h.span.children(participant.giftHint),
                                          )
                                      : undefined,
                                  ),
                                ),
                                h.div
                                  .class("flex items-center gap-2 shrink-0 sm:self-center")
                                  .children(
                                    Button(h, {
                                      variant: "outline",
                                      size: "sm",
                                      props: {
                                        disabled: model.editSubmitting || model.deleting,
                                      },
                                      onPress: ParticipantRosterMessage.StartedEdit({
                                        participant,
                                      }),
                                    })
                                      .attr("aria-label", `Edit ${participant.name}`)
                                      .children(Icon(h, Pencil, { className: "size-3.5" }), "Edit"),
                                    Button(h, {
                                      variant: "ghost",
                                      size: "sm",
                                      className:
                                        "text-destructive hover:bg-destructive-container hover:text-on-destructive-container",
                                      props: {
                                        disabled: model.editSubmitting || model.deleting,
                                      },
                                      onPress: ParticipantRosterMessage.RequestedDelete({
                                        participantId: participant.id,
                                      }),
                                    })
                                      .attr("aria-label", `Remove ${participant.name}`)
                                      .children(
                                        Icon(h, Trash2, { className: "size-3.5" }),
                                        "Remove",
                                      ),
                                  ),
                              ),
                      );
                  }),
                ),
        ),

        // Controlled Safe-Delete Confirmation AlertDialog
        AlertDialog(h, {
          key: `delete-participant-dialog-${h.props.listId}`,
          props: { open: deleteTarget !== null },
          onEmit: {
            RequestedOpen: () => undefined,
            RequestedClose: () => ParticipantRosterMessage.ClosedDeleteDialog(),
            Settled: () => undefined,
          },
          view: (dialog) =>
            h.div.class("contents").children(
              dialog.portal(h.div.class(alertDialogPortalClass()))?.children(
                dialog.backdrop(h.div.class(alertDialogBackdropClass())),
                dialog.viewport(h.div.class(alertDialogViewportClass())).children(
                  dialog.popup(h.div.class(alertDialogPopupClass())).children(
                    dialog
                      .title(h.h2.class(alertDialogTitleClass()))
                      .children(
                        deleteTarget !== null
                          ? `Remove “${deleteTarget.name}”?`
                          : "Remove Participant?",
                      ),
                    dialog
                      .description(h.p.class(alertDialogDescriptionClass()))
                      .children(
                        deleteTarget !== null
                          ? `${deleteTarget.name} (${deleteTarget.email}) will be removed from this Draft Secret Santa List. You can add them back anytime before drawing.`
                          : "This Participant will be removed from your Draft Secret Santa List.",
                      ),
                    FormErrorBanner(h, { error: model.deleteError }),
                    h.div.class(alertDialogFooterClass()).children(
                      Button(h, {
                        element: dialog.close(h.button),
                        variant: "outline",
                        props: { disabled: model.deleting },
                      }).children("Keep Participant"),
                      Button(h, {
                        variant: "destructive",
                        props: { disabled: model.deleting },
                        onPress: ParticipantRosterMessage.ConfirmedDelete(),
                      }).children(
                        model.deleting
                          ? Spinner(h, { className: "size-4" })
                          : Icon(h, Trash2, { className: "size-4" }),
                        model.deleting ? "Removing…" : "Remove Participant",
                      ),
                    ),
                  ),
                ),
              ),
            ),
        }),
      );
  },
});

export const ParticipantRosterSection = Component.provide(
  ParticipantRosterSectionNoDeps,
  ParticipantRosterCommandsLayer,
);
