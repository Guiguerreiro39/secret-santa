# Secret Santa Web Agent Instructions

- Follow root `../../AGENTS.md`, `../../GLOSSARY.md`, and `../../PRODUCT.md`.
- Design tokens and Cozy Storybook North Pole visual rules live in `DESIGN.md` (symlinked at repo root `DESIGN.md`).
- TEA / Effect UI correctness rules live in `CODING_STANDARDS.md`.
- Active routes live under `src/routes/` (`src/routes/home.ts`, `src/routes/list-detail.ts`, `src/routes/reveal.ts`, `src/routes/not-found.ts`).
- Enforce zero-React, zero-`#hex`, Biome `--error-on-warnings`, and FSD downward-only imports (`app -> routes -> features -> shared`).
