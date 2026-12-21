import type * as Html from "@effect/ui/html/Html";
import { cn } from "#shared/lib/cn";

export interface FairyLightsGarlandOptions {
  readonly className?: string | undefined;
}

const BULBS: ReadonlyArray<{
  readonly cx: string;
  readonly cy: string;
  readonly fill: string;
  readonly delay: string;
}> = [
  { cx: "56", cy: "27", fill: "var(--tertiary)", delay: "0s" },
  { cx: "118", cy: "35", fill: "var(--primary)", delay: "0.6s" },
  { cx: "184", cy: "30", fill: "var(--secondary)", delay: "1.2s" },
  { cx: "248", cy: "25", fill: "var(--tertiary)", delay: "0.3s" },
  { cx: "312", cy: "31", fill: "var(--primary)", delay: "0.9s" },
  { cx: "374", cy: "35", fill: "var(--tertiary)", delay: "1.5s" },
  { cx: "434", cy: "27", fill: "var(--secondary)", delay: "2.1s" },
];

/**
 * Bespoke Twinkling Holly & Fairy-Lights Garland (`DESIGN.md` §6.4).
 * Decorative accent draped above hero cards and the Passphrase Unlock Gate.
 */
export function FairyLightsGarlandIllustration<Msg>(
  h: Html.H<Msg>,
  options: FairyLightsGarlandOptions = {},
) {
  return h.svg
    .class(cn("w-full h-11 block select-none pointer-events-none", options.className))
    .attr("viewBox", "0 0 490 48")
    .attr("fill", "none")
    .attr("aria-hidden", "true")
    .children(
      // Draped pine-bough wire
      h.path
        .attr("d", "M6 12 Q 124 44 245 18 Q 366 44 484 12")
        .attr("stroke", "var(--secondary)")
        .attr("stroke-width", "2.2")
        .attr("stroke-linecap", "round"),

      // Center holly leaves + clustered berries
      h.g
        .attr("transform", "translate(245, 18)")
        .children(
          h.path
            .attr("d", "M0 0 C-10 -8 -20 -6 -24 2 C-16 6 -8 6 0 0 Z")
            .attr("fill", "var(--secondary)"),
          h.path
            .attr("d", "M0 0 C10 -8 20 -6 24 2 C16 6 8 6 0 0 Z")
            .attr("fill", "var(--secondary)"),
          h.circle.attr("cx", "-4").attr("cy", "2").attr("r", "3.2").attr("fill", "var(--primary)"),
          h.circle.attr("cx", "4").attr("cy", "2").attr("r", "3.2").attr("fill", "var(--primary)"),
          h.circle.attr("cx", "0").attr("cy", "-2").attr("r", "3.2").attr("fill", "var(--primary)"),
        ),

      // Twinkling fairy-light bulbs
      ...BULBS.map((bulb, index) =>
        h.g
          .key(`bulb-${index}`)
          .children(
            h.g
              .attr("opacity", "0.24")
              .children(
                h.circle
                  .class("animate-twinkle")
                  .style({ animationDelay: bulb.delay })
                  .attr("cx", bulb.cx)
                  .attr("cy", bulb.cy)
                  .attr("r", "8")
                  .attr("fill", bulb.fill),
              ),
            h.circle
              .class("animate-twinkle")
              .style({ animationDelay: bulb.delay })
              .attr("cx", bulb.cx)
              .attr("cy", bulb.cy)
              .attr("r", "4")
              .attr("fill", bulb.fill),
          ),
      ),
    );
}
