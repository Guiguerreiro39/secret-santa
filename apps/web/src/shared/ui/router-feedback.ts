import type * as Html from "@effect/ui/html/Html";
import { AlertTriangle, Compass, Home } from "lucide";
import { cn } from "#shared/lib/cn";
import { AppRoute } from "#shared/routing/routes";
import { buttonVariants } from "#shared/ui/button";
import { Icon } from "#shared/ui/icon";

export interface NotFoundViewOptions {
  readonly path?: string | undefined;
}

export function NotFoundView<Msg>(h: Html.H<Msg>, options: NotFoundViewOptions = {}) {
  const missingPath = options.path ? `/${options.path.replace(/^\/+/, "")}` : undefined;

  return h.section
    .class("mx-auto flex max-w-xl flex-col items-center justify-center py-16 text-center")
    .children(
      h.div
        .class(
          "w-full rounded-2xl border border-outline-variant/50 bg-card p-8 text-card-foreground shadow-tactile space-y-6",
        )
        .children(
          h.div
            .class(
              "mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary-container text-on-primary-container",
            )
            .children(Icon(h, Compass, { className: "size-7" })),
          h.div
            .class("space-y-2")
            .children(
              h.h1
                .class("font-display text-headline-lg text-foreground text-balance")
                .children("Lost in a Snowdrift"),
              h.p
                .class("text-body-md text-on-surface-variant text-pretty")
                .children(
                  missingPath
                    ? `We could not find a workshop page at ${missingPath}. Double-check your invite link or head back to the North Pole.`
                    : "This workshop page does not exist or may have been retired after the holidays.",
                ),
            ),
          missingPath !== undefined &&
            h.p
              .class(
                "mx-auto inline-flex max-w-full items-center rounded-xl bg-surface-container px-3 py-1.5 font-mono text-xs text-on-surface-variant truncate",
              )
              .attr("translate", "no")
              .children(missingPath),
          h.div.class("flex flex-wrap items-center justify-center gap-3 pt-2").children(
            h.a
              .attr("href", AppRoute.Home.href())
              .class(cn(buttonVariants({ variant: "default" })))
              .children(Icon(h, Home, { className: "size-4" }), "Back to North Pole"),
          ),
        ),
    );
}

export interface RouteErrorViewOptions {
  readonly title?: string | undefined;
  readonly description?: string | undefined;
}

export function RouteErrorView<Msg>(h: Html.H<Msg>, options: RouteErrorViewOptions = {}) {
  return h.section
    .class("mx-auto flex max-w-xl flex-col items-center justify-center py-16 text-center")
    .attr("role", "alert")
    .children(
      h.div
        .class(
          "w-full rounded-2xl border border-destructive/30 bg-card p-8 text-card-foreground shadow-tactile space-y-5",
        )
        .children(
          h.div
            .class(
              "mx-auto flex size-14 items-center justify-center rounded-2xl bg-destructive-container text-on-destructive-container",
            )
            .children(Icon(h, AlertTriangle, { className: "size-7" })),
          h.div
            .class("space-y-2")
            .children(
              h.h1
                .class("font-display text-headline-md text-foreground text-balance")
                .children(options.title ?? "Sleigh Hit a Snag"),
              h.p
                .class("text-body-md text-on-surface-variant text-pretty")
                .children(
                  options.description ??
                    "An unexpected hiccup interrupted this holiday page. Return home or reload to try again.",
                ),
            ),
          h.div.class("pt-1").children(
            h.a
              .attr("href", AppRoute.Home.href())
              .class(cn(buttonVariants({ variant: "default" })))
              .children(Icon(h, Home, { className: "size-4" }), "Return Home"),
          ),
        ),
    );
}
