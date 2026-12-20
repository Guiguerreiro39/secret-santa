import * as Html from "@effect/ui/html/Html";
import * as UiSchema from "@effect/ui/UiSchema";
import * as Schema from "effect/Schema";
import { Check, Monitor, Moon, Sun } from "lucide";
import { isThemeMode, type ThemeMode } from "#shared/lib/theme";
import { Button } from "#shared/ui/button";
import { Icon } from "#shared/ui/icon";
import {
  Menu,
  MenuEvents,
  menuGroupLabelClass,
  menuItemClass,
  menuPopupClass,
  menuPositionerClass,
} from "#shared/ui/menu";
import { ThemeProvider, ThemeProviderMessage } from "#shared/ui/theme-provider";

const MODE_OPTIONS: ReadonlyArray<{ readonly id: ThemeMode; readonly label: string }> = [
  { id: "light", label: "Snowy Morning" },
  { id: "dark", label: "Christmas Eve Hearth" },
  { id: "system", label: "System" },
];

const ThemeSwitcherMessage = UiSchema.TaggedEnum({
  RequestedOpenMenu: {},
  RequestedCloseMenu: {},
  PickedMenuItem: { value: Schema.String },
});

export const ThemeSwitcher = Html.component({
  name: "ThemeSwitcher",
  model: Schema.Struct({
    open: Schema.Boolean,
  }),
  message: ThemeSwitcherMessage,
  reads: { provider: ThemeProvider },
}).make({
  init: () => ({ open: false }),
  update: {
    RequestedOpenMenu: ($) => $.evolve({ open: true }),
    RequestedCloseMenu: ($) => $.evolve({ open: false }),
    PickedMenuItem: ($, { value }) => {
      if (value.startsWith("mode:")) {
        const rawMode = value.slice(5);
        if (isThemeMode(rawMode)) {
          return $.evolve({ open: false }).send(
            ThemeProvider,
            ThemeProviderMessage.RequestedSetMode({ mode: rawMode }),
          );
        }
      }
      return $.evolve({ open: false });
    },
  },
  view: (h, model) => {
    const theme = h.reads.provider;
    const modeItems = MODE_OPTIONS.map((item) => ({
      value: `mode:${item.id}`,
      label: item.label,
      checked: theme.mode === item.id,
    }));

    return Menu(h, {
      props: {
        open: model.open,
        side: "bottom",
        align: "end",
        sideOffset: 8,
        items: modeItems,
      },
      onEmit: (event) =>
        MenuEvents.match(event, {
          RequestedOpen: () => ThemeSwitcherMessage.RequestedOpenMenu(),
          RequestedClose: () => ThemeSwitcherMessage.RequestedCloseMenu(),
          Picked: ({ value }) => ThemeSwitcherMessage.PickedMenuItem({ value }),
          Highlighted: () => undefined,
          RequestedQuery: () => undefined,
          Settled: () => undefined,
        }),
      view: (menu) =>
        h.div.class("relative inline-flex").children(
          Button(h, {
            element: menu.trigger({ element: h.button }),
            variant: "outline",
            size: "icon",
          })
            .attr("aria-label", "Theme settings")
            .children(
              Icon(h, Sun, { className: "size-4 dark:hidden" }),
              Icon(h, Moon, { className: "hidden size-4 dark:block" }),
            ),
          menu.mounted &&
            menu.positioner(h.div.class(menuPositionerClass())).children(
              menu.popup(h.div.class(menuPopupClass("w-60"))).children(
                menu.group({ element: h.div, group: "mode" }).children(
                  menu
                    .groupLabel({
                      element: h.div.class(menuGroupLabelClass()),
                      group: "mode",
                    })
                    .children("Holiday Appearance"),
                  ...MODE_OPTIONS.map((option) => {
                    const itemValue = `mode:${option.id}`;
                    const optionIcon =
                      option.id === "light" ? Sun : option.id === "dark" ? Moon : Monitor;
                    return menu
                      .radioItem({
                        element: h.div.key(itemValue).class(menuItemClass()),
                        value: itemValue,
                      })
                      .children(
                        Icon(h, optionIcon, { className: "size-4 text-on-surface-variant" }),
                        h.span.class("flex-1").children(option.label),
                        menu
                          .radioItemIndicator({
                            element: h.span.class("ml-auto inline-flex items-center"),
                            value: itemValue,
                          })
                          ?.children(Icon(h, Check, { className: "size-3.5 text-primary" })),
                      );
                  }),
                ),
              ),
            ),
        ),
    });
  },
});
