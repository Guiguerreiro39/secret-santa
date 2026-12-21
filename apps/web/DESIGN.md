# Design System: Cozy Storybook North Pole

**Product:** Secret Santa — Family Gift Exchange Web Application
**Theme Key:** `north-pole` (`data-theme="north-pole"`)
**Modes:** **Snowy Morning** (Light, default) & **Christmas Eve Hearth** (Dark, `.dark`)
**Token Source of Truth:** `apps/web/src/styles/theme.css` (100% OKLCH, zero `#hex` literals)

---

## 1. Visual Theme & Atmosphere

**Cozy Storybook North Pole** draws inspiration from classic holiday picture books, letterpress Christmas cards, snow-dusted spruce forests, and candlelight on Christmas Eve. It balances joyful seasonal magic with effortless clarity so any relative—from tech-savvy cousins to grandparents on a phone—can organize or unwrap a Secret Santa gift without confusion.

- **Snowy Morning (Light Mode):** Warm frosted-snow canvas (`--surface`), pure snow card paper (`--surface-container-lowest`), deep evergreen pine ink (`--on-surface`), holly-berry crimson actions (`--primary`), evergreen spruce accents (`--secondary`), and antique starlight gold highlights (`--tertiary`). Feels crisp, bright, inviting, and calm—never harsh primary red/green.
- **Christmas Eve Hearth (Dark Mode):** Deep pine-midnight twilight canvas (`--surface`), elevated spruce-charcoal hearth cards (`--surface-container-low`), warm candlelight cream ink (`--on-surface`), glowing cranberry actions (`--primary`), frosted mint-pine accents (`--secondary`), and warm fairy-light amber-gold highlights (`--tertiary`). Feels intimate and cozy while keeping crystal-clear legibility.
- **Anti-Patterns Refused:** No neon Christmas green/red clashes, no dark-only UI, no harsh neobrutalist hard-block shadows, no emoji standing in for UI icons (use `lucide` icons or our 4 bespoke token-driven SVGs), no cluttering eyebrows/kickers above headings, and zero sound effects by default.

---

## 2. Color Palette & Roles (100% OKLCH)

Every foreground/background pair across **both** modes is mechanically verified by `apps/web/src/shared/ui/theme-hygiene.test.ts` to meet **WCAG 2.1 AA (`>= 4.5:1`)** with zero exceptions.

### 2.1 Snowy Morning (Light Mode — `:root, [data-theme="north-pole"]`)

