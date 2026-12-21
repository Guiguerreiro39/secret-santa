import * as Command from "@effect/ui/Command";
import * as Component from "@effect/ui/Component";
import * as Html from "@effect/ui/html/Html";
import * as Router from "@effect/ui/Router";
import * as UiSchema from "@effect/ui/UiSchema";
import * as Validation from "@effect/ui/Validation";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Sparkles } from "lucide";
import {
  extractApiFormFailure,
  LIST_DETAILS_VALIDATION_FIELDS,
  trimToNull,
} from "#features/lists/model/list-form";
import { ApiClient, type SecretSantaList } from "#shared/api/client";
import { ApiErrorDetailIssueSchema } from "#shared/api/errors";
import { FairyLightsGarlandIllustration } from "#shared/illustrations/fairy-lights-garland";
import { RecentListsStorage } from "#shared/lib/recent-lists";
import { AppRoute } from "#shared/routing/routes";
import {
  cardClass,
  cardContentClass,
  cardDescriptionClass,
  cardHeaderClass,
  cardTitleClass,
} from "#shared/ui/card";
import {
  applyApiFormError,
  Form,
  FormErrorBanner,
  FormFocusInvalid,
  PasswordField,
  SubmitButton,
  TextareaField,
  TextField,
} from "#shared/ui/form";
import { Icon } from "#shared/ui/icon";
import { Separator } from "#shared/ui/separator";

const CreateListValidation = Validation.make(
  {
    ...LIST_DETAILS_VALIDATION_FIELDS,
    passphrase: {
      value: Schema.Redacted(Schema.String),
      required: "List Passphrase is required",
      rules: [
        [
          (value) => Redacted.value(value).length >= 6,
          "List Passphrase must be at least 6 characters",
        ],
        [
          (value) => Redacted.value(value).length <= 128,
          "List Passphrase must be 128 characters or fewer",
        ],
      ],
    },
  },
  { mode: "onBlur" },
);

const CreateListFormRef = Html.ref("CreateListCardForm", "form");

const CreateListMessage = UiSchema.TaggedEnum({
  ChangedName: { value: Schema.String },
  BlurredName: {},
  ChangedExchangeDate: { value: Schema.String },
  BlurredExchangeDate: {},
  ChangedBudget: { value: Schema.String },
  BlurredBudget: {},
  ChangedDescription: { value: Schema.String },
  BlurredDescription: {},
  ChangedPassphrase: { value: Schema.Redacted(Schema.String) },
  BlurredPassphrase: {},
  ToggledPassphraseReveal: {},
  Submitted: {},
  SucceededCreate: {},
  FailedCreate: {
    status: Schema.optional(Schema.Number),
    message: Schema.String,
    issues: Schema.optional(Schema.Array(ApiErrorDetailIssueSchema)),
  },
});
type CreateListMessage = typeof CreateListMessage.Type;

const CreateListArgs = {
  name: Schema.String,
  exchangeDate: Schema.String,
  budget: Schema.String,
  description: Schema.String,
  passphrase: Schema.Redacted(Schema.String),
};

class SubmitCreateList extends Command.Service<SubmitCreateList>()(
  "features/lists/SubmitCreateList",
  {
    args: CreateListArgs,
    success: CreateListMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const recentLists = yield* RecentListsStorage;
      const router = yield* Router.Router;

      return (args) =>
        api
          .createList({
            payload: {
              name: args.name.trim(),
              exchangeDate: trimToNull(args.exchangeDate),
              budget: trimToNull(args.budget),
              description: trimToNull(args.description),
              passphrase: Redacted.value(args.passphrase),
            },
          })
          .pipe(
            Effect.flatMap((created: SecretSantaList) =>
              recentLists.upsert({ id: created.id, name: created.name }).pipe(
                Effect.flatMap(() =>
                  router.push(
                    AppRoute.ListDetail({
                      params: { id: created.id },
                      search: { created: "1" },
                    }),
                  ),
                ),
                Effect.as<CreateListMessage>(CreateListMessage.SucceededCreate()),
              ),
            ),
            Effect.catch(
              (err): Effect.Effect<CreateListMessage> =>
                Effect.succeed(
                  CreateListMessage.FailedCreate(
                    extractApiFormFailure(err, {
                      fallbackMessage: "Unable to create your Secret Santa List. Please try again.",
                    }),
                  ),
                ),
            ),
          );
    }),
  );
}

