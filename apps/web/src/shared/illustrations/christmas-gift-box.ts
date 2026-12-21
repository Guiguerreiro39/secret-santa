import type * as Html from "@effect/ui/html/Html";
import { cn } from "#shared/lib/cn";

export type GiftBoxStage = "sealed" | "unwrapping" | "revealed";

export interface ChristmasGiftBoxOptions {
  readonly stage: GiftBoxStage;
  readonly className?: string | undefined;
  readonly label?: string | undefined;
  readonly testId?: string | undefined;
}

/**
 * Bespoke Interactive Layered Christmas Gift Box (`DESIGN.md` §6.2).
 * Styled exclusively via OKLCH CSS tokens (`var(--primary)`, `var(--secondary)`,
 * `var(--tertiary)`, `var(--surface-container-*)`) with distinct `<g>` layers
 * (`gift-shadow`, `gift-body`, `gift-ribbon-vertical`, `gift-lid`, `gift-bow`,
 * `gift-sparkles`) that choreograph across `sealed` -> `unwrapping` -> `revealed`.
 */
export function ChristmasGiftBoxIllustration<Msg>(
  h: Html.H<Msg>,
  options: ChristmasGiftBoxOptions,
) {
  const { stage, className, label, testId } = options;
  const isSealed = stage === "sealed";
  const isUnwrapping = stage === "unwrapping";
  const isRevealed = stage === "revealed";

  const bodyMotionClass = isSealed
    ? "animate-gift-idle"
    : isUnwrapping
      ? "animate-gift-wiggle"
      : "";

  const lidMotionClass = isUnwrapping ? "animate-gift-lid-pop" : isRevealed ? "gift-lid-open" : "";

  const bowMotionClass = isUnwrapping ? "animate-gift-bow-untie" : isRevealed ? "opacity-0" : "";

  const sparklesMotionClass = isUnwrapping
    ? "animate-gift-sparkles"
    : isRevealed
      ? "gift-sparkles-open"
      : "opacity-0";

  return h.svg
    .class(cn("w-52 h-auto block select-none overflow-visible", className))
    .attr("viewBox", "0 0 240 230")
    .attr("fill", "none")
    .attr("data-gift-stage", stage)
    .attr("data-testid", testId)
    .attr("aria-hidden", label ? undefined : "true")
    .attr("role", label ? "img" : undefined)
    .attr("aria-label", label)
    .children(
      // Ground shadow beneath the gift box
      h.g.attr("data-layer", "gift-shadow").children(
        h.ellipse
          .attr("cx", "120")
          .attr("cy", "206")
          .attr("rx", isRevealed ? "62" : "70")
          .attr("ry", "12")
          .attr("fill", "var(--surface-container-high)")
          .attr("opacity", "0.85"),
      ),

      // Starlight, snowflake & golden ray burst emerging from the box opening
      h.g
        .attr("data-layer", "gift-sparkles")
        .class(sparklesMotionClass)
        .children(
          // Soft warm lantern glow behind the box opening
          h.ellipse
            .attr("cx", "120")
            .attr("cy", "92")
            .attr("rx", "58")
            .attr("ry", "32")
            .attr("fill", "var(--tertiary-container)")
            .attr("opacity", "0.55"),
          // Radiating celebratory starlight rays
          h.path
            .attr(
              "d",
              "M120 74 L120 28 M92 80 L64 42 M148 80 L176 42 M74 96 L40 74 M166 96 L200 74",
            )
            .attr("stroke", "var(--tertiary)")
            .attr("stroke-width", "3")
            .attr("stroke-linecap", "round")
            .attr("opacity", "0.85"),
          // Center 4-point Christmas star
          h.path
            .class("animate-twinkle")
            .attr(
              "d",
              "M120 14 L124.5 26.5 L137 31 L124.5 35.5 L120 48 L115.5 35.5 L103 31 L115.5 26.5 Z",
            )
            .attr("fill", "var(--tertiary)"),
          // Left evergreen & gold snowflake cluster
          h.path
            .class("animate-twinkle")
            .style({ animationDelay: "0.35s" })
            .attr("d", "M54 34 L56.5 41.5 L64 44 L56.5 46.5 L54 54 L51.5 46.5 L44 44 L51.5 41.5 Z")
            .attr("fill", "var(--secondary)"),
          h.circle.attr("cx", "34").attr("cy", "68").attr("r", "4").attr("fill", "var(--primary)"),
          h.circle
            .attr("cx", "82")
            .attr("cy", "26")
            .attr("r", "3.5")
            .attr("fill", "var(--tertiary)"),
          // Right crimson & starlight snowflake cluster
          h.path
            .class("animate-twinkle")
            .style({ animationDelay: "0.7s" })
            .attr(
              "d",
              "M186 36 L188.5 43.5 L196 46 L188.5 48.5 L186 56 L183.5 48.5 L176 46 L183.5 43.5 Z",
            )
            .attr("fill", "var(--primary)"),
          h.circle
            .attr("cx", "204")
            .attr("cy", "70")
            .attr("r", "4")
            .attr("fill", "var(--secondary)"),
          h.circle
            .attr("cx", "160")
            .attr("cy", "24")
            .attr("r", "3.5")
            .attr("fill", "var(--tertiary)"),
          // Geometric miniature 6-arm snowflake accents
          h.g
            .attr("transform", "translate(86, 56)")
            .attr("stroke", "var(--secondary)")
            .attr("stroke-width", "1.8")
            .attr("stroke-linecap", "round")
            .children(
              h.line.attr("x1", "0").attr("y1", "-6").attr("x2", "0").attr("y2", "6"),
              h.line.attr("x1", "-5.2").attr("y1", "-3").attr("x2", "5.2").attr("y2", "3"),
              h.line.attr("x1", "-5.2").attr("y1", "3").attr("x2", "5.2").attr("y2", "-3"),
            ),
          h.g
            .attr("transform", "translate(154, 54)")
            .attr("stroke", "var(--tertiary)")
            .attr("stroke-width", "1.8")
            .attr("stroke-linecap", "round")
            .children(
              h.line.attr("x1", "0").attr("y1", "-6").attr("x2", "0").attr("y2", "6"),
              h.line.attr("x1", "-5.2").attr("y1", "-3").attr("x2", "5.2").attr("y2", "3"),
              h.line.attr("x1", "-5.2").attr("y1", "3").attr("x2", "5.2").attr("y2", "-3"),
            ),
        ),

      // Main gift assembly (wobbles on idle, wiggles on unwrap stage 1)
      h.g.class(bodyMotionClass).children(
        // Gift Box Base Body
        h.g.attr("data-layer", "gift-body").children(
          // Inner opening recess visible once lid pops
          h.rect
            .attr("x", "58")
            .attr("y", "104")
            .attr("width", "124")
            .attr("height", "16")
            .attr("rx", "4")
            .attr("fill", "var(--primary-container)"),
          // Main crimson wrapped box
          h.rect
            .attr("x", "54")
            .attr("y", "112")
            .attr("width", "132")
            .attr("height", "88")
            .attr("rx", "12")
            .attr("fill", "var(--primary)")
            .attr("stroke", "var(--on-primary-container)")
            .attr("stroke-width", "1.5")
            .attr("stroke-opacity", "0.22"),
          // Subtle letterpress paper highlight strip on left panel
          h.rect
            .attr("x", "64")
            .attr("y", "122")
            .attr("width", "10")
            .attr("height", "68")
            .attr("rx", "5")
            .attr("fill", "var(--primary-foreground)")
            .attr("opacity", "0.14"),
          // Decorative winter dots on wrapping paper
          h.circle
            .attr("cx", "82")
            .attr("cy", "136")
            .attr("r", "3")
            .attr("fill", "var(--primary-foreground)")
            .attr("opacity", "0.28"),
          h.circle
            .attr("cx", "74")
            .attr("cy", "168")
            .attr("r", "2.5")
            .attr("fill", "var(--primary-foreground)")
            .attr("opacity", "0.24"),
          h.circle
            .attr("cx", "162")
            .attr("cy", "134")
            .attr("r", "2.5")
            .attr("fill", "var(--primary-foreground)")
            .attr("opacity", "0.24"),
          h.circle
            .attr("cx", "168")
            .attr("cy", "170")
            .attr("r", "3")
            .attr("fill", "var(--primary-foreground)")
            .attr("opacity", "0.28"),
        ),

        // Vertical & horizontal satin ribbons + Evergreen Spruce pine-sprig tag
        h.g.attr("data-layer", "gift-ribbon-vertical").children(
          // Horizontal satin band across box middle
          h.rect
            .attr("x", "54")
            .attr("y", "148")
            .attr("width", "132")
            .attr("height", "16")
            .attr("fill", "var(--tertiary)")
            .attr("opacity", "0.92"),
          // Vertical satin band down center
          h.rect
            .attr("x", "108")
            .attr("y", "112")
            .attr("width", "24")
            .attr("height", "88")
            .attr("fill", "var(--tertiary)"),
          // Crisp center stitch accent on ribbon
          h.line
            .attr("x1", "114")
            .attr("y1", "114")
            .attr("x2", "114")
            .attr("y2", "198")
            .attr("stroke", "var(--tertiary-foreground)")
            .attr("stroke-width", "1.2")
            .attr("stroke-dasharray", "4 4")
            .attr("opacity", "0.45"),
          h.line
            .attr("x1", "126")
            .attr("y1", "114")
            .attr("x2", "126")
            .attr("y2", "198")
            .attr("stroke", "var(--tertiary-foreground)")
            .attr("stroke-width", "1.2")
            .attr("stroke-dasharray", "4 4")
            .attr("opacity", "0.45"),
          // Evergreen Spruce gift tag tucked onto the ribbon
          h.g.attr("transform", "translate(132, 146) rotate(12)").children(
            h.rect
              .attr("x", "0")
              .attr("y", "0")
              .attr("width", "32")
              .attr("height", "22")
              .attr("rx", "5")
              .attr("fill", "var(--surface-container-lowest)")
              .attr("stroke", "var(--secondary)")
              .attr("stroke-width", "1.8"),
            h.circle
              .attr("cx", "6")
              .attr("cy", "11")
              .attr("r", "2.2")
              .attr("fill", "var(--secondary)"),
            // Tiny holly sprig on tag
            h.path
              .attr("d", "M16 11 C19 6 25 6 27 11 C25 14 19 14 16 11 Z")
              .attr("fill", "var(--secondary)"),
            h.circle
              .attr("cx", "16")
              .attr("cy", "11")
              .attr("r", "2.3")
              .attr("fill", "var(--primary)"),
          ),
        ),

        // Hinged / Popping Gift Lid
        h.g
          .attr("data-layer", "gift-lid")
          .class(lidMotionClass)
          .children(
            // Subtle shadow rim beneath overhanging lid
            h.rect
              .attr("x", "48")
              .attr("y", "110")
              .attr("width", "144")
              .attr("height", "5")
              .attr("rx", "2.5")
              .attr("fill", "var(--on-surface)")
              .attr("opacity", "0.14"),
            // Overhanging crimson gift lid
            h.rect
              .attr("x", "44")
              .attr("y", "82")
              .attr("width", "152")
              .attr("height", "32")
              .attr("rx", "10")
              .attr("fill", "var(--primary)")
              .attr("stroke", "var(--on-primary-container)")
              .attr("stroke-width", "1.5")
              .attr("stroke-opacity", "0.22"),
            // Soft top highlight on lid
            h.rect
              .attr("x", "54")
              .attr("y", "88")
              .attr("width", "132")
              .attr("height", "6")
              .attr("rx", "3")
              .attr("fill", "var(--primary-foreground)")
              .attr("opacity", "0.18"),
            // Vertical gold ribbon wrap on lid
            h.rect
              .attr("x", "108")
              .attr("y", "82")
              .attr("width", "24")
              .attr("height", "32")
              .attr("fill", "var(--tertiary)"),

            // Satin Bow & Evergreen Pine Sprig atop the lid
            h.g.attr("data-layer", "gift-bow").class(bowMotionClass).children(
              // Pine sprig tucked behind bow
              h.path
                .attr("d", "M110 82 C96 74 86 76 80 82 C90 86 102 86 110 82 Z")
                .attr("fill", "var(--secondary)"),
              h.path
                .attr("d", "M130 82 C144 74 154 76 160 82 C150 86 138 86 130 82 Z")
                .attr("fill", "var(--secondary)"),
              // Left satin bow loop
              h.path
                .attr("d", "M118 82 C104 54 72 52 72 70 C72 82 96 86 118 82 Z")
                .attr("fill", "var(--tertiary)")
                .attr("stroke", "var(--tertiary-foreground)")
                .attr("stroke-width", "1.5")
                .attr("stroke-opacity", "0.35"),
              // Right satin bow loop
              h.path
                .attr("d", "M122 82 C136 54 168 52 168 70 C168 82 144 86 122 82 Z")
                .attr("fill", "var(--tertiary)")
                .attr("stroke", "var(--tertiary-foreground)")
                .attr("stroke-width", "1.5")
                .attr("stroke-opacity", "0.35"),
              // Inner fold highlights on bow loops
              h.path
                .attr("d", "M112 78 C100 66 86 64 84 72")
                .attr("stroke", "var(--tertiary-container)")
                .attr("stroke-width", "2.5")
                .attr("stroke-linecap", "round"),
              h.path
                .attr("d", "M128 78 C140 66 154 64 156 72")
                .attr("stroke", "var(--tertiary-container)")
                .attr("stroke-width", "2.5")
                .attr("stroke-linecap", "round"),
              // Center ribbon knot
              h.rect
                .attr("x", "110")
                .attr("y", "70")
                .attr("width", "20")
                .attr("height", "16")
                .attr("rx", "6")
                .attr("fill", "var(--tertiary)")
                .attr("stroke", "var(--tertiary-foreground)")
                .attr("stroke-width", "1.5")
                .attr("stroke-opacity", "0.45"),
              // Tiny holly berries tucked into bow knot
              h.circle
                .attr("cx", "116")
                .attr("cy", "84")
                .attr("r", "3")
                .attr("fill", "var(--primary)"),
              h.circle
                .attr("cx", "124")
                .attr("cy", "84")
                .attr("r", "3")
                .attr("fill", "var(--primary)"),
            ),
          ),
      ),
    );
}
