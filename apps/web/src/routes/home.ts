import * as Head from "@effect/ui/Head";
import * as Html from "@effect/ui/html/Html";
import * as UiSchema from "@effect/ui/UiSchema";
import * as Validation from "@effect/ui/Validation";
import * as View from "@effect/ui/View";
import * as Schema from "effect/Schema";
import { EyeOff, KeyRound, Mail, Sparkles } from "lucide";
import { PRIMARY_NAV_LINKS } from "#shared/routing/routes";
import { Alert } from "#shared/ui/alert";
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
import { Button } from "#shared/ui/button";
import {
  cardClass,
  cardContentClass,
  cardDescriptionClass,
  cardFooterClass,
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
import { Form, SubmitButton, SwitchField, TextareaField, TextField } from "#shared/ui/form";
import { Icon } from "#shared/ui/icon";
import { inputClass } from "#shared/ui/input";
import { labelClass } from "#shared/ui/label";
import { Separator } from "#shared/ui/separator";
import { Skeleton } from "#shared/ui/skeleton";
import { Spinner } from "#shared/ui/spinner";

const PreviewFormValidation = Validation.make(
  {
    listName: {},
    holidayNote: {},
    spoilerShield: {
      value: Schema.Boolean,
    },
  },
  { mode: "onBlur" },
);

const HomeMessage = UiSchema.TaggedEnum({
  ChangedListName: { value: Schema.String },
  ChangedMessage: { value: Schema.String },
  ToggledSpoilerShield: { checked: Schema.Boolean },
  SetOpenListDialog: { open: Schema.Boolean },
  SetResetNoticeOpen: { open: Schema.Boolean },
});

export const HomeRoutePage = Html.component({
  name: "HomeRoutePage",
  model: Schema.Struct({
    form: PreviewFormValidation.State,
    openListDialog: Schema.Boolean,
    resetNoticeOpen: Schema.Boolean,
  }),
  message: HomeMessage,
}).make({
  init: () => ({
    form: PreviewFormValidation.init({
      listName: "",
      holidayNote: "",
      spoilerShield: true,
    }),
    openListDialog: false,
    resetNoticeOpen: false,
  }),
  update: {
    ChangedListName: ($, { value }) =>
      $.evolve({ form: PreviewFormValidation.change("listName", value) }),
    ChangedMessage: ($, { value }) =>
      $.evolve({ form: PreviewFormValidation.change("holidayNote", value) }),
    ToggledSpoilerShield: ($, { checked }) =>
      $.evolve({ form: PreviewFormValidation.change("spoilerShield", checked) }),
    SetOpenListDialog: ($, { open }) => $.evolve({ openListDialog: open }),
    SetResetNoticeOpen: ($, { open }) => $.evolve({ resetNoticeOpen: open }),
  },
  head: () => [Head.title("Family Secret Santa Workshop")],
  view: (h, model) => {
    const validated = PreviewFormValidation.validate(model.form);
    const spoilerShieldEnabled = validated.fields.spoilerShield.value;

    return AppShell(h, {
      props: {
        activeRouteTag: "Home",
        currentPath: "/",
        navLinks: PRIMARY_NAV_LINKS,
      },
      slots: {
        actions: View.toNode(
          Dialog(h, {
            key: "open-existing-list-dialog",
            props: { open: model.openListDialog },
            onEmit: {
              RequestedOpen: () => HomeMessage.SetOpenListDialog({ open: true }),
              RequestedClose: () => HomeMessage.SetOpenListDialog({ open: false }),
              Settled: () => undefined,
            },
            view: (dialog) =>
              h.div.children(
                Button(h, {
                  element: dialog.trigger(h.button),
                  variant: "outline",
                  size: "sm",
                }).children(Icon(h, KeyRound, { className: "size-4" }), "Open List"),
                dialog.portal(h.div.class(dialogPortalClass()))?.children(
                  dialog.backdrop(h.div.class(dialogBackdropClass())),
                  dialog.viewport(h.div.class(dialogViewportClass())).children(
                    dialog.popup(h.div.class(dialogPopupClass())).children(
                      dialog
                        .title(h.h2.class(dialogTitleClass()))
                        .children("Open an Existing Secret Santa List"),
                      dialog
                        .description(h.p.class(dialogDescriptionClass()))
                        .children(
                          "Paste your unique list ID or bookmark link to unlock your management page with your List Passphrase.",
                        ),
                      h.div
                        .class("space-y-2")
                        .children(
                          h.label
                            .attr("for", "open-list-id")
                            .class(labelClass())
                            .children("List ID"),
                          h.input
                            .attr("id", "open-list-id")
                            .attr("type", "text")
                            .attr("placeholder", "e.g. 550e8400-e29b-41d4-a716-446655440000")
                            .class(inputClass()),
                        ),
                      h.div.class(dialogFooterClass()).children(
                        Button(h, {
                          element: dialog.close(h.button),
                          variant: "outline",
                        }).children("Close"),
                      ),
                    ),
                  ),
                ),
              ),
          }),
        ),
        children: View.toNode(
          h.div.class("space-y-10").children(
            h.section.class("grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-start").children(
              h.div.class("space-y-6 pt-2").children(
                h.div
                  .class("flex flex-wrap items-center gap-2")
                  .children(
                    Badge(h, { variant: "secondary" }).children("Zero Accounts Required"),
                    Badge(h, { variant: "tertiary" }).children("Spoiler Shield On"),
                  ),
                h.h1
                  .class("font-display text-display-lg text-foreground text-balance tracking-tight")
                  .children("Cozy Family Secret Santa, Without Spoiling the Surprise"),
                h.p
                  .class("max-w-xl text-body-lg text-on-surface-variant text-pretty")
                  .children(
                    "Spin up a passphrase-protected Secret Santa List in seconds, run a single-cycle draw, email every relative a private gift-unwrapping link, and handle latecomers painlessly.",
                  ),
                Alert(h, {
                  variant: "info",
                  title: "North Pole Workshop Ready",
                  children:
                    "Cozy Storybook North Pole tokens, Snowy Morning light mode, and Christmas Eve Hearth dark mode are active.",
                }),
                h.div
                  .class(
                    "flex items-center gap-3 rounded-2xl border border-outline-variant/50 bg-surface-container-low px-5 py-4",
                  )
                  .children(
                    Icon(h, EyeOff, { className: "size-5 text-secondary shrink-0" }),
                    h.div.children(
                      h.p
                        .class("text-body-sm font-semibold text-foreground")
                        .children("Spoiler Shield Status"),
                      h.p
                        .class("text-body-sm text-on-surface-variant")
                        .children(
                          spoilerShieldEnabled
                            ? "Assignments stay hidden until you choose to peek."
                            : "Assignments visible for organizer troubleshooting.",
                        ),
                    ),
                  ),
              ),
              h.div.class(cardClass()).children(
                h.div
                  .class(cardHeaderClass())
                  .children(
                    h.div
                      .class("flex items-center gap-2 text-primary")
                      .children(
                        Icon(h, Sparkles, { className: "size-5" }),
                        h.h2.class(cardTitleClass()).children("Start Your Secret Santa List"),
                      ),
                    h.p
                      .class(cardDescriptionClass())
                      .children(
                        "Name your family gift exchange and add a cozy holiday note. Full passphrase creation wires up next.",
                      ),
                  ),
                h.div.class(cardContentClass()).children(
                  Form(h, {
                    onEmit: () => HomeMessage.SetResetNoticeOpen({ open: true }),
                    view: (form) =>
                      form.root(h.form.class("space-y-4")).children(
                        TextField(h, {
                          key: "list-name",
                          label: "Exchange Name",
                          name: "listName",
                          placeholder: "Guerreiro Family Christmas 2026",
                          description: "Shown on invite emails and the gift reveal screen.",
                          field: validated.fields.listName,
                          onUpdate: (value) => HomeMessage.ChangedListName({ value }),
                        }),
                        TextareaField(h, {
                          key: "holiday-note",
                          label: "Holiday Message (optional)",
                          name: "holidayNote",
                          rows: 3,
                          placeholder: "Gifts under $40! Wrap them before Christmas Eve dinner.",
                          field: validated.fields.holidayNote,
                          onUpdate: (value) => HomeMessage.ChangedMessage({ value }),
                        }),
                        SwitchField(h, {
                          key: "spoiler-shield",
                          label: "Spoiler Shield Preview",
                          description: "Keep pairings masked by default on the management view.",
                          field: validated.fields.spoilerShield,
                          onToggle: (checked) => HomeMessage.ToggledSpoilerShield({ checked }),
                        }),
                        Separator(h, {}),
                        h.div.class("flex flex-wrap items-center justify-between gap-3").children(
                          SubmitButton(h, {
                            label: "Preview Workshop",
                            submittingLabel: "Opening…",
                            submitting: false,
                          }),
                          h.span
                            .class(
                              "inline-flex items-center gap-2 text-body-sm text-on-surface-variant",
                            )
                            .children(
                              Icon(h, Mail, { className: "size-4 text-secondary" }),
                              "Private Reveal Links via Email",
                            ),
                        ),
                      ),
                  }),
                ),
                h.div
                  .class(cardFooterClass("justify-between border-t border-outline-variant/40 pt-4"))
                  .children(
                    h.div
                      .class("flex items-center gap-2 text-label-md text-on-surface-variant")
                      .children(
                        Spinner(h, { className: "size-3.5 text-tertiary" }),
                        "Santa's workshop theme ready",
                      ),
                    Skeleton(h, "h-4 w-20 rounded-full"),
                  ),
              ),
            ),
            AlertDialog(h, {
              key: "workshop-preview-alert",
              props: { open: model.resetNoticeOpen },
              onEmit: {
                RequestedOpen: () => HomeMessage.SetResetNoticeOpen({ open: true }),
                RequestedClose: () => HomeMessage.SetResetNoticeOpen({ open: false }),
                Settled: () => undefined,
              },
              view: (dialog) =>
                h.div.children(
                  dialog.portal(h.div.class(alertDialogPortalClass()))?.children(
                    dialog.backdrop(h.div.class(alertDialogBackdropClass())),
                    dialog.viewport(h.div.class(alertDialogViewportClass())).children(
                      dialog.popup(h.div.class(alertDialogPopupClass())).children(
                        dialog
                          .title(h.h2.class(alertDialogTitleClass()))
                          .children("Workshop Foundation Ready"),
                        dialog
                          .description(h.p.class(alertDialogDescriptionClass()))
                          .children(
                            "Your Cozy Storybook North Pole design system and monorepo shell are online. List creation and passphrase protection arrive in the next slice.",
                          ),
                        h.div.class(alertDialogFooterClass()).children(
                          Button(h, {
                            element: dialog.close(h.button),
                            variant: "default",
                          }).children("Sounds Festive"),
                        ),
                      ),
                    ),
                  ),
                ),
            }),
          ),
        ),
      },
    });
  },
});
