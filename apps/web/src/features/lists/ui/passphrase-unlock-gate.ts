import * as Command from "@effect/ui/Command";
import * as Component from "@effect/ui/Component";
import * as Html from "@effect/ui/html/Html";
import * as UiSchema from "@effect/ui/UiSchema";
import * as Validation from "@effect/ui/Validation";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { Home, KeyRound, Lock } from "lucide";
import { extractApiFormFailure } from "#features/lists/model/list-form";
import { ApiClient, SecretSantaListSchema } from "#shared/api/client";
import { ApiErrorDetailIssueSchema } from "#shared/api/errors";
import { FairyLightsGarlandIllustration } from "#shared/illustrations/fairy-lights-garland";
import { cn } from "#shared/lib/cn";
import { RecentListsStorage } from "#shared/lib/recent-lists";
import { AppRoute } from "#shared/routing/routes";
import { Badge } from "#shared/ui/badge";
import { buttonVariants } from "#shared/ui/button";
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
} from "#shared/ui/form";
import { Icon } from "#shared/ui/icon";
import { Separator } from "#shared/ui/separator";

const UnlockValidation = Validation.make(
  {
    passphrase: {
      value: Schema.Redacted(Schema.String),
      required: "Enter the List Passphrase to unlock",
    },
  },
  { mode: "onSubmit" },
);

const UnlockFormRef = Html.ref("PassphraseUnlockGateForm", "form");

export const PassphraseUnlockGateProps = Schema.Struct({
  listId: Schema.String,
});

export const PassphraseUnlockGateEvents = UiSchema.TaggedEnum({
  Unlocked: { list: SecretSantaListSchema },
  ListMissing: {},
});

const UnlockGateMessage = UiSchema.TaggedEnum({
  ChangedPassphrase: { value: Schema.Redacted(Schema.String) },
  ToggledReveal: {},
  Submitted: {},
  SucceededUnlock: { listId: Schema.String, list: SecretSantaListSchema },
  ReportedMissing: { listId: Schema.String },
  FailedUnlock: {
    listId: Schema.String,
    status: Schema.optional(Schema.Number),
    message: Schema.String,
    issues: Schema.optional(Schema.Array(ApiErrorDetailIssueSchema)),
  },
});
type UnlockGateMessage = typeof UnlockGateMessage.Type;

class SubmitUnlockList extends Command.Service<SubmitUnlockList>()(
  "features/lists/SubmitUnlockList",
  {
    args: {
      listId: Schema.String,
      passphrase: Schema.Redacted(Schema.String),
    },
    success: UnlockGateMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;
      const recentLists = yield* RecentListsStorage;

      return ({ listId, passphrase }) =>
        api
          .unlockList(listId, {
            payload: { passphrase: Redacted.value(passphrase) },
          })
          .pipe(
            Effect.flatMap((list) =>
              recentLists
                .upsert({ id: list.id, name: list.name })
                .pipe(
                  Effect.as<UnlockGateMessage>(UnlockGateMessage.SucceededUnlock({ listId, list })),
                ),
            ),
            Effect.catch((err): Effect.Effect<UnlockGateMessage> => {
              if (err._tag === "NotFoundError") {
                return Effect.succeed(UnlockGateMessage.ReportedMissing({ listId }));
              }
              return Effect.succeed(
                UnlockGateMessage.FailedUnlock({
                  listId,
                  ...extractApiFormFailure(err, {
                    fallbackMessage: "Could not unlock this Secret Santa List. Please try again.",
                    rateLimitMessage:
                      "Too many passphrase attempts. Please wait a minute and try again.",
                  }),
                }),
              );
            }),
          );
    }),
  );
}

