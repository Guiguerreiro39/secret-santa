# Secret Santa Web (`@secret-santa/web`)

Zero-React Effect v4 + `@effect/ui` + `@effect/ui-kit` frontend for the Family Secret Santa application, organized in strict Feature-Sliced Design layers (`app` -> `routes` -> `features` -> `shared`) with Tailwind CSS v4, Biome 2.6+, and single-source OKLCH tokens.

## Architecture & Docs

- Design system & OKLCH tokens: [`DESIGN.md`](./DESIGN.md)
- Frontend TEA coding standards: [`CODING_STANDARDS.md`](./CODING_STANDARDS.md)
- Root product charter, domain glossary & ADRs: `../../PRODUCT.md`, `../../GLOSSARY.md`, `../../docs/adr/`
- Active routes: `src/routes/home.ts`, `src/routes/list-detail.ts`, `src/routes/reveal.ts`, `src/routes/not-found.ts`

## Scripts

- `pnpm dev`: Start Vite 8 dev server + Effect `HttpRouter` SSR & `/api/*` streaming proxy (`:3000`)
- `pnpm build`: Build `dist/client` and SSR `dist/server/index.js`
- `pnpm typecheck`: Run `tsc --noEmit` with `@effect/language-service`
- `pnpm lint`: Run Biome 2.6+ with `--error-on-warnings` and FSD import boundaries
- `pnpm test`: Run Vitest unit & server test suites (including `theme-hygiene.test.ts`)
- `pnpm sync:openapi:dump`: Dump OpenAPI 3.1.0 from `../api` and regenerate `src/shared/api/generated/client.ts`
