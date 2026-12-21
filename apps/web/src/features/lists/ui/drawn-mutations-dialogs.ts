import type * as Html from "@effect/ui/html/Html";
import type * as Renderer from "@effect/ui/Renderer";
import type * as Validation from "@effect/ui/Validation";
import type * as Option from "effect/Option";
import { RefreshCw, RotateCcw, Trash2, UserPlus } from "lucide";
import type { Participant } from "#shared/api/client";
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
import { Button } from "#shared/ui/button";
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
import { Form, FormErrorBanner, SubmitButton, TextField } from "#shared/ui/form";
import { Icon } from "#shared/ui/icon";
import { Spinner } from "#shared/ui/spinner";

export interface ParticipantFormFields {
  readonly name: Validation.Field<string>;
  readonly email: Validation.Field<string>;
  readonly giftHint: Validation.Field<string>;
}

export function renderAddLateParticipantDialog<Msg>(
  h: Html.H<Msg>,
  options: {
    readonly listId: string;
    readonly open: boolean;
    readonly formRef: Renderer.Ref<HTMLFormElement>;
    readonly fields: ParticipantFormFields;
    readonly submitting: boolean;
    readonly error: Option.Option<string>;
    readonly onOpenChange: (open: boolean) => Msg;
    readonly onChangeName: (value: string) => Msg;
    readonly onBlurName: Msg;
    readonly onChangeEmail: (value: string) => Msg;
    readonly onBlurEmail: Msg;
    readonly onChangeGiftHint: (value: string) => Msg;
    readonly onBlurGiftHint: Msg;
    readonly onSubmit: Msg;
  },
) {
  return Dialog(h, {
    key: `add-late-participant-dialog-${options.listId}`,
    props: { open: options.open },
    onEmit: {
      RequestedOpen: () => options.onOpenChange(true),
      RequestedClose: () => options.onOpenChange(false),
      Settled: () => undefined,
    },
    view: (dialog) =>
      h.div.class("contents").children(
        dialog.portal(h.div.class(dialogPortalClass()))?.children(
          dialog.backdrop(h.div.class(dialogBackdropClass())),
          dialog.viewport(h.div.class(dialogViewportClass())).children(
            dialog.popup(h.div.class(dialogPopupClass())).children(
              dialog.title(h.h2.class(dialogTitleClass())).children("Add Late Participant"),
              dialog
                .description(h.p.class(dialogDescriptionClass()))
                .children(
                  "Adding a Participant to a Drawn list performs a Cycle Splice—only one existing giver (preferring someone who hasn’t revealed yet) will be reassigned. We’ll email the newcomer and that single giver automatically.",
                ),
              Form(h, {
                key: `add-late-participant-form-${options.listId}`,
                onEmit: () => options.onSubmit,
                view: (form) =>
                  form
                    .root(
                      h.form
                        .ref(options.formRef)
                        .attr("data-testid", "add-late-participant-form")
                        .class("space-y-4"),
                    )
                    .children(
                      FormErrorBanner(h, { error: options.error }),
                      h.div.class("grid gap-4 sm:grid-cols-2").children(
                        TextField(h, {
                          key: "late-add-name",
                          label: "Participant Name",
                          name: "name",
                          placeholder: "Lucas Guerreiro…",
                          autoComplete: "off",
                          field: options.fields.name,
                          disabled: options.submitting,
                          onUpdate: options.onChangeName,
                          onBlur: options.onBlurName,
                        }),
                        TextField(h, {
                          key: "late-add-email",
                          label: "Email Address",
                          name: "email",
                          type: "email",
                          placeholder: "lucas@example.com…",
                          autoComplete: "off",
                          spellCheck: false,
                          field: options.fields.email,
                          disabled: options.submitting,
                          onUpdate: options.onChangeEmail,
                          onBlur: options.onBlurEmail,
                        }),
                      ),
                      TextField(h, {
                        key: "late-add-hint",
                        label: "Gift Hint (optional)",
                        name: "giftHint",
                        placeholder: "Fresh coffee beans or holiday mystery novels…",
                        description: "Shown only to the person who draws this Participant.",
                        autoComplete: "off",
                        field: options.fields.giftHint,
                        disabled: options.submitting,
                        onUpdate: options.onChangeGiftHint,
                        onBlur: options.onBlurGiftHint,
                      }),
                      h.div.class(dialogFooterClass()).children(
                        Button(h, {
                          element: dialog.close(h.button),
                          variant: "outline",
                          props: { disabled: options.submitting },
                        }).children("Cancel"),
                        SubmitButton(h, {
                          label: "Add & Splice Into Cycle",
                          submittingLabel: "Adding & Splicing…",
                          submitting: options.submitting,
                        }),
                      ),
                    ),
              }),
            ),
          ),
        ),
      ),
  });
}

