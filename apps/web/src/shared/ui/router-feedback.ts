import type * as Html from "@effect/ui/html/Html";
import { AlertTriangle, Gift, Home } from "lucide";
import { SnowmanHelperIllustration } from "#shared/illustrations/snowman-helper";
import { cn } from "#shared/lib/cn";
import { AppRoute } from "#shared/routing/routes";
import { buttonVariants } from "#shared/ui/button";
import { Icon } from "#shared/ui/icon";
import { Skeleton } from "#shared/ui/skeleton";

export interface NotFoundViewOptions {
  readonly path?: string | undefined;
}

export function NotFoundView<Msg>(h: Html.H<Msg>, options: NotFoundViewOptions = {}) {
  const missingPath = options.path ? `/${options.path.replace(/^\/+/, "")}` : undefined;

  return h.section
    .class("mx-auto flex max-w-xl flex-col items-center justify-center py-12 text-center")
    .children(
      h.div
        .class(
          "w-full rounded-2xl border border-outline-variant/50 bg-card p-8 text-card-foreground shadow-tactile space-y-6",
        )
        .children(
          h.div.class("mx-auto flex justify-center").children(
            SnowmanHelperIllustration(h, {
              className: "w-36",
              label: "Friendly snowman holding a glowing lantern",
            }),
          ),
          h.div
            .class("space-y-2")
            .children(
              h.h1
                .class("font-display text-headline-lg text-foreground text-balance")
                .children("Lost in a Snowstorm"),
              h.p
                .class("text-body-md text-on-surface-variant text-pretty")
                .children(
                  missingPath
                    ? `Even Rudolph couldn't spot a page at ${missingPath}. Double-check your link or sleigh back to the North Pole.`
                    : "This holiday page has drifted away or been retired after the gift exchange.",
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

export function RoutePendingView<Msg>(h: Html.H<Msg>) {
  return h.section
    .class("mx-auto max-w-2xl py-12 space-y-4")
    .attr("aria-busy", "true")
    .children(
      Skeleton(h, "h-8 w-2/3 rounded-xl"),
      Skeleton(h, "h-4 w-full rounded-lg"),
      Skeleton(h, "h-4 w-5/6 rounded-lg"),
      Skeleton(h, "h-32 w-full rounded-2xl"),
    );
}

export interface WorkshopPlaceholderViewOptions {
  readonly title: string;
  readonly description: string;
  readonly identifier?: string | undefined;
}

export function WorkshopPlaceholderView<Msg>(
  h: Html.H<Msg>,
  options: WorkshopPlaceholderViewOptions,
) {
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
              "mx-auto flex size-14 items-center justify-center rounded-2xl bg-secondary-container text-on-secondary-container",
            )
            .children(Icon(h, Gift, { className: "size-7" })),
          h.div
            .class("space-y-2")
            .children(
              h.h1
                .class("font-display text-headline-lg text-foreground text-balance")
                .children(options.title),
              h.p
                .class("text-body-md text-on-surface-variant text-pretty")
                .children(options.description),
            ),
          options.identifier !== undefined &&
            h.p
              .class(
                "mx-auto inline-flex max-w-full items-center rounded-xl bg-surface-container px-3 py-1.5 font-mono text-xs text-on-surface-variant truncate",
              )
              .attr("translate", "no")
              .children(options.identifier),
          h.div.class("flex flex-wrap items-center justify-center gap-3 pt-2").children(
            h.a
              .attr("href", AppRoute.Home.href())
              .class(cn(buttonVariants({ variant: "default" })))
              .children(Icon(h, Home, { className: "size-4" }), "Back to North Pole"),
          ),
        ),
    );
}
