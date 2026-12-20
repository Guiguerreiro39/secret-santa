# Secret Santa Web Frontend Glossary

Domain terms live in root `../../GLOSSARY.md`. Frontend architecture terms below govern `apps/web`:

- **FSD Layer**: Strict downward-only dependency hierarchy (`src/app/` -> `src/routes/` -> `src/features/` -> `src/shared/`), mechanically enforced by `biome.json`.
- **TEA**: The Elm Architecture pattern implemented by `@effect/ui` (`Model`, `Msg`, `update`, `Cmd`, `Sub`, `view`) with wire-serializable `UiSchema.TaggedEnum` messages.
- **Contract Dump**: Port-free OpenAPI 3.1.0 sync (`pnpm sync:openapi:dump`) running `apps/api`'s `openapi:dump` and regenerating `src/shared/api/generated/client.ts`.
- **Coding Standards**: Human-judgement TEA & browser-interaction checklist in `CODING_STANDARDS.md`.