const CreateListCardNoDeps = Html.component({
  name: "CreateListCard",
  restore: false,
  model: Schema.Struct({
    form: CreateListValidation.State,
    passphraseRevealed: Schema.Boolean,
    submitting: Schema.Boolean,
    formError: Schema.Option(Schema.String),
  }),
  message: CreateListMessage,
}).make({
  init: () => ({
    form: CreateListValidation.init({
      name: "",
      exchangeDate: "",
      budget: "",
      description: "",
      passphrase: Redacted.make(""),
    }),
    passphraseRevealed: false,
    submitting: false,
    formError: Option.none(),
  }),
  update: {
    ChangedName: ($, { value }) =>
      $.evolve({
        form: CreateListValidation.change("name", value),
        formError: Option.none(),
      }),
    BlurredName: ($) => $.evolve({ form: CreateListValidation.blur("name") }),
    ChangedExchangeDate: ($, { value }) =>
      $.evolve({
        form: CreateListValidation.change("exchangeDate", value),
        formError: Option.none(),
      }),
    BlurredExchangeDate: ($) => $.evolve({ form: CreateListValidation.blur("exchangeDate") }),
    ChangedBudget: ($, { value }) =>
      $.evolve({
        form: CreateListValidation.change("budget", value),
        formError: Option.none(),
      }),
    BlurredBudget: ($) => $.evolve({ form: CreateListValidation.blur("budget") }),
    ChangedDescription: ($, { value }) =>
      $.evolve({
        form: CreateListValidation.change("description", value),
        formError: Option.none(),
      }),
    BlurredDescription: ($) => $.evolve({ form: CreateListValidation.blur("description") }),
    ChangedPassphrase: ($, { value }) =>
      $.evolve({
        form: CreateListValidation.change("passphrase", value),
        formError: Option.none(),
      }),
    BlurredPassphrase: ($) => $.evolve({ form: CreateListValidation.blur("passphrase") }),
    ToggledPassphraseReveal: ($) => $.evolve({ passphraseRevealed: !$.model.passphraseRevealed }),
    Submitted: ($) => {
      if ($.model.submitting) {
        return $.model;
      }
      const nextForm = CreateListValidation.submit($.model.form);
      const validated = CreateListValidation.validate(nextForm);
      return Option.match(validated.value, {
        onNone: () =>
          $.evolve({ form: nextForm }).run(FormFocusInvalid.make({ ref: CreateListFormRef })),
        onSome: (values) =>
          $.evolve({
            form: nextForm,
            submitting: true,
            formError: Option.none(),
          }).run(SubmitCreateList.make(values)),
      });
    },
    SucceededCreate: ($) => $.evolve({ submitting: false }),
    FailedCreate: ($, { status, message, issues }) => {
      const applied = applyApiFormError(CreateListValidation, $.model.form, {
        _tag: status === 422 ? "ValidationError" : "ApiError",
        status,
        message,
        issues,
      });
      return $.evolve({
        submitting: false,
        form: applied.state,
        formError: applied.formError,
      }).run(FormFocusInvalid.make({ ref: CreateListFormRef }));
    },
  },
  view: (h, model) => {
    const validated = CreateListValidation.validate(model.form);

    return h.div.class(cardClass("min-w-0 overflow-hidden")).children(
      h.div
        .class("px-4 pt-3 bg-surface-container-low/60 border-b border-outline-variant/40")
        .children(FairyLightsGarlandIllustration(h, {})),
      h.div
        .class(cardHeaderClass())
        .children(
          h.div
            .class("flex items-center gap-2 text-primary")
            .children(
              Icon(h, Sparkles, { className: "size-5" }),
              h.h2.class(cardTitleClass()).children("Create New Secret Santa List"),
            ),
          h.p
            .class(cardDescriptionClass())
            .children(
              "Name your family gift exchange and pick a List Passphrase. Zero accounts needed.",
            ),
        ),
      h.div.class(cardContentClass()).children(
        Form(h, {
          onEmit: () => CreateListMessage.Submitted(),
          view: (form) =>
            form.root(h.form.ref(CreateListFormRef).class("space-y-4")).children(
              FormErrorBanner(h, { error: model.formError }),
              TextField(h, {
                key: "create-list-name",
                label: "List Name",
                name: "name",
                placeholder: "Guerreiro Family Christmas 2026…",
                description: "Shown on invite emails and the gift reveal screen.",
                autoComplete: "off",
                field: validated.fields.name,
                disabled: model.submitting,
                onUpdate: (value) => CreateListMessage.ChangedName({ value }),
                onBlur: CreateListMessage.BlurredName(),
              }),
              h.div.class("grid gap-4 sm:grid-cols-2").children(
                TextField(h, {
                  key: "create-list-date",
                  label: "Exchange Date (optional)",
                  name: "exchangeDate",
                  type: "date",
                  field: validated.fields.exchangeDate,
                  disabled: model.submitting,
                  onUpdate: (value) => CreateListMessage.ChangedExchangeDate({ value }),
                  onBlur: CreateListMessage.BlurredExchangeDate(),
                }),
                TextField(h, {
                  key: "create-list-budget",
                  label: "Budget (optional)",
                  name: "budget",
                  placeholder: "$40 per gift…",
                  autoComplete: "off",
                  field: validated.fields.budget,
                  disabled: model.submitting,
                  onUpdate: (value) => CreateListMessage.ChangedBudget({ value }),
                  onBlur: CreateListMessage.BlurredBudget(),
                }),
              ),
              TextareaField(h, {
                key: "create-list-description",
                label: "Holiday Message (optional)",
                name: "description",
                rows: 2,
                placeholder: "Wrap your gifts before Christmas Eve dinner…",
                field: validated.fields.description,
                disabled: model.submitting,
                onUpdate: (value) => CreateListMessage.ChangedDescription({ value }),
                onBlur: CreateListMessage.BlurredDescription(),
              }),
              PasswordField(h, {
                key: "create-list-passphrase",
                label: "List Passphrase",
                placeholder: "At least 6 characters…",
                description:
                  "Unlocks your private management page on any device. We never save it in your browser.",
                autoComplete: "new-password",
                field: validated.fields.passphrase,
                disabled: model.submitting,
                revealed: model.passphraseRevealed,
                showLabel: "Show passphrase",
                hideLabel: "Hide passphrase",
                onToggleReveal: CreateListMessage.ToggledPassphraseReveal(),
                onUpdate: (value) => CreateListMessage.ChangedPassphrase({ value }),
                onBlur: CreateListMessage.BlurredPassphrase(),
              }),
              Separator(h, {}),
              SubmitButton(h, {
                label: "Create Secret Santa List",
                submittingLabel: "Creating List…",
                submitting: model.submitting,
                className: "w-full",
              }),
            ),
        }),
      ),
    );
  },
});

export const CreateListCard = Component.provide(CreateListCardNoDeps, SubmitCreateList.layer);
