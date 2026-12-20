import * as Html from "@effect/ui/html/Html";
import * as HtmlLocator from "@effect/ui/html/testing/HtmlLocator";
import * as HtmlPlay from "@effect/ui/html/testing/HtmlPlay";
import * as HtmlScene from "@effect/ui/html/testing/HtmlScene";
import * as Locator from "@effect/ui/testing/Locator";
import * as TestHost from "@effect/ui/testing/TestHost";
import * as UiSchema from "@effect/ui/UiSchema";
import { describe, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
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
import { Badge } from "#shared/ui/badge";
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
import { Separator } from "#shared/ui/separator";
import { Switch, switchRootClass, switchThumbClass } from "#shared/ui/switch";

describe("shared/ui retained Secret Santa primitives", () => {
  it.effect("renders Separator, Badge, Alert, and interactive Switch via HtmlScene", () =>
    Effect.gen(function* () {
      const Msg = UiSchema.TaggedEnum({
        ToggledShield: { checked: Schema.Boolean },
      });

      const Harness = Html.component({
        name: "FestivePrimitivesHarness",
        model: Schema.Struct({ shield: Schema.Boolean }),
        message: Msg,
      }).make({
        init: () => ({ shield: true }),
        update: {
          ToggledShield: ($, { checked }) => $.evolve({ shield: checked }),
        },
        view: (h, model) =>
          h.div.children(
            Badge(h, { variant: "secondary" }).children("Draft"),
            Alert(h, {
              variant: "info",
              title: "Spoiler Shield",
              children: "Pairings stay hidden until you peek.",
            }),
            Separator(h, { props: { orientation: "vertical" } }),
            Switch(h, {
              props: { checked: model.shield },
              onToggle: ({ checked }) => Msg.ToggledShield({ checked }),
              view: (sw) =>
                sw
                  .root(h.button.class(switchRootClass()).attr("aria-label", "Spoiler Shield"))
                  .children(sw.thumb(h.span.class(switchThumbClass()))),
            }),
            h.p.attr("data-testid", "shield-state").children(model.shield ? "masked" : "visible"),
          ),
      });

      const scene = yield* HtmlScene.make(Harness, {});

      scene
        .expect(HtmlLocator.role("separator"))
        .toHaveAttribute("aria-orientation", "vertical")
        .expect(Locator.testId("shield-state"))
        .toHaveText("masked")
        .click(HtmlLocator.role("switch", { name: "Spoiler Shield" }))
        .expect(Locator.testId("shield-state"))
        .toHaveText("visible");
    }).pipe(Effect.scoped),
  );

  it.effect("opens and closes Dialog and AlertDialog via triggers and close actions", () =>
    Effect.gen(function* () {
      const Msg = UiSchema.TaggedEnum({
        SetDialog: { open: Schema.Boolean },
        SetAlertDialog: { open: Schema.Boolean },
      });

      const Harness = Html.component({
        name: "OverlaysHarness",
        model: Schema.Struct({
          dialogOpen: Schema.Boolean,
          alertOpen: Schema.Boolean,
        }),
        message: Msg,
      }).make({
        init: () => ({ dialogOpen: false, alertOpen: false }),
        update: {
          SetDialog: ($, { open }) => $.evolve({ dialogOpen: open }),
          SetAlertDialog: ($, { open }) => $.evolve({ alertOpen: open }),
        },
        view: (h, model) =>
          h.div.children(
            Dialog(h, {
              key: "demo-dialog",
              props: { open: model.dialogOpen },
              onEmit: {
                RequestedOpen: () => Msg.SetDialog({ open: true }),
                RequestedClose: () => Msg.SetDialog({ open: false }),
                Settled: () => undefined,
              },
              view: (dialog) =>
                h.div.children(
                  Button(h, { element: dialog.trigger(h.button), variant: "outline" }).children(
                    "Open Dialog",
                  ),
                  dialog
                    .portal(h.div.class(dialogPortalClass()))
                    ?.children(
                      dialog.backdrop(h.div.class(dialogBackdropClass())),
                      dialog
                        .viewport(h.div.class(dialogViewportClass()))
                        .children(
                          dialog
                            .popup(h.div.class(dialogPopupClass()))
                            .children(
                              dialog
                                .title(h.h2.class(dialogTitleClass()))
                                .children("Create Secret Santa List"),
                              dialog
                                .description(h.p.class(dialogDescriptionClass()))
                                .children("Name your family exchange."),
                              h.div
                                .class(dialogFooterClass())
                                .children(
                                  Button(h, { element: dialog.close(h.button) }).children(
                                    "Close Dialog",
                                  ),
                                ),
                            ),
                        ),
                    ),
                ),
            }),
            AlertDialog(h, {
              key: "demo-alert-dialog",
              props: { open: model.alertOpen },
              onEmit: {
                RequestedOpen: () => Msg.SetAlertDialog({ open: true }),
                RequestedClose: () => Msg.SetAlertDialog({ open: false }),
                Settled: () => undefined,
              },
              view: (dialog) =>
                h.div.children(
                  Button(h, { element: dialog.trigger(h.button), variant: "destructive" }).children(
                    "Reset to Draft",
                  ),
                  dialog
                    .portal(h.div.class(alertDialogPortalClass()))
                    ?.children(
                      dialog.backdrop(h.div.class(alertDialogBackdropClass())),
                      dialog
                        .viewport(h.div.class(alertDialogViewportClass()))
                        .children(
                          dialog
                            .popup(h.div.class(alertDialogPopupClass()))
                            .children(
                              dialog
                                .title(h.h2.class(alertDialogTitleClass()))
                                .children("Confirm Reset"),
                              dialog
                                .description(h.p.class(alertDialogDescriptionClass()))
                                .children("All current Reveal Links will be revoked."),
                              h.div
                                .class(alertDialogFooterClass())
                                .children(
                                  Button(h, { element: dialog.close(h.button) }).children("Cancel"),
                                ),
                            ),
                        ),
                    ),
                ),
            }),
          ),
      });

      const play = yield* HtmlPlay.make(Harness, {});

      yield* play.click(HtmlLocator.role("button", { name: "Open Dialog" }));
      yield* play.expect(Locator.text("Create Secret Santa List")).toExist();
      yield* play.click(HtmlLocator.role("button", { name: "Close Dialog" }));
      yield* play.expect(Locator.text("Create Secret Santa List")).toBeAbsent();

      yield* play.click(HtmlLocator.role("button", { name: "Reset to Draft" }));
      yield* play.expect(Locator.text("Confirm Reset")).toExist();
      yield* play.click(HtmlLocator.role("button", { name: "Cancel" }));
      yield* play.expect(Locator.text("Confirm Reset")).toBeAbsent();
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer())),
  );
});