| Semantic Token | Descriptive Name | OKLCH Value | Functional Role |
| :--- | :--- | :--- | :--- |
| `--background`, `--surface` | Warm Frosted Snow | `oklch(0.985 0.008 82)` | Primary page canvas |
| `--surface-bright` | Sunlit Frost | `oklch(0.992 0.006 82)` | Brightest sunlit surface accents |
| `--surface-dim` | Winter Dusk Parchment | `oklch(0.915 0.012 80)` | Recessed backdrop bands |
| `--surface-container-lowest` | Pure Snow Paper | `oklch(1 0 0)` | Elevated cards (`--card`), dialogs, popovers |
| `--surface-container-low` | Warm Cream Linen | `oklch(0.968 0.011 82)` | Secondary cards, Spoiler Shield panels |
| `--surface-container` | Soft Birch Mist | `oklch(0.948 0.014 80)` | Muted strips, subtle input wells, badges |
| `--surface-container-high` | Frosted Oat | `oklch(0.928 0.016 78)` | Hover fills on neutral controls |
| `--surface-container-highest` | Winter Stone | `oklch(0.904 0.018 76)` | Inactive switch tracks, pressed neutral fills |
| `--foreground`, `--on-surface` | Deep Pine Ink | `oklch(0.215 0.024 162)` | Primary headings and body copy |
| `--on-surface-variant` | Cedar Slate | `oklch(0.415 0.026 158)` | Secondary labels, helper text, metadata |
| `--inverse-surface` | Hearth Night Pine | `oklch(0.235 0.028 164)` | Tooltips & inverted snackbars |
| `--inverse-on-surface` | Frost Cream | `oklch(0.965 0.01 82)` | Copy on inverted surfaces |
| `--scrim` | Pine Twilight Scrim | `oklch(0.165 0.024 162)` | Modal, dialog, and sheet backdrop overlay (`bg-scrim/50`) |
| `--primary` | Holly-Berry Crimson | `oklch(0.465 0.195 22)` | Primary CTA buttons, active focus rings, gift ribbon |
| `--primary-foreground` | Snow White | `oklch(0.995 0.004 80)` | Text/icons on `--primary` |
| `--primary-container` | Soft Ribbon Blush | `oklch(0.935 0.036 22)` | Tinted holiday highlights, active mobile nav |
| `--on-primary-container` | Deep Holly Berry | `oklch(0.345 0.155 22)` | High-contrast ink on `--primary-container` |
| `--secondary` | Evergreen Spruce | `oklch(0.425 0.095 156)` | Secondary actions, "Sent" / "Revealed" success state |
| `--secondary-foreground` | Snow Frost | `oklch(0.995 0.004 150)` | Text/icons on `--secondary` |
| `--secondary-container` | Frosted Pine Tint | `oklch(0.918 0.042 152)` | Success badges, Spoiler Shield badges |
| `--on-secondary-container` | Deep Spruce Ink | `oklch(0.295 0.082 156)` | High-contrast ink on `--secondary-container` |
| `--tertiary` | Warm Starlight Gold | `oklch(0.475 0.115 76)` | Festive accents, pending/warning states, stars |
| `--tertiary-foreground` | Warm Ivory | `oklch(0.995 0.005 85)` | Text/icons on `--tertiary` |
| `--tertiary-container` | Candlelit Ribbon Wash | `oklch(0.938 0.068 86)` | Warning banners, gift-hint callout cards |
| `--on-tertiary-container` | Deep Burnished Brass | `oklch(0.335 0.088 74)` | High-contrast ink on `--tertiary-container` |
| `--destructive` | Winter Mulberry Red | `oklch(0.475 0.198 25)` | Destructive confirmations (Delete, Reset, Failed mail) |
| `--destructive-foreground` | Pure Snow | `oklch(0.995 0.004 25)` | Text/icons on `--destructive` |
| `--destructive-container` | Soft Berry Rose | `oklch(0.932 0.042 25)` | Error alerts, failed delivery badges |
| `--on-destructive-container` | Deep Mulberry Ink | `oklch(0.355 0.162 25)` | High-contrast ink on `--destructive-container` |
| `--info` | Winter Frost Blue | `oklch(0.465 0.118 240)` | Informational highlights & SSE live indicators |
| `--info-foreground` | Pure Snow | `oklch(0.995 0.004 240)` | Text/icons on `--info` |
| `--info-container` | Glacier Mist | `oklch(0.928 0.036 238)` | Informational alerts |
| `--on-info-container` | Deep Midnight Frost | `oklch(0.315 0.095 240)` | High-contrast ink on `--info-container` |
| `--outline` | Weathered Pine Bark | `oklch(0.56 0.025 155)` | Strong control outlines & focus affordances |
| `--outline-variant` | Warm Parchment Line | `oklch(0.845 0.022 76)` | Hairline borders (`--border`, `--input`), dividers |

### 2.2 Christmas Eve Hearth (Dark Mode — `.dark, .dark[data-theme="north-pole"]`)

