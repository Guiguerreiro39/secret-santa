import type * as Html from "@effect/ui/html/Html";

const SNOWFLAKES: ReadonlyArray<{
  readonly left: string;
  readonly sizeClass: string;
  readonly delay: string;
  readonly duration: string;
}> = [
  { left: "6%", sizeClass: "size-1.5", delay: "0s", duration: "13s" },
  { left: "16%", sizeClass: "size-2", delay: "-4s", duration: "16s" },
  { left: "28%", sizeClass: "size-1.5", delay: "-8s", duration: "14s" },
  { left: "41%", sizeClass: "size-2", delay: "-2s", duration: "17s" },
  { left: "54%", sizeClass: "size-1.5", delay: "-11s", duration: "15s" },
  { left: "67%", sizeClass: "size-2", delay: "-6s", duration: "18s" },
  { left: "79%", sizeClass: "size-1.5", delay: "-9s", duration: "13.5s" },
  { left: "91%", sizeClass: "size-2", delay: "-3s", duration: "16.5s" },
];

/**
 * Subtle ambient falling snow layer (`DESIGN.md` §5.1).
 * Uses `.animate-snowfall` which disables itself cleanly under `prefers-reduced-motion: reduce`.
 */
export function AmbientSnowLayer<Msg>(h: Html.H<Msg>) {
  return h.div
    .attr("aria-hidden", "true")
    .class("pointer-events-none fixed inset-0 z-10 overflow-hidden")
    .children(
      ...SNOWFLAKES.map((flake, index) =>
        h.span
          .key(`snowflake-${index}`)
          .class(
            `animate-snowfall absolute -top-4 rounded-full bg-outline-variant/70 dark:bg-on-surface/35 ${flake.sizeClass}`,
          )
          .style({
            left: flake.left,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
          }),
      ),
    );
}
