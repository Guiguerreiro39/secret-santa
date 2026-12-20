import * as Component from "@effect/ui/Component";
import * as Head from "@effect/ui/Head";
import * as Html from "@effect/ui/html/Html";
import * as Router from "@effect/ui/Router";
import * as UiSchema from "@effect/ui/UiSchema";
import * as View from "@effect/ui/View";
import * as Schema from "effect/Schema";
import { HomeRoutePage } from "#routes/home";
import { NotFoundRoutePage } from "#routes/not-found";
import { AppRoute, PRIMARY_NAV_LINKS } from "#shared/routing/routes";
import { AppShell } from "#shared/ui/app-shell";
import { RouteErrorView, WorkshopPlaceholderView } from "#shared/ui/router-feedback";
import { ThemeProvider, ThemeProviderLayer } from "#shared/ui/theme-provider";
import { AppToastProvider } from "#shared/ui/toast";
import { TooltipProvider } from "#shared/ui/tooltip";

export const AppProps = Schema.Struct({
  route: AppRoute,
});
export type AppProps = typeof AppProps.Type;

const AppRouterMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
});

const AppRouterView = Html.component({
  name: "AppRouterView",
  props: AppProps,
  model: Schema.Struct({
    route: AppRoute,
  }),
  message: AppRouterMessage,
}).make({
  init: ({ props }) => ({ route: props.route }),
  update: {
    ChangedRoute: ($, { route }) => $.set({ route }),
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) => AppRouterMessage.ChangedRoute({ route })),
  ],
  view: (h, model) =>
    AppRoute.match(model.route, {
      Home: () =>
        HomeRoutePage(h, {
          key: "home",
          fallback: () => RouteErrorView(h, {}),
        }),
      ListDetail: ({ params }) =>
        AppShell(h, {
          key: `list:${params.id}`,
          props: {
            activeRouteTag: "ListDetail",
            currentPath: `/lists/${params.id}`,
            navLinks: PRIMARY_NAV_LINKS,
          },
          slots: {
            actions: View.toNode(h.span.class("hidden")),
            children: View.toNode(
              WorkshopPlaceholderView(h, {
                title: "Secret Santa List Workspace",
                description:
                  "Passphrase unlock, participant management, Spoiler Shield, and draw controls wire up in the next slices.",
                identifier: params.id,
              }),
            ),
          },
        }),
      Reveal: ({ params }) =>
        AppShell(h, {
          key: `reveal:${params.token}`,
          props: {
            activeRouteTag: "Reveal",
            currentPath: `/reveal/${params.token}`,
            navLinks: PRIMARY_NAV_LINKS,
          },
          slots: {
            actions: View.toNode(h.span.class("hidden")),
            children: View.toNode(
              WorkshopPlaceholderView(h, {
                title: "Gift Unwrap Reveal",
                description:
                  "Your private Secret Santa gift-unwrapping experience arrives in the reveal slice.",
              }),
            ),
          },
        }),
      NotFound: ({ params }) =>
        NotFoundRoutePage(h, {
          key: `not-found:${params["*"]}`,
          props: { path: params["*"] },
          fallback: () => RouteErrorView(h, {}),
        }),
    }),
});

/**
 * Unprovided root component mounting the canonical Shared Owner hierarchy:
 * `ThemeProvider` -> `AppToastProvider` -> `TooltipProvider` -> `AppRouterView`.
 */
export const AppNoDeps = Html.component({
  name: "App",
  props: AppProps,
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  head: () => [Head.titleTemplate((title) => `${title} · Secret Santa`)],
  view: (h) =>
    ThemeProvider(h, {
      view: () =>
        AppToastProvider(h, {
          children: TooltipProvider(h, {
            view: () => AppRouterView(h, { props: { route: h.props.route } }),
          }),
        }),
    }),
});

export const App = Component.provide(AppNoDeps, ThemeProviderLayer);