| Semantic Token | Descriptive Name | OKLCH Value | Functional Role |
| :--- | :--- | :--- | :--- |
| `--background`, `--surface` | Deep Pine-Midnight | `oklch(0.165 0.024 166)` | Primary Christmas Eve night canvas |
| `--surface-bright` | Hearth Spruce Glow | `oklch(0.258 0.026 164)` | Highlighted dark surfaces |
| `--surface-dim` | Deepest Winter Night | `oklch(0.132 0.02 166)` | Recessed wells |
| `--surface-container-lowest` | Midnight Fir | `oklch(0.125 0.018 166)` | Deepest inset containers |
| `--surface-container-low` | Hearth Timber Pine | `oklch(0.2 0.025 165)` | Elevated cards (`--card`), dialogs |
| `--surface-container` | Evergreen Slate | `oklch(0.232 0.026 164)` | Popovers (`--popover`), muted pills |
| `--surface-container-high` | Lit Pine Bough | `oklch(0.268 0.028 163)` | Hover fills on dark surfaces |
| `--surface-container-highest` | Frosted Cedar | `oklch(0.308 0.03 162)` | Inactive switch tracks, active neutral fills |
| `--foreground`, `--on-surface` | Warm Candlelight Cream | `oklch(0.958 0.014 84)` | Primary headings and body copy |
| `--on-surface-variant` | Frosted Pine Sage | `oklch(0.808 0.026 146)` | Secondary labels, helper copy, metadata |
| `--inverse-surface` | Snowy Cream | `oklch(0.945 0.014 82)` | Inverted tooltips & callouts |
| `--inverse-on-surface` | Deep Pine Ink | `oklch(0.215 0.024 162)` | Text on inverted surfaces |
| `--scrim` | Midnight Pine Scrim | `oklch(0.085 0.02 164)` | Modal, dialog, and sheet backdrop overlay (`bg-scrim/50`) |
| `--primary` | Glowing Cranberry | `oklch(0.735 0.162 20)` | Primary CTA buttons, focus rings, gift ribbon |
| `--primary-foreground` | Deep Hearth Wine | `oklch(0.175 0.045 20)` | Crisp dark ink on luminous `--primary` |
| `--primary-container` | Mulled Cranberry | `oklch(0.365 0.132 20)` | Holiday highlight badges & active mobile nav |
| `--on-primary-container` | Warm Snow Blush | `oklch(0.955 0.028 24)` | Ink on `--primary-container` |
| `--secondary` | Frosted Mint-Pine | `oklch(0.775 0.105 154)` | Secondary buttons & success state |
| `--secondary-foreground` | Deep Pine Night | `oklch(0.165 0.04 158)` | Crisp dark ink on `--secondary` |
| `--secondary-container` | Evergreen Canopy | `oklch(0.335 0.072 156)` | Success & Spoiler Shield containers |
| `--on-secondary-container` | Pale Pine Frost | `oklch(0.925 0.052 152)` | Ink on `--secondary-container` |
| `--tertiary` | Candlelight Amber-Gold | `oklch(0.845 0.132 84)` | Warm fairy-light gold accents & warnings |
| `--tertiary-foreground` | Deep Hearth Bronze | `oklch(0.205 0.048 76)` | Crisp dark ink on `--tertiary` |
| `--tertiary-container` | Aged Brass Hearth | `oklch(0.385 0.088 80)` | Warning & gift-hint callout cards |
| `--on-tertiary-container` | Starlight Cream | `oklch(0.955 0.068 88)` | Ink on `--tertiary-container` |
| `--destructive` | Hearth Ember Coral | `oklch(0.725 0.175 24)` | Destructive buttons |
| `--destructive-foreground` | Deep Ember Dark | `oklch(0.175 0.048 24)` | Ink on `--destructive` |
| `--destructive-container` | Roasted Berry | `oklch(0.355 0.128 24)` | Error banners & failed delivery pills |
| `--on-destructive-container` | Soft Ember Cream | `oklch(0.95 0.035 24)` | Ink on `--destructive-container` |
| `--info` | Starry Frost Blue | `oklch(0.775 0.112 238)` | Live SSE & informational accents |
| `--info-foreground` | Deep Winter Navy | `oklch(0.17 0.04 242)` | Ink on `--info` |
| `--info-container` | Polar Dusk Blue | `oklch(0.325 0.078 240)` | Informational alert container |
| `--on-info-container` | Pale Glacier Cream | `oklch(0.935 0.036 238)` | Ink on `--info-container` |
| `--outline` | Moonlit Spruce | `oklch(0.615 0.03 158)` | Prominent borders |
| `--outline-variant` | Pine Shadow Border | `oklch(0.355 0.028 162)` | Hairline borders (`--border`, `--input`), dividers |

---

## 3. Typography Rules

Loaded via Google Fonts in `apps/web/index.html` and mapped through `@theme inline`:

| Role | Font Family | Weights | Usage & Character |
| :--- | :--- | :--- | :--- |
| **Display & Headings** (`--font-display`, `--font-serif`) | `Fraunces` (optical size `9..144`), Georgia, serif | 500, 600, 700, 800 | Storybook warmth for hero headlines, card titles, revealed recipient name, and festive dialog titles. Letter-spacing `-0.02em` on display sizes (never tighter than `-0.04em`), balanced wrapping (`text-balance`). |
| **Body & UI** (`--font-sans`) | `Nunito`, ui-sans-serif, system-ui, sans-serif | 400, 500, 600, 700 | Friendly rounded humanist legibility across forms, participant rows, buttons, and holiday notes. Body measure constrained to `65–75ch` (`max-w-prose`). |
| **Metadata & Codes** (`--font-mono`) | `JetBrains Mono`, ui-monospace, monospace | 400, 500, 600 | Strictly reserved for unique Secret Santa List IDs, copied URLs, and diagnostic timestamps—never decorative prose. |

