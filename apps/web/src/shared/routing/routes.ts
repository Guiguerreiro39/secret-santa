import * as Route from "@effect/ui/Route";
import * as Schema from "effect/Schema";

export const AppRoute = Route.union({
  Home: Route.make("/"),
  ListDetail: Route.make("/lists/:id", {
    params: {
      id: Schema.String,
    },
    search: {
      created: Schema.optional(Schema.String),
    },
  }),
  Reveal: Route.make("/reveal/:token", {
    params: {
      token: Schema.String,
    },
  }),
  NotFound: Route.make("/*"),
});

export type AppRoute = typeof AppRoute.Type;

export interface AppNavLink {
  readonly id: "Home";
  readonly label: string;
  readonly href: string;
}

export const PRIMARY_NAV_LINKS: ReadonlyArray<AppNavLink> = [
  { id: "Home", label: "North Pole Home", href: AppRoute.Home.href() },
];
