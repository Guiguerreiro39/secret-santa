import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, extname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "@effect/vitest";
import { THEME_COLOR_DARK, THEME_COLOR_LIGHT } from "#shared/ui/theme-provider";

const ROOT = resolve(process.cwd());
const SRC_DIR = join(ROOT, "src");
const STYLES_DIR = join(SRC_DIR, "styles");
const SHARED_UI_DIR = join(SRC_DIR, "shared", "ui");

const TOP_LAYER_OVERLAY_MODULES: ReadonlyArray<string> = ["menu.ts", "toast.ts", "tooltip.ts"];

/**
 * Lean retained Secret Santa `src/shared/ui/` primitive catalog.
 * Every module here must be actively imported by non-test application code.
 */
const RETAINED_UI_MODULES: ReadonlyArray<string> = [
  "alert",
  "alert-dialog",
  "app-shell",
  "badge",
  "button",
  "card",
  "dialog",
  "form",
  "icon",
  "input",
  "label",
  "menu",
  "router-feedback",
  "separator",
  "sheet",
  "skeleton",
  "spinner",
  "switch",
  "textarea",
  "theme-provider",
  "theme-switcher",
  "toast",
  "tooltip",
];

function walkFiles(dir: string): ReadonlyArray<string> {
  const results: Array<string> = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

function listAuditedSourceFiles(): ReadonlyArray<string> {
  return walkFiles(SRC_DIR).filter((file) => {
    const ext = extname(file);
    if (ext !== ".ts" && ext !== ".css") return false;
    if (basename(file) === "theme-hygiene.test.ts") return false;
    if (file.includes(`${join("src", "shared", "api", "generated")}`)) return false;
    return true;
  });
}

interface ContrastViolation {
  readonly theme: string;
  readonly fg: string;
  readonly bg: string;
  readonly ratio: number;
  readonly minRatio: number;
}

interface ContrastAuditResult {
  readonly checkedCount: number;
  readonly violations: ReadonlyArray<ContrastViolation>;
}

const SEMANTIC_CONTRAST_PAIRS: ReadonlyArray<readonly [fg: string, bg: string]> = [
  ["--foreground", "--background"],
  ["--on-surface", "--surface"],
  ["--on-surface", "--surface-dim"],
  ["--on-surface", "--surface-bright"],
  ["--on-surface", "--surface-container-lowest"],
  ["--on-surface", "--surface-container-low"],
  ["--on-surface", "--surface-container"],
  ["--on-surface", "--surface-container-high"],
  ["--on-surface", "--surface-container-highest"],
  ["--on-surface-variant", "--surface"],
  ["--on-surface-variant", "--surface-container-lowest"],
  ["--on-surface-variant", "--surface-container-low"],
  ["--on-surface-variant", "--surface-container"],
  ["--inverse-on-surface", "--inverse-surface"],
  ["--card-foreground", "--card"],
  ["--popover-foreground", "--popover"],
  ["--muted-foreground", "--muted"],
  ["--primary-foreground", "--primary"],
  ["--on-primary-container", "--primary-container"],
  ["--secondary-foreground", "--secondary"],
  ["--on-secondary-container", "--secondary-container"],
  ["--tertiary-foreground", "--tertiary"],
  ["--on-tertiary-container", "--tertiary-container"],
  ["--accent-foreground", "--accent"],
  ["--destructive-foreground", "--destructive"],
  ["--on-destructive-container", "--destructive-container"],
  ["--success-foreground", "--success"],
  ["--on-success-container", "--success-container"],
  ["--warning-foreground", "--warning"],
  ["--on-warning-container", "--warning-container"],
  ["--info-foreground", "--info"],
  ["--on-info-container", "--info-container"],
  ["--sidebar-foreground", "--sidebar"],
  ["--sidebar-primary-foreground", "--sidebar-primary"],
  ["--sidebar-accent-foreground", "--sidebar-accent"],
];

const THEME_CASCADES: ReadonlyArray<{
  readonly name: string;
  readonly selectors: ReadonlyArray<string>;
}> = [
  {
    name: "Snowy Morning (light)",
    selectors: [':root, [data-theme="north-pole"]'],
  },
  {
    name: "Christmas Eve Hearth (dark)",
    selectors: [':root, [data-theme="north-pole"]', '.dark, .dark[data-theme="north-pole"]'],
  },
];

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function oklchToRelativeLuminance(raw: string): number {
  const match = raw
    .trim()
    .match(/^oklch\(\s*([+-]?\d*\.?\d+)(%?)\s+([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)(?:deg)?\s*\)$/i);
  if (!match) {
    throw new Error(`Expected oklch(L C H) color token, got: "${raw}"`);
  }

  const rawL = Number(match[1]);
  const l = match[2] === "%" ? rawL / 100 : rawL;
  const c = Number(match[3]);
  const hDeg = Number(match[4]);
  const hRad = (hDeg * Math.PI) / 180;

  const a = c * Math.cos(hRad);
  const b = c * Math.sin(hRad);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const rLin = clamp01(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3);
  const gLin = clamp01(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3);
  const bLin = clamp01(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3);

  return 0.2126 * rLin + 0.7152 * gLin + 0.0722 * bLin;
}

function oklchContrastRatio(fg: string, bg: string): number {
  const y1 = oklchToRelativeLuminance(fg);
  const y2 = oklchToRelativeLuminance(bg);
  const lighter = Math.max(y1, y2);
  const darker = Math.min(y1, y2);
  return (lighter + 0.05) / (darker + 0.05);
}

function normalizeSelector(selector: string): string {
  return selector
    .replace(/\s+/g, " ")
    .replace(/\s*,\s*/g, ", ")
    .trim();
}

function parseCssCustomPropertyBlocks(
  css: string,
): ReadonlyMap<string, ReadonlyMap<string, string>> {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks = new Map<string, Map<string, string>>();
  const blockRegex = /([^{}@]+)\{([^{}]*)\}/g;

  for (const match of withoutComments.matchAll(blockRegex)) {
    const selector = normalizeSelector(match[1] ?? "");
    const body = match[2] ?? "";
    if (!selector) continue;

    const props = blocks.get(selector) ?? new Map<string, string>();
    const declRegex = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
    for (const decl of body.matchAll(declRegex)) {
      const name = decl[1]?.trim();
      const value = decl[2]?.trim();
      if (name && value) {
        props.set(name, value);
      }
    }
    blocks.set(selector, props);
  }

  return blocks;
}

function resolveTokenValue(
  tokenName: string,
  tokens: ReadonlyMap<string, string>,
  seen: ReadonlySet<string> = new Set(),
): string | undefined {
  if (seen.has(tokenName)) {
    throw new Error(`Circular CSS custom property reference involving ${tokenName}`);
  }
  const raw = tokens.get(tokenName);
  if (raw === undefined) return undefined;

  const varMatch = raw.match(/^var\(\s*(--[a-z0-9-]+)\s*\)$/i);
  if (!varMatch) return raw;

  const target = varMatch[1];
  if (!target) return raw;
  const nextSeen = new Set(seen);
  nextSeen.add(tokenName);
  return resolveTokenValue(target, tokens, nextSeen);
}

function auditThemeContrast(css: string): ContrastAuditResult {
  const blocks = parseCssCustomPropertyBlocks(css);
  const violations: Array<ContrastViolation> = [];
  let checkedCount = 0;

  for (const cascade of THEME_CASCADES) {
    const hasOwnSelector = blocks.has(cascade.selectors[cascade.selectors.length - 1] ?? "");
    if (!hasOwnSelector) continue;

    const merged = new Map<string, string>();
    for (const selector of cascade.selectors) {
      const block = blocks.get(selector);
      if (!block) continue;
      for (const [key, value] of block) {
        merged.set(key, value);
      }
    }

    for (const [fg, bg] of SEMANTIC_CONTRAST_PAIRS) {
      const fgValue = resolveTokenValue(fg, merged);
      const bgValue = resolveTokenValue(bg, merged);
      if (!fgValue || !bgValue) continue;

      const ratio = oklchContrastRatio(fgValue, bgValue);
      const minRatio = 4.5;
      checkedCount += 1;

      if (ratio < minRatio) {
        violations.push({
          theme: cascade.name,
          fg,
          bg,
          ratio: Number(ratio.toFixed(2)),
          minRatio,
        });
      }
    }
  }

  return { checkedCount, violations };
}

const UNPREFIXED_LAYOUT_EXACT = new Set<string>([
  "static",
  "fixed",
  "absolute",
  "relative",
  "sticky",
  "block",
  "inline",
  "inline-block",
  "flex",
  "inline-flex",
  "grid",
  "inline-grid",
  "table",
  "inline-table",
  "contents",
  "flow-root",
]);

const UNPREFIXED_LAYOUT_PREFIX_REGEX =
  /^-?(?:inset|inset-x|inset-y|top|right|bottom|left|start|end|z|w|h|size|p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|overflow|whitespace)-.+$/;

const FOCUS_NOT_SR_ONLY_REGEX = /\bfocus(?:-visible)?:not-sr-only\b/;
const QUOTED_LITERAL_REGEX =
  /"([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)'|`([^`\\]*(?:\\.[^`\\]*)*)`/g;
const CN_CALL_OPENER_REGEX = /\bcn\s*\(/g;

interface CnCallSpan {
  readonly start: number;
  readonly end: number;
  readonly argsText: string;
}

function extractCnCalls(source: string): ReadonlyArray<CnCallSpan> {
  const calls: Array<CnCallSpan> = [];

  for (const match of source.matchAll(CN_CALL_OPENER_REGEX)) {
    const start = match.index ?? 0;
    const argsStart = start + match[0].length;
    let depth = 1;
    let i = argsStart;
    let quote: '"' | "'" | "`" | null = null;

    while (i < source.length && depth > 0) {
      const ch = source[i];
      const next = source[i + 1];

      if (quote !== null) {
        if (ch === "\\") {
          i += 2;
          continue;
        }
        if (ch === quote) {
          quote = null;
        }
        i += 1;
        continue;
      }

      if (ch === "/" && next === "/") {
        const newline = source.indexOf("\n", i + 2);
        i = newline === -1 ? source.length : newline + 1;
        continue;
      }
      if (ch === "/" && next === "*") {
        const close = source.indexOf("*/", i + 2);
        i = close === -1 ? source.length : close + 2;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") {
        quote = ch;
        i += 1;
        continue;
      }
      if (ch === "(") {
        depth += 1;
      } else if (ch === ")") {
        depth -= 1;
        if (depth === 0) {
          calls.push({
            start,
            end: i + 1,
            argsText: source.slice(argsStart, i),
          });
          break;
        }
      }
      i += 1;
    }
  }

  return calls;
}

function collectUnprefixedLayoutTokens(classList: string): ReadonlyArray<string> {
  const cleaned = classList.replace(/\$\{[^}]*\}/g, " ");
  const bad: Array<string> = [];
  for (const token of cleaned.split(/\s+/)) {
    if (!token || token.includes(":")) continue;
    if (UNPREFIXED_LAYOUT_EXACT.has(token) || UNPREFIXED_LAYOUT_PREFIX_REGEX.test(token)) {
      bad.push(token);
    }
  }
  return bad;
}

function findFocusNotSrOnlyLayoutViolations(source: string): ReadonlyArray<string> {
  const violations: Array<string> = [];
  const coveredRanges: Array<readonly [start: number, end: number]> = [];

  for (const call of extractCnCalls(source)) {
    if (!FOCUS_NOT_SR_ONLY_REGEX.test(call.argsText)) continue;

    coveredRanges.push([call.start, call.end]);

    const combined = [...call.argsText.matchAll(QUOTED_LITERAL_REGEX)]
      .map((m) => m[1] ?? m[2] ?? m[3] ?? "")
      .join(" ");
    violations.push(...collectUnprefixedLayoutTokens(combined));
  }

  for (const literalMatch of source.matchAll(QUOTED_LITERAL_REGEX)) {
    const content = literalMatch[1] ?? literalMatch[2] ?? literalMatch[3] ?? "";
    if (!FOCUS_NOT_SR_ONLY_REGEX.test(content)) continue;

    const index = literalMatch.index ?? 0;
    const insideCoveredCall = coveredRanges.some(([start, end]) => index >= start && index <= end);
    if (insideCoveredCall) continue;

    violations.push(...collectUnprefixedLayoutTokens(content));
  }

  return violations;
}

describe("Cozy Storybook North Pole theme & UI catalog hygiene", () => {
  it("pins Tailwind v4 scanning to the application source root in src/styles/index.css", () => {
    const indexCss = readFileSync(join(STYLES_DIR, "index.css"), "utf8");

    expect(indexCss).toContain('@import "tailwindcss" source("../");');
    expect(indexCss).not.toMatch(/@import\s+["']tailwindcss["']\s*;/);
  });

  it("enforces zero #hex literals, Cozy Storybook North Pole typography, both Christmas modes, and reduced-motion keyframes in src/styles/theme.css", () => {
    const css = readFileSync(join(STYLES_DIR, "theme.css"), "utf8");

    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).toContain("accent-color: var(--primary);");
    expect(css).toContain('[data-theme="north-pole"]');
    expect(css).toContain('.dark[data-theme="north-pole"]');
    expect(css).not.toContain("warm-tactile");
    expect(css).not.toContain("editorial-slate");
    expect(css).not.toContain("neo-brutalist");
    expect(css).toContain('"Fraunces"');
    expect(css).toContain('"Nunito"');
    expect(css).toContain('"JetBrains Mono"');
    expect(css).toContain("@utility shadow-tactile");
    expect(css).toContain("@utility interactive-tactile");
    expect(css).toContain("@keyframes snowfall-drift");
    expect(css).toContain("@keyframes fairy-twinkle");
    expect(css).toContain("@keyframes gift-wiggle");
    expect(css).toContain("@keyframes gift-lid-pop");
    expect(css).toContain("@keyframes gift-reveal-bloom");
    expect(css).toContain("prefers-reduced-motion: reduce");

    const infoMatches = css.match(/--info:/g) ?? [];
    expect(infoMatches.length).toBeGreaterThanOrEqual(2);
  });

  it("enforces WCAG AA (>= 4.5:1) contrast ratios with zero exceptions across Snowy Morning and Christmas Eve Hearth palettes", () => {
    expect(oklchContrastRatio("oklch(1 0 0)", "oklch(0 0 0)")).toBeCloseTo(21, 5);
    expect(oklchContrastRatio("oklch(0.5 0.1 180)", "oklch(0.5 0.1 180)")).toBeCloseTo(1, 5);

    const failingCss = `
      :root, [data-theme="north-pole"] {
        --background: oklch(0.95 0 0);
        --foreground: oklch(0.8 0 0);
      }
    `;
    const syntheticAudit = auditThemeContrast(failingCss);
    expect(syntheticAudit.checkedCount).toBe(1);
    expect(syntheticAudit.violations.length).toBe(1);
    expect(syntheticAudit.violations[0]?.ratio).toBeLessThan(4.5);

    const css = readFileSync(join(STYLES_DIR, "theme.css"), "utf8");
    const realAudit = auditThemeContrast(css);
    expect(realAudit.checkedCount).toBe(THEME_CASCADES.length * SEMANTIC_CONTRAST_PAIRS.length);
    expect(realAudit.violations).toEqual([]);
  });

  it("bans tw-animate-css and shadcn/tailwind.css imports in src/styles/**", () => {
    const styleFiles = walkFiles(STYLES_DIR).filter((file) => extname(file) === ".css");
    expect(styleFiles.length).toBeGreaterThan(0);

    for (const file of styleFiles) {
      const content = readFileSync(file, "utf8");
      expect(content).not.toContain("tw-animate-css");
      expect(content).not.toContain("shadcn/tailwind.css");
    }
  });

  it("bans arbitrary color utilities, transition-all, inline color/shadow literals, chunky-shadow, and Radix data-[state=*] selectors", () => {
    const files = listAuditedSourceFiles();

    const forbiddenPatterns: ReadonlyArray<{ readonly name: string; readonly regex: RegExp }> = [
      { name: "arbitrary hex utility", regex: /-\[#[0-9a-fA-F]{3,8}\]/ },
      { name: "arbitrary rgb utility", regex: /-\[rgba?\(/ },
      { name: "arbitrary hsl utility", regex: /-\[hsla?\(/ },
      { name: "arbitrary oklch utility", regex: /-\[oklch\(/ },
      { name: "transition-all utility", regex: /\btransition-all\b/ },
      { name: "legacy chunky-shadow", regex: /\bchunky-shadow\b/ },
      { name: "Radix data-[state=*] selector", regex: /data-\[state=/ },
      {
        name: "inline color/shadow style literal",
        regex:
          /style\(\s*\{[^}]*(?:color|background|backgroundColor|borderColor|fill|stroke|boxShadow)\s*:\s*["'](?:#|rgb|hsl|oklch)/,
      },
      {
        name: "inline style attribute color/shadow literal",
        regex:
          /style\s*[:=]\s*["'][^"']*(?:color|background|border-color|fill|stroke|box-shadow)\s*:\s*(?:#|rgb|hsl|oklch)/i,
      },
    ];

    const violations: Array<string> = [];
    for (const file of files) {
      const content = readFileSync(file, "utf8");
      for (const pattern of forbiddenPatterns) {
        if (pattern.regex.test(content)) {
          violations.push(`${relative(ROOT, file)}: matched ${pattern.name}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("catches unprefixed layout utilities paired with Tailwind v4 focus:not-sr-only across src/", () => {
    expect(
      findFocusNotSrOnlyLayoutViolations(
        'h.a.class("sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2")',
      ),
    ).toEqual([]);

    expect(
      findFocusNotSrOnlyLayoutViolations(
        'h.a.class("sr-only focus:not-sr-only fixed top-3 left-3 z-50")',
      ),
    ).toEqual(["fixed", "top-3", "left-3", "z-50"]);

    const files = listAuditedSourceFiles();

    let skipLinkMatches = 0;
    const violations: Array<string> = [];
    for (const file of files) {
      const content = readFileSync(file, "utf8");
      if (/focus(?:-visible)?:not-sr-only/.test(content)) {
        skipLinkMatches += 1;
      }
      const badTokens = findFocusNotSrOnlyLayoutViolations(content);
      if (badTokens.length > 0) {
        violations.push(`${relative(ROOT, file)}: unprefixed ${badTokens.join(", ")}`);
      }
    }

    expect(skipLinkMatches).toBeGreaterThanOrEqual(1);
    expect(violations).toEqual([]);
  });

  it("requires POPOVER_RESET in all retained anchored top-layer overlay modules in src/shared/ui/", () => {
    const uiFiles = new Set(
      readdirSync(SHARED_UI_DIR).filter(
        (name) => name.endsWith(".ts") && !name.endsWith(".test.ts") && !name.endsWith(".cases.ts"),
      ),
    );

    for (const overlay of TOP_LAYER_OVERLAY_MODULES) {
      expect(uiFiles.has(overlay), `${overlay} must exist in src/shared/ui/`).toBe(true);
      const content = readFileSync(join(SHARED_UI_DIR, overlay), "utf8");
      expect(content, `${overlay} must reference POPOVER_RESET`).toContain("POPOVER_RESET");
    }
  });

  it("enforces exact pruned UI catalog and 100% active non-test imports in src/shared/ui/", () => {
    const uiModules = readdirSync(SHARED_UI_DIR)
      .filter(
        (name) => name.endsWith(".ts") && !name.endsWith(".test.ts") && !name.endsWith(".cases.ts"),
      )
      .map((name) => name.slice(0, -3))
      .sort();

    expect(uiModules).toEqual([...RETAINED_UI_MODULES].sort());

    const nonTestSourceFiles = walkFiles(SRC_DIR).filter((file) => {
      if (!file.endsWith(".ts")) return false;
      if (file.endsWith(".test.ts") || file.endsWith(".cases.ts")) return false;
      if (file.startsWith(join(SRC_DIR, "test"))) return false;
      return true;
    });

    const sourceContents = nonTestSourceFiles.map((file) => ({
      file,
      content: readFileSync(file, "utf8"),
    }));

    const unused: Array<string> = [];
    for (const mod of uiModules) {
      const fullPath = join(SHARED_UI_DIR, `${mod}.ts`);
      const importedByAnother = sourceContents.some(({ file, content }) => {
        if (file === fullPath) return false;
        return (
          content.includes(`#shared/ui/${mod}"`) ||
          content.includes(`#shared/ui/${mod}'`) ||
          content.includes(`./${mod}.ts"`) ||
          content.includes(`./${mod}.ts'`)
        );
      });
      if (!importedByAnother) {
        unused.push(`src/shared/ui/${mod}.ts`);
      }
    }

    expect(unused).toEqual([]);
  });

  it("keeps ThemeProvider meta theme-color literals synchronized with --surface in theme.css", () => {
    const themeCss = readFileSync(join(STYLES_DIR, "theme.css"), "utf8");
    const blocks = parseCssCustomPropertyBlocks(themeCss);
    const lightBlock = blocks.get(':root, [data-theme="north-pole"]');
    const darkBlock = blocks.get('.dark, .dark[data-theme="north-pole"]');

    expect(lightBlock).toBeDefined();
    expect(darkBlock).toBeDefined();

    const lightSurface = lightBlock ? resolveTokenValue("--surface", lightBlock) : undefined;
    const darkSurface = darkBlock ? resolveTokenValue("--surface", darkBlock) : undefined;

    expect(THEME_COLOR_LIGHT).toBe(lightSurface);
    expect(THEME_COLOR_DARK).toBe(darkSurface);
  });
});