### Type Scale
- `text-display-lg`: `3rem` / `3.5rem` line-height, weight `700`, `-0.02em` (Landing hero, revealed recipient spotlight)
- `text-headline-xl`: `2.5rem` / `3rem`, weight `700`, `-0.02em`
- `text-headline-lg`: `2rem` / `2.5rem`, weight `700`
- `text-headline-md`: `1.5rem` / `2rem`, weight `600` (Card & section titles)
- `text-headline-sm` / `text-title-md`: `1.25rem` / `1.75rem`, weight `600`
- `text-body-lg`: `1.125rem` / `1.75rem`, weight `500` (Hero lead & reveal greeting)
- `text-body-md`: `1rem` / `1.5rem`, weight `400`
- `text-body-sm`: `0.875rem` / `1.25rem`, weight `400`
- `text-label-lg` / `text-label-md` / `text-label-sm`: `0.875rem` / `0.75rem`, weight `600`–`700`

---

## 4. Geometry, Spacing & Elevation

- **Base Radius Seed:** `--radius: 0.75rem` (12px).
  - **Cards, Dialogs & Hero Containers:** Gently rounded storybook corners (`rounded-2xl`, 16px).
  - **Buttons, Inputs & Navigation Items:** Tactile soft-rounded corners (`rounded-xl`, 12px).
  - **Badges, Status Pills & Switches:** Pill-shaped (`rounded-full`).
- **Spacing Rhythm:** 4px baseline grid (`gap-4` inside related controls, `gap-6`/`gap-8` between card groups, `py-8` to `py-12` page rhythm). Always place more vertical space above section headings than below them.
- **Depth & Elevation:** Soft, pine-tinted diffused shadows (`--shadow-color: 24 44 36` in Snowy Morning; `4 12 9` in Christmas Eve Hearth) paired with subtle `1px` `--outline-variant` framing on interactive cards. Hovering tactile buttons/cards gives a gentle `-2px` lift (`interactive-tactile`) and settles smoothly on active press (`0px` lift).

---

## 5. Motion & Festive Choreography

All animations honor `@media (prefers-reduced-motion: reduce)` by disabling ambient loops and collapsing multi-stage reveals to an immediate accessible fade. Audio is **silent by default**.

### Motion Tokens (`src/styles/theme.css`)
- `--motion-fast: 150ms` — micro-interactions (focus rings, button press, switch thumb)
- `--motion-base: 260ms` — modals, sheets, Spoiler Shield reveal toggle
- `--motion-slow: 480ms` — card entrances, status transitions
- `--motion-unwrap: 1800ms` — total 3-stage Christmas gift unwrap sequence
- `--ease-storybook: cubic-bezier(0.22, 1, 0.36, 1)` — smooth exponential ease-out
- `--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1)` — playful gift-lid pop overshoot

### Keyframes & Signatures
1. **Gentle Snowfall (`snowfall-drift`, `.animate-snowfall`):** Subtle, low-opacity ambient snow dots drifting diagonally on the landing and reveal shells (`12s–18s` linear infinite, `pointer-events-none`, `aria-hidden="true"`). Pauses completely under `prefers-reduced-motion`.
2. **Twinkling Fairy Lights (`fairy-twinkle`, `.animate-twinkle`):** Warm breathing opacity & glow pulse (`2.8s` ease-in-out infinite with staggered delays) applied to fairy-light garland bulbs and starry accents.
3. **3-Stage Interactive Gift Unwrap (`~1.8s` total on `/reveal/:token`):**
   - **Stage 1 — Anticipation Wiggle (`0ms–550ms`, `.animate-gift-wiggle`):** Playful side-to-side tilt (`-4deg` -> `+4deg`) and slight vertical squash as the ribbon strains.
   - **Stage 2 — Bow Untie & Lid Pop (`550ms–1150ms`, `.animate-gift-lid-pop`):** Gift lid lifts and tilts up (`translateY(-44px) rotate(-14deg)`) with `--ease-spring` while starlight sparkle rays expand from the box opening.
   - **Stage 3 — Recipient Reveal Bloom (`1150ms–1800ms`, `.animate-gift-reveal`):** The assigned recipient's name (in `Fraunces` display type) and optional gift hint bloom upward into view inside a warm gold-bordered keepsake card, accompanied by a **Replay Animation** button.

