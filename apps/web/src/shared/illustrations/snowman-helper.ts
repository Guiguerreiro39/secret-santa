import type * as Html from "@effect/ui/html/Html";
import { cn } from "#shared/lib/cn";

export interface SnowmanHelperOptions {
  readonly className?: string | undefined;
  readonly label?: string | undefined;
}

/**
 * Bespoke Cozy Snowman Helper illustration (`DESIGN.md` §6.3).
 * Used on empty Draft rosters, List Not Found states, and the Christmas 404 page.
 */
export function SnowmanHelperIllustration<Msg>(h: Html.H<Msg>, options: SnowmanHelperOptions = {}) {
  return h.svg
    .class(cn("w-40 h-auto block select-none", options.className))
    .attr("viewBox", "0 0 180 190")
    .attr("fill", "none")
    .attr("aria-hidden", options.label ? undefined : "true")
    .attr("role", options.label ? "img" : undefined)
    .attr("aria-label", options.label)
    .children(
      // Soft snow mound shadow
      h.ellipse
        .attr("cx", "90")
        .attr("cy", "174")
        .attr("rx", "58")
        .attr("ry", "10")
        .attr("fill", "var(--surface-container)"),

      // Twig arms
      h.path
        .attr("d", "M52 112 L26 94 M36 101 L28 86 M128 112 L154 96 M144 102 L152 88")
        .attr("stroke", "var(--outline)")
        .attr("stroke-width", "3.5")
        .attr("stroke-linecap", "round"),

      // Warm glowing lantern hanging from right twig arm
      h.g
        .attr("transform", "translate(142, 98)")
        .children(
          h.line
            .attr("x1", "8")
            .attr("y1", "0")
            .attr("x2", "8")
            .attr("y2", "10")
            .attr("stroke", "var(--outline)")
            .attr("stroke-width", "2"),
          h.circle
            .attr("cx", "8")
            .attr("cy", "20")
            .attr("r", "14")
            .attr("fill", "var(--tertiary-container)")
            .attr("opacity", "0.75"),
          h.rect
            .attr("x", "1")
            .attr("y", "10")
            .attr("width", "14")
            .attr("height", "19")
            .attr("rx", "4")
            .attr("fill", "var(--tertiary)")
            .attr("stroke", "var(--on-surface)")
            .attr("stroke-width", "1.5"),
          h.rect
            .attr("x", "0")
            .attr("y", "8")
            .attr("width", "16")
            .attr("height", "4")
            .attr("rx", "2")
            .attr("fill", "var(--on-surface)"),
        ),

      // Lower body circle
      h.circle
        .attr("cx", "90")
        .attr("cy", "134")
        .attr("r", "38")
        .attr("fill", "var(--surface-container-lowest)")
        .attr("stroke", "var(--outline-variant)")
        .attr("stroke-width", "2"),

      // Buttons
      h.circle
        .attr("cx", "90")
        .attr("cy", "124")
        .attr("r", "3.5")
        .attr("fill", "var(--on-surface)"),
      h.circle
        .attr("cx", "90")
        .attr("cy", "140")
        .attr("r", "3.5")
        .attr("fill", "var(--on-surface)"),

      // Head circle
      h.circle
        .attr("cx", "90")
        .attr("cy", "76")
        .attr("r", "27")
        .attr("fill", "var(--surface-container-lowest)")
        .attr("stroke", "var(--outline-variant)")
        .attr("stroke-width", "2"),

      // Knitted holly-crimson scarf
      h.rect
        .attr("x", "63")
        .attr("y", "95")
        .attr("width", "54")
        .attr("height", "12")
        .attr("rx", "6")
        .attr("fill", "var(--primary)"),
      h.path.attr("d", "M102 104 L112 104 L116 130 L103 130 Z").attr("fill", "var(--primary)"),
      h.line
        .attr("x1", "105")
        .attr("y1", "124")
        .attr("x2", "114")
        .attr("y2", "124")
        .attr("stroke", "var(--tertiary)")
        .attr("stroke-width", "2.5"),

      // Friendly pine-ink eyes + rosy cheeks + smile
      h.circle.attr("cx", "80").attr("cy", "72").attr("r", "3").attr("fill", "var(--on-surface)"),
      h.circle.attr("cx", "100").attr("cy", "72").attr("r", "3").attr("fill", "var(--on-surface)"),
      h.circle
        .attr("cx", "72")
        .attr("cy", "79")
        .attr("r", "3.5")
        .attr("fill", "var(--primary-container)"),
      h.circle
        .attr("cx", "108")
        .attr("cy", "79")
        .attr("r", "3.5")
        .attr("fill", "var(--primary-container)"),
      h.path
        .attr("d", "M81 85 Q 90 92 99 85")
        .attr("stroke", "var(--on-surface)")
        .attr("stroke-width", "2.2")
        .attr("stroke-linecap", "round"),

      // Carrot/gold nose
      h.polygon.attr("points", "90,74 108,79 90,82").attr("fill", "var(--tertiary)"),

      // Spruce winter knit cap
      h.path.attr("d", "M64 58 C66 36 114 36 116 58 Z").attr("fill", "var(--secondary)"),
      h.rect
        .attr("x", "60")
        .attr("y", "52")
        .attr("width", "60")
        .attr("height", "10")
        .attr("rx", "5")
        .attr("fill", "var(--primary)"),
      h.circle
        .attr("cx", "90")
        .attr("cy", "34")
        .attr("r", "7")
        .attr("fill", "var(--surface-container-lowest)")
        .attr("stroke", "var(--outline-variant)")
        .attr("stroke-width", "1.5"),
    );
}