export function renderEditDrawnParticipantDialog<Msg>(
  h: Html.H<Msg>,
  options: {
    readonly listId: string;
    readonly target: Participant | null;
    readonly formRef: Renderer.Ref<HTMLFormElement>;
    readonly fields: ParticipantFormFields;
    readonly emailWillRotate: boolean;
    readonly submitting: boolean;
    readonly error: Option.Option<string>;
    readonly onClose: Msg;
    readonly onChangeName: (value: string) => Msg;
    readonly onBlurName: Msg;
    readonly onChangeEmail: (value: string) => Msg;
    readonly onBlurEmail: Msg;
    readonly onChangeGiftHint: (value: string) => Msg;
    readonly onBlurGiftHint: Msg;
    readonly onSubmit: Msg;
  },
) {
  const { target } = options;

  return Dialog(h, {
    key: `edit-drawn-participant-dialog-${options.listId}`,
    props: { open: target !== null },
    onEmit: {
      RequestedOpen: () => undefined,
      RequestedClose: () => options.onClose,
      Settled: () => undefined,
    },
    view: (dialog) =>
      h.div.class("contents").children(
        dialog.portal(h.div.class(dialogPortalClass()))?.children(
          dialog.backdrop(h.div.class(dialogBackdropClass())),
          dialog.viewport(h.div.class(dialogViewportClass())).children(
            dialog.popup(h.div.class(dialogPopupClass())).children(
              dialog
                .title(h.h2.class(dialogTitleClass()))
                .children(target !== null ? `Edit ${target.name}` : "Edit Participant"),
              dialog
                .description(h.p.class(dialogDescriptionClass()))
                .children(
                  "Updating a name or gift hint saves in place with no extra emails. Changing their email address rotates their Reveal Link (revoking the old link) and emails a fresh invite to the new address.",
                ),
              Form(h, {
                key: `edit-drawn-participant-form-${target?.id ?? "none"}`,
                onEmit: () => options.onSubmit,
                view: (form) =>
                  form
                    .root(
                      h.form
                        .ref(options.formRef)
                        .attr("data-testid", "edit-drawn-participant-form")
                        .class("space-y-4"),
                    )
                    .children(
                      FormErrorBanner(h, { error: options.error }),
                      h.div.class("grid gap-4 sm:grid-cols-2").children(
                        TextField(h, {
                          key: "drawn-edit-name",
                          label: "Participant Name",
                          name: "name",
                          placeholder: "Clara Guerreiro…",
                          autoComplete: "off",
                          field: options.fields.name,
                          disabled: options.submitting,
                          onUpdate: options.onChangeName,
                          onBlur: options.onBlurName,
                        }),
                        TextField(h, {
                          key: "drawn-edit-email",
                          label: "Email Address",
                          name: "email",
                          type: "email",
                          placeholder: "clara@example.com…",
                          autoComplete: "off",
                          spellCheck: false,
                          field: options.fields.email,
                          disabled: options.submitting,
                          onUpdate: options.onChangeEmail,
                          onBlur: options.onBlurEmail,
                        }),
                      ),
                      options.emailWillRotate && target !== null
                        ? h.div
                            .attr("data-testid", "email-rotation-notice")
                            .attr("role", "status")
                            .class(
                              "rounded-xl border border-tertiary/40 bg-tertiary-container px-3.5 py-2.5 text-body-sm text-on-tertiary-container text-pretty",
                            )
                            .children(
                              `Changing email will revoke ${target.name}’s previous Reveal Link and send a fresh invite to the new address.`,
                            )
                        : undefined,
                      TextField(h, {
                        key: "drawn-edit-hint",
                        label: "Gift Hint (optional)",
                        name: "giftHint",
                        placeholder: "Warm wool socks and peppermint tea…",
                        autoComplete: "off",
                        field: options.fields.giftHint,
                        disabled: options.submitting,
                        onUpdate: options.onChangeGiftHint,
                        onBlur: options.onBlurGiftHint,
                      }),
                      h.div.class(dialogFooterClass()).children(
                        Button(h, {
                          element: dialog.close(h.button),
                          variant: "outline",
                          props: { disabled: options.submitting },
                        }).children("Cancel"),
                        SubmitButton(h, {
                          label: options.emailWillRotate
                            ? "Save & Send Fresh Invite"
                            : "Save Participant",
                          submittingLabel: "Saving…",
                          submitting: options.submitting,
                        }),
                      ),
                    ),
              }),
            ),
          ),
        ),
      ),
  });
}

