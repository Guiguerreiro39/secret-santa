import * as Head from "@effect/ui/Head";
import * as Html from "@effect/ui/html/Html";
import * as View from "@effect/ui/View";
import * as Schema from "effect/Schema";
import { PRIMARY_NAV_LINKS } from "#shared/routing/routes";
import { AppShell } from "#shared/ui/app-shell";
import { NotFoundView } from "#shared/ui/router-feedback";

export const NotFoundRoutePage = Html.component({
  name: "NotFoundRoutePage",
  props: Schema.Struct({
    path: Schema.String,
  }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  head: () => [Head.title("Lost in a Snowstorm")],
  view: (h) =>
    AppShell(h, {
      props: {
        activeRouteTag: "NotFound",
        currentPath: `/${h.props.path.replace(/^\/+/, "")}`,
        navLinks: PRIMARY_NAV_LINKS,
      },
      slots: {
        actions: View.toNode(h.span.class("hidden")),
        children: View.toNode(NotFoundView(h, { path: h.props.path })),
      },
    }),
});
