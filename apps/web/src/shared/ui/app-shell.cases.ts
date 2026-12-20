import * as Component from "@effect/ui/Component";
import * as Html from "@effect/ui/html/Html";
import * as Case from "@effect/ui/testing/Case";
import * as View from "@effect/ui/View";
import * as Schema from "effect/Schema";
import { PRIMARY_NAV_LINKS } from "#shared/routing/routes";
import { AppRouteTagSchema, AppShell } from "#shared/ui/app-shell";
import { ThemeProvider, ThemeProviderLayer } from "#shared/ui/theme-provider";
import { AppToastProvider } from "#shared/ui/toast";
import { TooltipProvider } from "#shared/ui/tooltip";
import { makeAppServicesLayer } from "#test/fakes/app-layer";

const AppShellCaseProps = Schema.Struct({
  activeRouteTag: AppRouteTagSchema,
  currentPath: Schema.String,
  actionLabel: Schema.String,
  bodyLabel: Schema.String,
});

const AppShellCaseBody = Html.component({
  name: "AppShellCaseBody",
  props: AppShellCaseProps,
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    AppShell(h, {
      props: {
        activeRouteTag: h.props.activeRouteTag,
        currentPath: h.props.currentPath,
        navLinks: PRIMARY_NAV_LINKS,
      },
      slots: {
        actions: View.toNode(
          h.span
            .attr("data-testid", "actions-slot")
            .class("rounded-xl bg-surface-container px-3 py-1.5 text-sm font-semibold")
            .children(h.props.actionLabel),
        ),
        children: View.toNode(
          h.div
            .attr("data-testid", "page-body-slot")
            .class("rounded-2xl border border-outline-variant/40 bg-card p-6 shadow-tactile")
            .children(h.props.bodyLabel),
        ),
      },
    }),
});

export const AppShellCaseHarness = Component.provide(
  Html.component({
    name: "AppShellCaseHarness",
    props: AppShellCaseProps,
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) =>
      ThemeProvider(h, {
        view: () =>
          AppToastProvider(h, {
            children: TooltipProvider(h, {
              view: () => AppShellCaseBody(h, { props: h.props }),
            }),
          }),
      }),
  }),
  ThemeProviderLayer,
);

export const AppShellCases = Case.make(AppShellCaseHarness, {
  homeDesktop: {
    props: {
      activeRouteTag: "Home",
      currentPath: "/",
      actionLabel: "Open List",
      bodyLabel: "North Pole workshop body",
    },
    layer: makeAppServicesLayer({ url: "/" }),
  },
  notFoundGuest: {
    props: {
      activeRouteTag: "NotFound",
      currentPath: "/missing",
      actionLabel: "Open List",
      bodyLabel: "Missing page fallback",
    },
    layer: makeAppServicesLayer({ url: "/missing" }),
  },
});
