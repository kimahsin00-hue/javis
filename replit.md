# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## Artifacts

- **artifacts/api-server** — Express 5 API at `/api`. Mounts: `/conversations` (CRUD + SSE chat at `/conversations/:id/messages`), `/tts`, `/security/*` (url-scan, password-check, password-generate, phishing-analyze, hash, encode, cve-search, breach-check), `/shortcuts`, `/macros`, `/prefs`, `/quick-resolve`. Uses OpenAI integration for chat streaming, TTS, phishing analysis, and quick-resolve NL routing. Calls NVD for CVE search and HIBP k-anonymity for breach checks.
- **artifacts/jarvis** — JARVIS-style PWA at `/`. React + Vite + wouter + Tailwind. Korean UI, cyberpunk HUD aesthetic (cyan/amber on onyx). Web Speech API for STT + wake-word ("자비스"); server-side OpenAI TTS for replies (no SpeechSynthesis). Pages: `/` chat console, `/tools` security toolkit, `/shortcuts` quick-launch + macros, `/settings` persona/wake/voice/theme.
- **artifacts/mockup-sandbox** — Canvas mockup preview server.

## Shared libs

- **lib/api-spec** — OpenAPI 3.1 spec (`openapi.yaml`) + Orval config; `pnpm --filter @workspace/api-spec run codegen` regenerates client hooks + Zod validators.
- **lib/api-zod** — Generated Zod request/response validators.
- **lib/api-client-react** — Generated react-query hooks; import from `@workspace/api-client-react`.
- **lib/db** — Drizzle ORM schemas: `conversations`, `messages`, `userPrefs` (key/value JSONB), `shortcutsTable`, `macrosTable`. `pnpm --filter @workspace/db run push` to apply.
- **lib/integrations-openai-ai-server** — OpenAI server SDK wrapper (chat/audio/images/batch).
- **lib/integrations-openai-ai-react** — OpenAI React helpers (audio recorder hook).

## Personas

`jarvis | friday | edith` — system prompts in `artifacts/api-server/src/lib/personas.ts`. Persona is loaded per-message from the `userPrefs.persona` row.

## Notes

- Orval `zod` output: target/schemas use absolute paths so it does NOT regenerate the `lib/api-zod/src/index.ts` barrel. The barrel only re-exports `./generated/api`; types should be derived via `z.infer<typeof Schema>`.
- API server tsconfig sets `noImplicitReturns: false` to accommodate Express 5 handler return shapes.
- p-retry v7 uses named export `AbortError`, not `pRetry.AbortError`.