export function renderRemoveDrawnParticipantDialog<Msg>(
  h: Html.H<Msg>,
  options: {
    readonly listId: string;
    readonly target: Participant | null;
    readonly affectedGiver: Participant | null;
    readonly removing: boolean;
    readonly error: Option.Option<string>;
    readonly onClose: Msg;
    readonly onConfirm: Msg;
  },
) {
  const { target, affectedGiver } = options;
  const giverHadRevealed = affectedGiver?.assignment?.revealedAt !== null;

  const description =
    target !== null && affectedGiver !== null
      ? giverHadRevealed
        ? `Removing ${target.name} revokes their Reveal Link and performs a Cycle Collapse. Only ${affectedGiver.name} will be reassigned and emailed an updated Secret Santa notice—heads up, ${affectedGiver.name} had already revealed their previous match.`
        : `Removing ${target.name} revokes their Reveal Link and performs a Cycle Collapse. Only ${affectedGiver.name} (who hasn’t revealed yet) will be reassigned and emailed an updated Secret Santa notice.`
      : target !== null
        ? `Removing ${target.name} revokes their Reveal Link and performs a Cycle Collapse affecting one existing giver.`
        : "This Participant will be removed via Cycle Collapse.";

  return AlertDialog(h, {
    key: `remove-drawn-participant-dialog-${options.listId}`,
    props: { open: target !== null },
    onEmit: {
      RequestedOpen: () => undefined,
      RequestedClose: () => options.onClose,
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
                  target !== null
                    ? `Remove “${target.name}” via Cycle Collapse?`
                    : "Remove Participant?",
                ),
              dialog.description(h.p.class(alertDialogDescriptionClass())).children(description),
              FormErrorBanner(h, { error: options.error }),
              h.div.class(alertDialogFooterClass()).children(
                Button(h, {
                  element: dialog.close(h.button),
                  variant: "outline",
                  props: { disabled: options.removing },
                }).children("Keep Participant"),
                Button(h, {
                  variant: "destructive",
                  props: { disabled: options.removing },
                  onPress: options.onConfirm,
                }).children(
                  options.removing
                    ? Spinner(h, { className: "size-4" })
                    : Icon(h, Trash2, { className: "size-4" }),
                  options.removing ? "Removing…" : "Remove & Reassign Giver",
                ),
              ),
            ),
          ),
        ),
      ),
  });
}

export function renderMinParticipantsGuidanceDialog<Msg>(
  h: Html.H<Msg>,
  options: {
    readonly listId: string;
    readonly target: Participant | null;
    readonly onClose: Msg;
    readonly onAddFirst: Msg;
    readonly onResetToDraft: Msg;
  },
) {
  const { target } = options;

  return AlertDialog(h, {
    key: `min-participants-guidance-dialog-${options.listId}`,
    props: { open: target !== null },
    onEmit: {
      RequestedOpen: () => undefined,
      RequestedClose: () => options.onClose,
      Settled: () => undefined,
    },
    view: (dialog) =>
      h.div.class("contents").children(
        dialog.portal(h.div.class(alertDialogPortalClass()))?.children(
          dialog.backdrop(h.div.class(alertDialogBackdropClass())),
          dialog.viewport(h.div.class(alertDialogViewportClass())).children(
            dialog
              .popup(
                h.div
                  .attr("data-testid", "min-participants-drawn-dialog")
                  .class(alertDialogPopupClass()),
              )
              .children(
                dialog
                  .title(h.h2.class(alertDialogTitleClass()))
                  .children("At Least 3 Participants Required"),
                dialog
                  .description(h.p.class(alertDialogDescriptionClass()))
                  .children(
                    target !== null
                      ? `A Drawn Secret Santa List requires at least 3 Participants so everyone stays in one unbroken cycle without mutual swaps. To remove ${target.name}, add another Participant first or Reset List to Draft.`
                      : "A Drawn Secret Santa List requires at least 3 Participants. Add another Participant first or Reset List to Draft.",
                  ),
                h.div.class(alertDialogFooterClass("flex-wrap")).children(
                  Button(h, {
                    element: dialog.close(h.button),
                    variant: "outline",
                  }).children("Cancel"),
                  Button(h, {
                    variant: "secondary",
                    onPress: options.onAddFirst,
                  }).children(
                    Icon(h, UserPlus, { className: "size-4" }),
                    "Add a Participant First",
                  ),
                  Button(h, {
                    variant: "destructive",
                    onPress: options.onResetToDraft,
                  }).children(Icon(h, RotateCcw, { className: "size-4" }), "Reset List to Draft"),
                ),
              ),
          ),
        ),
      ),
  });
}