---

## 6. Four Bespoke Token-Driven Inline SVG Illustrations

All four illustrations are authored as crisp, geometric vector SVG components styled exclusively via CSS custom properties (`var(--primary)`, `var(--secondary)`, `var(--tertiary)`, `var(--surface-container-*)`, `var(--on-surface)`—**zero `#hex` literals**) so they re-theme automatically between **Snowy Morning** and **Christmas Eve Hearth**:

1. **North Pole Sleigh & Snowy Village (`NorthPoleHeroIllustration`):**
   - *Where:* Landing page (`/`) hero companion visual.
   - *Composition:* Layered geometric snow hills (`--surface-container-low`, `--surface-container`), stylized evergreen spruce silhouettes (`--secondary`), cozy storybook cottages with glowing amber windows (`--tertiary`), a twinkling winter star sky, and Santa's sleigh silhouetted in a graceful arc (`--primary`, `--tertiary`).
2. **Interactive Layered Christmas Gift Box (`ChristmasGiftBoxIllustration`):**
   - *Where:* Public reveal screen (`/reveal/:token`) interactive centerpiece.
   - *Composition:* Distinct SVG `<g>` layers (`gift-shadow`, `gift-body`, `gift-ribbon-vertical`, `gift-lid`, `gift-bow`, `gift-sparkles`) styled with Holly-Berry Crimson (`--primary`) wrapping, Starlight Gold (`--tertiary`) satin ribbon & bow, and Evergreen Spruce (`--secondary`) pine-sprig tag. Animates across `sealed` -> `unwrapping` -> `revealed` states.
3. **Cozy Snowman Helper (`SnowmanHelperIllustration`):**
   - *Where:* Empty Draft participant roster on `/lists/:id`, revoked/invalid `/reveal/:token` notice, and Christmas 404 (`/*`) page.
   - *Composition:* Crisp geometric stacked snow circles (`--surface-container-lowest` with `--outline-variant` stroke), knitted holly-crimson scarf (`--primary`), spruce winter cap (`--secondary`), carrot/gold nose & lantern glow (`--tertiary`), and friendly pine-ink eyes (`--on-surface`).
4. **Twinkling Holly & Fairy-Lights Garland (`FairyLightsGarlandIllustration`):**
   - *Where:* Decorative header accent above hero cards, Passphrase Unlock Gate, and reveal keepsake card.
   - *Composition:* Delicate curved pine-bough wire (`--secondary`) draped across the card top with geometric holly leaves (`--secondary`), clustered holly berries (`--primary`), and warm glowing fairy-light bulbs (`--tertiary`, `--primary`, `--secondary`) pulsing gently with staggered `.animate-twinkle` delays.

---

## 7. Component Stylings & Layout Principles

- **Buttons:** Tactile `rounded-xl` pills with `interactive-tactile` elevation. Primary actions use Holly-Berry Crimson (`--primary`); festive positive actions (Draw & Send Emails) can pair with `--secondary` or `--primary`; destructive confirmations (Delete List, Reset to Draft) use `--destructive` inside an `AlertDialog`.
- **Cards & Containers:** `rounded-2xl` Pure Snow Paper (`--card`) with subtle `border-outline-variant/50` and diffused `--shadow-tactile`. Never nest shadowed cards inside shadowed cards—use flat tinted `--surface-container-low` wells for inner callouts.
- **Spoiler Shield:** Default masked Assignment rows render frosted `--surface-container` pills with a pine eye-off icon (`lucide` `EyeOff`) and explicit per-row "Peek" or global "Reveal All Assignments" `Switch` control.
- **Forms & Validation:** Every input pairs an explicit `<label>`, `rounded-xl` border, high-contrast focus ring (`ring-3 ring-ring/35`), and inline accessible validation feedback (`aria-invalid`, `role="alert"`).
- **Standalone Reveal Layout (`/reveal/:token`):** Distraction-free centered single-column holiday card (max-width `34rem`) with only the app mark and Theme Switcher in a minimal header—no organizer chrome, no login links, and `X-Robots-Tag: noindex, nofollow`.
