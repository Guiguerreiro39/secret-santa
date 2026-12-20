import * as Command from "@effect/ui/Command";
import * as Component from "@effect/ui/Component";
import * as Head from "@effect/ui/Head";
import * as Html from "@effect/ui/html/Html";
import * as Router from "@effect/ui/Router";
import * as UiSchema from "@effect/ui/UiSchema";
import * as View from "@effect/ui/View";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { ArrowRight, Clock, Gift, KeyRound, ShieldCheck, Trash2, Users } from "lucide";
import { CreateListCard } from "#features/lists/ui/create-list-card";
import { AmbientSnowLayer } from "#shared/illustrations/ambient-snow";
import { NorthPoleHeroIllustration } from "#shared/illustrations/north-pole-hero";
import {
  parseListIdInput,
  RecentListEntrySchema,
  RecentListsStorage,
} from "#shared/lib/recent-lists";
import { AppRoute, PRIMARY_NAV_LINKS } from "#shared/routing/routes";
import { AppShell } from "#shared/ui/app-shell";
import { Badge } from "#shared/ui/badge";
import { Button } from "#shared/ui/button";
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
import { Form } from "#shared/ui/form";
import { Icon } from "#shared/ui/icon";
import { Input } from "#shared/ui/input";
import { labelClass } from "#shared/ui/label";

const HomeMessage = UiSchema.TaggedEnum({
  LoadedRecentLists: { entries: Schema.Array(RecentListEntrySchema) },
  ChangedOpenInput: { value: Schema.String },
  SubmittedOpenList: {},
  SetOpenListDialog: { open: Schema.Boolean },
  ChangedDialogOpenInput: { value: Schema.String },
  SubmittedDialogOpenList: {},
  ClickedRemoveRecent: { id: Schema.String },
});

class LoadRecentLists extends Command.Service<LoadRecentLists>()("routes/home/LoadRecentLists", {
  success: HomeMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const storage = yield* RecentListsStorage;
      return () =>
        storage.read.pipe(Effect.map((entries) => HomeMessage.LoadedRecentLists({ entries })));
    }),
  );
}

class RemoveRecentList extends Command.Service<RemoveRecentList>()("routes/home/RemoveRecentList", {
  args: { id: Schema.String },
  success: HomeMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const storage = yield* RecentListsStorage;
      return ({ id }) =>
        storage
          .remove(id)
          .pipe(Effect.map((entries) => HomeMessage.LoadedRecentLists({ entries })));
    }),
  );
}

class NavigateToList extends Command.Service<NavigateToList>()("routes/home/NavigateToList", {
  args: { id: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const router = yield* Router.Router;
      return ({ id }) => router.push(AppRoute.ListDetail({ params: { id } }));
    }),
  );
}

const HomeCommandsLayer = Layer.mergeAll(
  LoadRecentLists.layer,
  RemoveRecentList.layer,
  NavigateToList.layer,
);

const HOW_IT_WORKS_STEPS = [
  {
    icon: KeyRound,
    title: "1. Create & Protect",
    description:
      "Name your exchange and set a List Passphrase. No user accounts or logins to manage.",
  },
  {
    icon: Users,
    title: "2. Add & Draw",
    description:
      "Add at least 3 Participants and run a single-cycle draw with zero self-draws or 2-person swaps.",
  },
  {
    icon: Gift,
    title: "3. Unwrap the Magic",
    description:
      "Everyone receives a private Reveal Link with an animated gift box while Spoiler Shield guards your match.",
  },
] as const;