const PassphraseUnlockGateNoDeps = Html.component({
  name: "PassphraseUnlockGate",
  props: PassphraseUnlockGateProps,
  restore: false,
  model: Schema.Struct({
    form: UnlockValidation.State,
    revealed: Schema.Boolean,
    submitting: Schema.Boolean,
    formError: Schema.Option(Schema.String),
  }),
  message: UnlockGateMessage,
  events: PassphraseUnlockGateEvents,
}).make({
  init: () => ({
    form: UnlockValidation.init({
      passphrase: Redacted.make(""),
    }),
    revealed: false,
    submitting: false,
    formError: Option.none(),
  }),
  update: {
    ChangedPassphrase: ($, { value }) =>
      $.evolve({
        form: UnlockValidation.change("passphrase", value),
        formError: Option.none(),
      }),
    ToggledReveal: ($) => $.evolve({ revealed: !$.model.revealed }),
    Submitted: ($) => {
      if ($.model.submitting) {
        return $.model;
      }
      const nextForm = UnlockValidation.submit($.model.form);
      const validated = UnlockValidation.validate(nextForm);
      return Option.match(validated.value, {
        onNone: () =>
          $.evolve({ form: nextForm }).run(FormFocusInvalid.make({ ref: UnlockFormRef })),
        onSome: ({ passphrase }) =>
          $.evolve({
            form: nextForm,
            submitting: true,
            formError: Option.none(),
          }).run(SubmitUnlockList.make({ listId: $.props.listId, passphrase })),
      });
    },
    SucceededUnlock: ($, { listId, list }) => {
      if (listId !== $.props.listId) {
        return $.model;
      }
      return $.set({
        form: UnlockValidation.init({ passphrase: Redacted.make("") }),
        revealed: false,
        submitting: false,
        formError: Option.none(),
      }).emit(PassphraseUnlockGateEvents.Unlocked({ list }));
    },
    ReportedMissing: ($, { listId }) => {
      if (listId !== $.props.listId) {
        return $.model;
      }
      return $.evolve({ submitting: false }).emit(PassphraseUnlockGateEvents.ListMissing());
    },
    FailedUnlock: ($, { listId, status, message, issues }) => {
      if (listId !== $.props.listId) {
        return $.model;
      }
      const applied = applyApiFormError(UnlockValidation, $.model.form, {
        _tag: status === 422 ? "ValidationError" : "ApiError",
        status,
        message,
        issues,
      });
      return $.evolve({
        submitting: false,
        form: applied.state,
        formError: applied.formError,
      }).run(FormFocusInvalid.make({ ref: UnlockFormRef }));
    },
  },
  view: (h, model) => {
    const validated = UnlockValidation.validate(model.form);

    return h.section
      .class("mx-auto flex max-w-lg flex-col items-center justify-center py-8")
      .children(
        h.div.class(cardClass("w-full overflow-hidden")).children(
          h.div
            .class("px-4 pt-3 bg-surface-container-low/60 border-b border-outline-variant/40")
            .children(FairyLightsGarlandIllustration(h, {})),
          h.div.class(cardHeaderClass("text-center items-center")).children(
            h.div
              .class(
                "mx-auto mb-2 flex size-12 items-center justify-center rounded-2xl bg-primary-container text-on-primary-container",
              )
              .children(Icon(h, Lock, { className: "size-6" })),
            h.h1
              .class(cardTitleClass("text-headline-md text-balance"))
              .children("Unlock Secret Santa List"),
            h.p
              .class(cardDescriptionClass("text-pretty max-w-md"))
              .children(
                "This family exchange is kept private until you enter the List Passphrase chosen by the Organizer.",
              ),
            h.div.class("pt-1").children(
              Badge(h, {
                variant: "outline",
                className: "font-mono text-xs normal-case tracking-normal max-w-full truncate",
              })
                .attr("translate", "no")
                .children(h.props.listId),
            ),
          ),
          h.div.class(cardContentClass()).children(
            Form(h, {
              onEmit: () => UnlockGateMessage.Submitted(),
              view: (form) =>
                form.root(h.form.ref(UnlockFormRef).class("space-y-4")).children(
                  FormErrorBanner(h, { error: model.formError }),
                  PasswordField(h, {
                    key: `unlock-passphrase-${h.props.listId}`,
                    label: "List Passphrase",
                    placeholder: "Enter your List Passphrase…",
                    autoComplete: "current-password",
                    field: validated.fields.passphrase,
                    disabled: model.submitting,
                    revealed: model.revealed,
                    showLabel: "Show passphrase",
                    hideLabel: "Hide passphrase",
                    onToggleReveal: UnlockGateMessage.ToggledReveal(),
                    onUpdate: (value) => UnlockGateMessage.ChangedPassphrase({ value }),
                  }),
                  SubmitButton(h, {
                    label: "Unlock List",
                    submittingLabel: "Unlocking…",
                    submitting: model.submitting,
                    className: "w-full",
                  }),
                ),
            }),
            Separator(h, { className: "my-5" }),
            h.div.class("flex flex-wrap items-center justify-between gap-2 text-body-sm").children(
              h.span
                .class("inline-flex items-center gap-1.5 text-on-surface-variant")
                .children(
                  Icon(h, KeyRound, { className: "size-4 text-secondary" }),
                  "Organizer access only",
                ),
              h.a
                .attr("href", AppRoute.Home.href())
                .class(cn(buttonVariants({ variant: "ghost", size: "sm" })))
                .children(Icon(h, Home, { className: "size-4" }), "Back to North Pole"),
            ),
          ),
        ),
      );
  },
});

export const PassphraseUnlockGate = Component.provide(
  PassphraseUnlockGateNoDeps,
  SubmitUnlockList.layer,
);
