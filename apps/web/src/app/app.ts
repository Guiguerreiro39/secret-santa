import * as Component from "@effect/ui/Component";
import * as Head from "@effect/ui/Head";
import * as Html from "@effect/ui/html/Html";
import * as Router from "@effect/ui/Router";
import * as UiSchema from "@effect/ui/UiSchema";
import * as Schema from "effect/Schema";
import { HomeRoutePage } from "#routes/home";
import { ListDetailRoutePage } from "#routes/list-detail";
import { NotFoundRoutePage } from "#routes/not-found";
import { RevealRoutePage } from "#routes/reveal";
import { AppRoute } from "#shared/routing/routes";
import { RouteErrorView } from "#shared/ui/router-feedback";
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
      ListDetail: ({ params, search }) =>
        ListDetailRoutePage(h, {
          key: `list:${params.id}`,
          props: {
            id: params.id,
            created: search.created === "1",
          },
          fallback: () => RouteErrorView(h, {}),
        }),
      Reveal: ({ params }) =>
        RevealRoutePage(h, {
          key: `reveal:${params.token}`,
          props: {
            token: params.token,
          },
          fallback: () => RouteErrorView(h, {}),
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