const HomeRoutePageNoDeps = Html.component({
  name: "HomeRoutePage",
  model: Schema.Struct({
    recentLists: Schema.Array(RecentListEntrySchema),
    openInput: Schema.String,
    openError: Schema.Option(Schema.String),
    openListDialog: Schema.Boolean,
    dialogOpenInput: Schema.String,
    dialogOpenError: Schema.Option(Schema.String),
  }),
  message: HomeMessage,
}).make({
  init: ($) =>
    $.set({
      recentLists: [],
      openInput: "",
      openError: Option.none(),
      openListDialog: false,
      dialogOpenInput: "",
      dialogOpenError: Option.none(),
    }).run(LoadRecentLists.make()),
  update: {
    LoadedRecentLists: ($, { entries }) => $.evolve({ recentLists: entries }),
    ChangedOpenInput: ($, { value }) => $.evolve({ openInput: value, openError: Option.none() }),
    SubmittedOpenList: ($) => {
      const parsedId = parseListIdInput($.model.openInput);
      if (parsedId === null) {
        return $.evolve({
          openError: Option.some("Paste a valid Secret Santa List ID or /lists/… link."),
        });
      }
      return $.evolve({ openInput: "", openError: Option.none() }).run(
        NavigateToList.make({ id: parsedId }),
      );
    },
    SetOpenListDialog: ($, { open }) =>
      $.evolve({
        openListDialog: open,
        ...(open ? {} : { dialogOpenInput: "", dialogOpenError: Option.none() }),
      }),
    ChangedDialogOpenInput: ($, { value }) =>
      $.evolve({ dialogOpenInput: value, dialogOpenError: Option.none() }),
    SubmittedDialogOpenList: ($) => {
      const parsedId = parseListIdInput($.model.dialogOpenInput);
      if (parsedId === null) {
        return $.evolve({
          dialogOpenError: Option.some("Paste a valid Secret Santa List ID or /lists/… link."),
        });
      }
      return $.evolve({
        openListDialog: false,
        dialogOpenInput: "",
        dialogOpenError: Option.none(),
      }).run(NavigateToList.make({ id: parsedId }));
    },
    ClickedRemoveRecent: ($, { id }) => $.run(RemoveRecentList.make({ id })),
  },
  head: () => [Head.title("Family Secret Santa Workshop")],
  view: (h, model) =>
    AppShell(h, {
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
                          "Paste your unique List ID or manage link to unlock your exchange with its List Passphrase.",
                        ),
                      Form(h, {
                        onEmit: () => HomeMessage.SubmittedDialogOpenList(),
                        view: (form) =>
                          form.root(h.form.class("space-y-4")).children(
                            h.div.class("grid gap-1.5").children(
                              h.label
                                .attr("for", "dialog-open-list-id")
                                .class(labelClass())
                                .children("List ID or Manage Link"),
                              Input(h, {
                                element: h.input
                                  .attr("id", "dialog-open-list-id")
                                  .attr("type", "text")
                                  .attr("name", "dialogListId")
                                  .attr("autocomplete", "off")
                                  .attr("spellcheck", "false")
                                  .attr(
                                    "aria-invalid",
                                    Option.isSome(model.dialogOpenError) ? "true" : undefined,
                                  )
                                  .attr(
                                    "placeholder",
                                    "550e8400-e29b-41d4-a716-446655440000 or /lists/…",
                                  ),
                                props: { value: model.dialogOpenInput },
                                onUpdate: ({ value }) =>
                                  HomeMessage.ChangedDialogOpenInput({ value }),
                              }),
                              Option.isSome(model.dialogOpenError)
                                ? h.p
                                    .attr("role", "alert")
                                    .class("text-body-sm text-destructive font-medium")
                                    .children(model.dialogOpenError.value)
                                : undefined,
                            ),
                            h.div.class(dialogFooterClass()).children(
                              Button(h, {
                                element: dialog.close(h.button),
                                variant: "outline",
                              }).children("Cancel"),
                              Button(h, {
                                props: { type: "submit" },
                                variant: "default",
                              }).children(
                                "Go to List",
                                Icon(h, ArrowRight, { className: "size-4" }),
                              ),
                            ),
                          ),
                      }),
                    ),
                  ),
                ),
              ),
          }),
        ),
        children: View.toNode(
          h.div.class("relative").children(
            AmbientSnowLayer(h),
            h.div.class("relative z-20 space-y-12").children(
              // Hero + Create New Secret Santa List
              h.section
                .class("grid gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:items-start lg:gap-10")
                .children(
                  h.div.class("space-y-6 pt-1").children(
                    h.h1
                      .class(
                        "font-display text-display-lg text-foreground text-balance tracking-tight",
                      )
                      .children("Cozy Family Secret Santa, Without Spoiling the Surprise"),
                    h.p
                      .class("max-w-prose text-body-lg text-on-surface-variant text-pretty")
                      .children(
                        "Spin up a passphrase-protected Secret Santa List in seconds, run a single-cycle draw, email every relative an animated gift reveal link, and handle latecomers effortlessly.",
                      ),
                    h.div
                      .class("flex flex-wrap items-center gap-2")
                      .children(
                        Badge(h, { variant: "secondary" }).children("Zero Accounts Required"),
                        Badge(h, { variant: "tertiary" }).children("Spoiler Shield Built In"),
                      ),
                    h.div.class("pt-1").children(
                      NorthPoleHeroIllustration(h, {
                        label:
                          "Snowy North Pole village under twinkling stars with Santa's sleigh flying overhead",
                      }),
                    ),
                  ),
                  CreateListCard(h, { key: "create-list-card" }),
                ),

              // How It Works 3-Step Strip
              h.section
                .attr("aria-labelledby", "how-it-works-heading")
                .class(
                  "rounded-2xl border border-outline-variant/50 bg-surface-container-low p-6 sm:p-8",
                )
                .children(
                  h.h2
                    .attr("id", "how-it-works-heading")
                    .class("font-display text-headline-md text-foreground mb-6")
                    .children("How Your Exchange Works"),
                  h.ol
                    .class(
                      "grid gap-6 md:grid-cols-3 md:gap-0 md:divide-x md:divide-outline-variant/60",
                    )
                    .children(
                      ...HOW_IT_WORKS_STEPS.map((step, index) =>
                        h.li
                          .key(`step-${index}`)
                          .class(
                            index === 0
                              ? "space-y-2 md:pr-6"
                              : index === 1
                                ? "space-y-2 md:px-6"
                                : "space-y-2 md:pl-6",
                          )
                          .children(
                            h.div
                              .class(
                                "inline-flex size-10 items-center justify-center rounded-xl bg-primary-container text-on-primary-container",
                              )
                              .children(Icon(h, step.icon, { className: "size-5" })),
                            h.h3
                              .class("font-display text-title-md text-foreground")
                              .children(step.title),
                            h.p
                              .class("text-body-sm text-on-surface-variant text-pretty")
                              .children(step.description),
                          ),
                      ),
                    ),
                ),

              // Open Existing List + Recent Lists on This Device
              h.section
                .attr("aria-label", "Return to an existing Secret Santa List")
                .class("grid gap-6 lg:grid-cols-2 lg:items-start")
                .children(
                  // Open Existing List
                  h.div
                    .attr("data-testid", "open-existing-list-card")
                    .class(cardClass())
                    .children(
                      h.div
                        .class(cardHeaderClass())
                        .children(
                          h.div
                            .class("flex items-center gap-2 text-secondary")
                            .children(
                              Icon(h, KeyRound, { className: "size-5" }),
                              h.h2.class(cardTitleClass()).children("Open Existing List"),
                            ),
                          h.p
                            .class(cardDescriptionClass())
                            .children(
                              "Already started an exchange? Paste your List ID or full manage link below.",
                            ),
                        ),
                      h.div.class(cardContentClass()).children(
                        Form(h, {
                          onEmit: () => HomeMessage.SubmittedOpenList(),
                          view: (form) =>
                            form.root(h.form.class("space-y-3")).children(
                              h.div.class("grid gap-1.5").children(
                                h.label
                                  .attr("for", "inline-open-list-id")
                                  .class(labelClass())
                                  .children("List ID or Manage URL"),
                                h.div.class("flex flex-col gap-2.5 sm:flex-row").children(
                                  Input(h, {
                                    element: h.input
                                      .attr("id", "inline-open-list-id")
                                      .attr("type", "text")
                                      .attr("name", "openListId")
                                      .attr("autocomplete", "off")
                                      .attr("spellcheck", "false")
                                      .attr(
                                        "aria-invalid",
                                        Option.isSome(model.openError) ? "true" : undefined,
                                      )
                                      .attr("placeholder", "Paste UUID or /lists/… URL…"),
                                    props: { value: model.openInput },
                                    className: "flex-1",
                                    onUpdate: ({ value }) =>
                                      HomeMessage.ChangedOpenInput({ value }),
                                  }),
                                  Button(h, {
                                    props: { type: "submit" },
                                    variant: "secondary",
                                    className: "shrink-0",
                                  }).children(
                                    "Open List",
                                    Icon(h, ArrowRight, { className: "size-4" }),
                                  ),
                                ),
                                Option.isSome(model.openError)
                                  ? h.p
                                      .attr("role", "alert")
                                      .class("text-body-sm text-destructive font-medium")
                                      .children(model.openError.value)
                                  : undefined,
                              ),
                            ),
                        }),
                      ),
                    ),

                  // Recent Lists on This Device
                  h.div.class(cardClass()).children(
                    h.div
                      .class(cardHeaderClass())
                      .children(
                        h.div
                          .class("flex items-center justify-between gap-2")
                          .children(
                            h.div
                              .class("flex items-center gap-2 text-tertiary")
                              .children(
                                Icon(h, Clock, { className: "size-5" }),
                                h.h2
                                  .class(cardTitleClass())
                                  .children("Recent Lists on This Device"),
                              ),
                          ),
                        h.p
                          .class(cardDescriptionClass("inline-flex items-center gap-1.5"))
                          .children(
                            Icon(h, ShieldCheck, { className: "size-4 text-secondary shrink-0" }),
                            "Saves only list ID & name locally—your List Passphrase is never stored.",
                          ),
                      ),
                    h.div.class(cardContentClass()).children(
                      model.recentLists.length === 0
                        ? h.p
                            .class(
                              "rounded-xl border border-dashed border-outline-variant bg-surface-container-low px-4 py-5 text-body-sm text-on-surface-variant",
                            )
                            .children(
                              "No recent Secret Santa Lists on this browser yet. Lists you create or unlock appear here automatically.",
                            )
                        : h.ul.class("space-y-2.5").children(
                            ...model.recentLists.map((entry) =>
                              h.li
                                .key(entry.id)
                                .class(
                                  "flex items-center justify-between gap-3 rounded-xl border border-outline-variant/60 bg-surface-container-low px-3.5 py-2.5 transition-colors hover:bg-surface-container",
                                )
                                .children(
                                  h.a
                                    .attr(
                                      "href",
                                      AppRoute.ListDetail.href({ params: { id: entry.id } }),
                                    )
                                    .class(
                                      "min-w-0 flex-1 rounded-lg focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                                    )
                                    .children(
                                      h.span
                                        .class(
                                          "block truncate text-body-md font-semibold text-foreground",
                                        )
                                        .children(entry.name),
                                      h.span
                                        .attr("translate", "no")
                                        .class(
                                          "block truncate font-mono text-xs text-on-surface-variant",
                                        )
                                        .children(entry.id),
                                    ),
                                  Button(h, {
                                    variant: "ghost",
                                    size: "icon",
                                  })
                                    .attr("aria-label", `Remove ${entry.name} from recent lists`)
                                    .on("click", HomeMessage.ClickedRemoveRecent({ id: entry.id }))
                                    .children(Icon(h, Trash2, { className: "size-4" })),
                                ),
                            ),
                          ),
                    ),
                  ),
                ),
            ),
          ),
        ),
      },
    }),
});

export const HomeRoutePage = Component.provide(HomeRoutePageNoDeps, HomeCommandsLayer);
