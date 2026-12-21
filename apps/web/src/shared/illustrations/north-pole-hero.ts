import type * as Html from "@effect/ui/html/Html";
import { cn } from "#shared/lib/cn";

export interface IllustrationOptions {
  readonly className?: string | undefined;
  readonly label?: string | undefined;
}

const STARS: ReadonlyArray<{
  readonly cx: string;
  readonly cy: string;
  readonly r: string;
  readonly delay: string;
}> = [
  { cx: "66", cy: "48", r: "2.4", delay: "0s" },
  { cx: "128", cy: "30", r: "1.8", delay: "0.7s" },
  { cx: "194", cy: "56", r: "2.2", delay: "1.3s" },
  { cx: "272", cy: "26", r: "2.8", delay: "0.4s" },
  { cx: "352", cy: "42", r: "2", delay: "1.9s" },
  { cx: "438", cy: "28", r: "2.5", delay: "1.1s" },
  { cx: "506", cy: "54", r: "2.1", delay: "2.2s" },
];

/**
 * Bespoke Cozy Storybook North Pole hero illustration (`DESIGN.md` §6.1).
 * 100% CSS custom-property driven so it re-themes automatically between
 * Snowy Morning (light) and Christmas Eve Hearth (dark).
 */
export function NorthPoleHeroIllustration<Msg>(h: Html.H<Msg>, options: IllustrationOptions = {}) {
  return h.svg
    .class(cn("w-full h-auto block select-none", options.className))
    .attr("viewBox", "0 0 560 320")
    .attr("fill", "none")
    .attr("aria-hidden", options.label ? undefined : "true")
    .attr("role", options.label ? "img" : undefined)
    .attr("aria-label", options.label)
    .children(
      h.defs.children(
        h.clipPath
          .attr("id", "north-pole-scene-clip")
          .children(
            h.rect
              .attr("x", "8")
              .attr("y", "8")
              .attr("width", "544")
              .attr("height", "304")
              .attr("rx", "24"),
          ),
      ),

      h.g.attr("clip-path", "url(#north-pole-scene-clip)").children(
        // Soft storybook sky backdrop fill
        h.rect
          .attr("x", "8")
          .attr("y", "8")
          .attr("width", "544")
          .attr("height", "304")
          .attr("rx", "24")
          .attr("fill", "var(--surface-container-low)"),

        // Crescent winter moon glow
        h.circle
          .attr("cx", "474")
          .attr("cy", "72")
          .attr("r", "26")
          .attr("fill", "var(--tertiary-container)"),
        h.circle.attr("cx", "474").attr("cy", "72").attr("r", "18").attr("fill", "var(--tertiary)"),
        h.circle
          .attr("cx", "482")
          .attr("cy", "66")
          .attr("r", "15")
          .attr("fill", "var(--surface-container-low)"),

        // Twinkling winter star sky
        h.g.children(
          ...STARS.map((star, index) =>
            h.circle
              .key(`star-${index}`)
              .class("animate-twinkle")
              .style({ animationDelay: star.delay })
              .attr("cx", star.cx)
              .attr("cy", star.cy)
              .attr("r", star.r)
              .attr("fill", "var(--tertiary)"),
          ),
          // Prominent North Star diamond
          h.path
            .class("animate-twinkle")
            .style({ animationDelay: "0.9s" })
            .attr("d", "M272 16 L275 23 L282 26 L275 29 L272 36 L269 29 L262 26 L269 23 Z")
            .attr("fill", "var(--tertiary)"),
        ),

        // Graceful sleigh arc trail
        h.path
          .attr("d", "M54 118 Q 210 52 384 96")
          .attr("stroke", "var(--tertiary)")
          .attr("stroke-width", "1.75")
          .attr("stroke-dasharray", "4 6")
          .attr("stroke-linecap", "round")
          .attr("opacity", "0.75"),

        // Santa's sleigh silhouette + reindeer lead
        h.g.attr("transform", "translate(232, 66)").children(
          // Runners
          h.path
            .attr("d", "M4 28 C14 34 44 34 56 26 C60 23 62 19 58 17")
            .attr("stroke", "var(--tertiary)")
            .attr("stroke-width", "2.5")
            .attr("stroke-linecap", "round"),
          // Sleigh body
          h.path
            .attr(
              "d",
              "M8 10 C8 22 14 27 28 27 L48 27 C52 27 54 22 50 18 L34 18 C28 18 22 12 18 8 Z",
            )
            .attr("fill", "var(--primary)"),
          // Gift sack accent
          h.circle
            .attr("cx", "22")
            .attr("cy", "14")
            .attr("r", "6")
            .attr("fill", "var(--secondary)"),
          h.rect
            .attr("x", "28")
            .attr("y", "11")
            .attr("width", "9")
            .attr("height", "8")
            .attr("rx", "2")
            .attr("fill", "var(--tertiary)"),
          // Reins + geometric lead reindeer silhouette
          h.path
            .attr("d", "M50 19 Q 68 20 84 15")
            .attr("stroke", "var(--tertiary)")
            .attr("stroke-width", "1.5")
            .attr("stroke-linecap", "round"),
          h.path
            .attr(
              "d",
              "M82 18 L94 14 L100 10 L104 12 L98 18 L96 24 L92 24 L92 19 L84 22 L82 26 L78 25 Z",
            )
            .attr("fill", "var(--on-surface)"),
          // Glowing nose beacon
          h.circle
            .attr("cx", "105")
            .attr("cy", "12")
            .attr("r", "2.2")
            .attr("fill", "var(--primary)"),
        ),

        // Distant snow hill
        h.path
          .attr("d", "M8 226 Q 150 166 300 206 T 552 196 L552 312 L8 312 Z")
          .attr("fill", "var(--surface-container)"),

        // Background evergreen spruce cluster
        h.g
          .attr("opacity", "0.85")
          .children(
            h.polygon.attr("points", "84,154 62,208 106,208").attr("fill", "var(--secondary)"),
            h.polygon.attr("points", "84,136 67,178 101,178").attr("fill", "var(--secondary)"),
            h.polygon.attr("points", "122,162 104,208 140,208").attr("fill", "var(--secondary)"),
            h.polygon.attr("points", "438,148 416,204 460,204").attr("fill", "var(--secondary)"),
            h.polygon.attr("points", "438,132 421,172 455,172").attr("fill", "var(--secondary)"),
            h.polygon.attr("points", "484,160 464,208 504,208").attr("fill", "var(--secondary)"),
          ),

        // Midground snow slope
        h.path
          .attr("d", "M8 254 Q 186 200 342 238 T 552 232 L552 312 L8 312 Z")
          .attr("fill", "var(--surface-container-lowest)")
          .attr("stroke", "var(--outline-variant)")
          .attr("stroke-width", "1"),

        // Storybook Cottage 1 (left-center)
        h.g.attr("transform", "translate(166, 174)").children(
          // Chimney
          h.rect
            .attr("x", "54")
            .attr("y", "6")
            .attr("width", "12")
            .attr("height", "24")
            .attr("rx", "2")
            .attr("fill", "var(--outline)"),
          // Wall
          h.rect
            .attr("x", "10")
            .attr("y", "32")
            .attr("width", "66")
            .attr("height", "44")
            .attr("rx", "4")
            .attr("fill", "var(--card)")
            .attr("stroke", "var(--outline-variant)")
            .attr("stroke-width", "1.5"),
          // Crimson pitched roof
          h.polygon.attr("points", "4,36 43,6 82,36").attr("fill", "var(--primary)"),
          // Snow eaves cap
          h.path
            .attr("d", "M2 36 Q 43 10 84 36")
            .attr("stroke", "var(--surface-container-lowest)")
            .attr("stroke-width", "4")
            .attr("stroke-linecap", "round"),
          // Door
          h.rect
            .attr("x", "36")
            .attr("y", "52")
            .attr("width", "14")
            .attr("height", "24")
            .attr("rx", "7")
            .attr("fill", "var(--secondary)"),
          // Warm glowing amber windows
          h.rect
            .attr("x", "18")
            .attr("y", "44")
            .attr("width", "12")
            .attr("height", "12")
            .attr("rx", "2")
            .attr("fill", "var(--tertiary)"),
          h.rect
            .attr("x", "56")
            .attr("y", "44")
            .attr("width", "12")
            .attr("height", "12")
            .attr("rx", "2")
            .attr("fill", "var(--tertiary)"),
        ),

        // Storybook Cottage 2 (right-center)
        h.g.attr("transform", "translate(284, 184)").children(
          h.rect
            .attr("x", "8")
            .attr("y", "28")
            .attr("width", "76")
            .attr("height", "46")
            .attr("rx", "4")
            .attr("fill", "var(--card)")
            .attr("stroke", "var(--outline-variant)")
            .attr("stroke-width", "1.5"),
          h.polygon.attr("points", "2,32 46,4 90,32").attr("fill", "var(--secondary)"),
          h.path
            .attr("d", "M2 32 Q 46 6 90 32")
            .attr("stroke", "var(--surface-container-lowest)")
            .attr("stroke-width", "4")
            .attr("stroke-linecap", "round"),
          // Warm attic round window + pair of downstairs windows
          h.circle.attr("cx", "46").attr("cy", "22").attr("r", "5").attr("fill", "var(--tertiary)"),
          h.rect
            .attr("x", "18")
            .attr("y", "42")
            .attr("width", "14")
            .attr("height", "14")
            .attr("rx", "2")
            .attr("fill", "var(--tertiary)"),
          h.rect
            .attr("x", "60")
            .attr("y", "42")
            .attr("width", "14")
            .attr("height", "14")
            .attr("rx", "2")
            .attr("fill", "var(--tertiary)"),
          h.rect
            .attr("x", "39")
            .attr("y", "48")
            .attr("width", "14")
            .attr("height", "26")
            .attr("rx", "3")
            .attr("fill", "var(--primary)"),
        ),

        // Foreground festive spruce trees
        h.g.children(
          h.rect
            .attr("x", "56")
            .attr("y", "264")
            .attr("width", "8")
            .attr("height", "18")
            .attr("rx", "2")
            .attr("fill", "var(--outline)"),
          h.polygon.attr("points", "60,196 34,266 86,266").attr("fill", "var(--secondary)"),
          h.polygon.attr("points", "60,176 40,232 80,232").attr("fill", "var(--secondary)"),
          h.circle
            .attr("cx", "60")
            .attr("cy", "174")
            .attr("r", "3.5")
            .attr("fill", "var(--tertiary)"),
          h.circle.attr("cx", "52").attr("cy", "224").attr("r", "3").attr("fill", "var(--primary)"),
          h.circle
            .attr("cx", "68")
            .attr("cy", "244")
            .attr("r", "3")
            .attr("fill", "var(--tertiary)"),

          h.rect
            .attr("x", "486")
            .attr("y", "262")
            .attr("width", "8")
            .attr("height", "18")
            .attr("rx", "2")
            .attr("fill", "var(--outline)"),
          h.polygon.attr("points", "490,192 462,264 518,264").attr("fill", "var(--secondary)"),
          h.polygon.attr("points", "490,170 468,228 512,228").attr("fill", "var(--secondary)"),
          h.circle
            .attr("cx", "490")
            .attr("cy", "168")
            .attr("r", "3.5")
            .attr("fill", "var(--tertiary)"),
          h.circle
            .attr("cx", "480")
            .attr("cy", "218")
            .attr("r", "3")
            .attr("fill", "var(--primary)"),
          h.circle
            .attr("cx", "500")
            .attr("cy", "240")
            .attr("r", "3")
            .attr("fill", "var(--primary)"),
        ),

        // Foreground snow drift ribbon
        h.path
          .attr(
            "d",
            "M8 286 Q 180 264 330 284 T 552 276 L552 288 C552 301 541 312 528 312 L32 312 C19 312 8 301 8 288 Z",
          )
          .attr("fill", "var(--surface-container-low)"),
      ),

      // Crisp rounded outer frame stroke rendered above clipped interior layers
      h.rect
        .attr("x", "8")
        .attr("y", "8")
        .attr("width", "544")
        .attr("height", "304")
        .attr("rx", "24")
        .attr("fill", "none")
        .attr("stroke", "var(--outline-variant)")
        .attr("stroke-width", "1.5"),
    );
}