export function renderRedrawListDialog<Msg>(
  h: Html.H<Msg>,
  options: {
    readonly listId: string;
    readonly open: boolean;
    readonly totalCount: number;
    readonly revealedCount: number;
    readonly submitting: boolean;
    readonly error: Option.Option<string>;
    readonly onOpenChange: (open: boolean) => Msg;
    readonly onConfirm: Msg;
  },
) {
  const revealedWarning =
    options.revealedCount > 0
      ? `Warning: ${options.revealedCount} of ${options.totalCount} ${options.revealedCount === 1 ? "Participant has" : "Participants have"} already revealed their gift!`
      : "Nobody has revealed their gift yet.";

  return AlertDialog(h, {
    key: `redraw-list-dialog-${options.listId}`,
    props: { open: options.open },
    onEmit: {
      RequestedOpen: () => options.onOpenChange(true),
      RequestedClose: () => options.onOpenChange(false),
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
                .children("Redraw All Secret Santa Assignments?"),
              dialog
                .description(h.p.class(alertDialogDescriptionClass()))
                .children(
                  `This replaces every Assignment with a fresh random cycle, immediately invalidates all prior Reveal Links, and emails updated Secret Santa notices to all ${options.totalCount} Participants. ${revealedWarning}`,
                ),
              FormErrorBanner(h, { error: options.error }),
              h.div.class(alertDialogFooterClass()).children(
                Button(h, {
                  element: dialog.close(h.button),
                  variant: "outline",
                  props: { disabled: options.submitting },
                }).children("Keep Current Draw"),
                Button(h, {
                  variant: "default",
                  props: { disabled: options.submitting },
                  onPress: options.onConfirm,
                }).children(
                  options.submitting
                    ? Spinner(h, { className: "size-4" })
                    : Icon(h, RefreshCw, { className: "size-4" }),
                  options.submitting ? "Redrawing…" : "Confirm Redraw All",
                ),
              ),
            ),
          ),
        ),
      ),
  });
}

export function renderResetToDraftDialog<Msg>(
  h: Html.H<Msg>,
  options: {
    readonly listId: string;
    readonly open: boolean;
    readonly totalCount: number;
    readonly revealedCount: number;
    readonly submitting: boolean;
    readonly error: Option.Option<string>;
    readonly onOpenChange: (open: boolean) => Msg;
    readonly onConfirm: Msg;
  },
) {
  const revealedWarning =
    options.revealedCount > 0
      ? `Warning: ${options.revealedCount} of ${options.totalCount} ${options.revealedCount === 1 ? "Participant has" : "Participants have"} already revealed their gift!`
      : "Nobody has revealed their gift yet.";

  return AlertDialog(h, {
    key: `reset-to-draft-dialog-${options.listId}`,
    props: { open: options.open },
    onEmit: {
      RequestedOpen: () => options.onOpenChange(true),
      RequestedClose: () => options.onOpenChange(false),
      Settled: () => undefined,
    },
    view: (dialog) =>
      h.div.class("contents").children(
        dialog.portal(h.div.class(alertDialogPortalClass()))?.children(
          dialog.backdrop(h.div.class(alertDialogBackdropClass())),
          dialog.viewport(h.div.class(alertDialogViewportClass())).children(
            dialog.popup(h.div.class(alertDialogPopupClass())).children(
              dialog.title(h.h2.class(alertDialogTitleClass())).children("Reset List to Draft?"),
              dialog
                .description(h.p.class(alertDialogDescriptionClass()))
                .children(
                  `This clears every Assignment and immediately revokes all existing Reveal Links so you can freely edit your roster before drawing again. ${revealedWarning}`,
                ),
              FormErrorBanner(h, { error: options.error }),
              h.div.class(alertDialogFooterClass()).children(
                Button(h, {
                  element: dialog.close(h.button),
                  variant: "outline",
                  props: { disabled: options.submitting },
                }).children("Keep Drawn List"),
                Button(h, {
                  variant: "destructive",
                  props: { disabled: options.submitting },
                  onPress: options.onConfirm,
                }).children(
                  options.submitting
                    ? Spinner(h, { className: "size-4" })
                    : Icon(h, RotateCcw, { className: "size-4" }),
                  options.submitting ? "Resetting…" : "Confirm Reset to Draft",
                ),
              ),
            ),
          ),
        ),
      ),
  });
}
