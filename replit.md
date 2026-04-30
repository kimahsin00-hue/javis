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

- **artifacts/api-server** — Express 5 API at `/api`. Mounts: `/conversations` (CRUD + SSE chat at `/conversations/:id/messages`; chat accepts optional `contextHints` body field, sanitized + isolated as untrusted reference data in the system preamble), `/tts`, `/security/*` (url-scan, password-check, password-generate, phishing-analyze, hash, encode, cve-search, breach-check), `/shortcuts`, `/macros`, `/prefs`, `/quick-resolve`, `/news` (RSS aggregator: boannews/dailysecu EUC-KR auto-decode, KISA/CERT-EU/HKCERT) + `/news/cve` (GitHub Advisories), `/ip-lookup`, `/dns`, `/ssl-check`, `/ioc` (CRUD), `/lab` (pentest playground), `/voice`, `/files/analyze` (multipart, 10MB cap, image/PDF/text + IOC regex extraction, in-memory rate limit 10/5min per IP), `/events` (calendar CRUD; GET caps `limit` to 200/500, optional `from`/`to` ISO range) + `/events/parse-nl` (Korean NL → ISO event via gpt-4o-mini JSON mode, 500-char input cap, 15s timeout), `/push` (VAPID web-push: vapid-public-key, subscribe, unsubscribe, test — auto-prunes 404/410 endpoints), `/sync/context-pins` + `/sync/palette-history` + `/sync/watchlist` (multi-device sync; servers as the source of truth, clients keep a localStorage cache with one-time legacy migration). Uses OpenAI integration for chat streaming, TTS, phishing analysis, file analysis (gpt-4o-mini vision), quick-resolve NL routing, and calendar NL parsing. Calls NVD for CVE search and HIBP k-anonymity for breach checks. VAPID keys live in `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`/`VAPID_SUBJECT` secrets.
- **artifacts/jarvis** — HAEAN OS (海眼, formerly ZEZE1 OS) PWA at `/`. React + Vite + wouter + Tailwind. Korean UI, "NIS Operator" aesthetic — deep navy + NIS gold (#c9a96e) + burgundy (#c8102e) alerts, Pretendard + IBM Plex Mono fonts. Sidebar shows 국가정보원 / NATIONAL INTELLIGENCE SERVICE watermark; every page has a `// 비공개 // FOR INTERNAL USE` classification banner. Body has a subtle Mugunghwa (무궁화) SVG watermark pattern (~1% ink). LocalStorage keys retain the `zeze1.*` prefix for backward compatibility. Web Speech API for STT + wake-word (default "세이지"); server-side OpenAI TTS for replies. Personas renamed to NIS-themed codenames — display names: **SAGE** (Strategic Analytic GatEway, 종합 분석, gold), **HANBIT** (한빛 / Hangul Adaptive Network Based Intelligence Terminal, 기동·작전, sky), **AEGIS-K** (한국형 통합 방어 보조, 보안·방어, rose). Internal DB keys remain `jarvis`/`friday`/`edith` for backward compatibility — only display strings + system prompts changed. Wake-word fuzzy matcher includes SAGE/세이지/HANBIT/한빛/AEGIS/이지스 + legacy 자비스 variants. Markdown chat (react-markdown + remark-gfm) with code copy. Hotkeys lib (`lib/hotkeys.ts`): Space PTT, Ctrl+K command palette, Ctrl+M mic, Ctrl+N new session, `?` (Shift+/) cheatsheet (matched via `e.code` so IME/shift state is irrelevant). Clipboard auto-detect for URL/IP/Hash. File drag&drop analysis on chat input. Pages: `/` HUD console + dashboard, `/tools` security toolkit (IP/DNS/SSL/hash/encode/password/url-scan/cve/breach), `/news` RSS+CVE intel, `/watchlist` keyword watchlist (localStorage + 5-min poller against /api/news/items + /api/news/cve-recent, fires browser notifications via SW + in-tab `zeze1:watchlist-hit` event fallback), `/ioc` IOC manager, `/lab` pentest playground (시나리오 카탈로그 + nmap/sqli/xss/ssti/traversal/msf/dirbrute/revshell/hydra builders + 안전 모드), `/notes` scratchpad+templates, `/shortcuts` quick-launch+macros, `/calendar` calendar (수동 등록 + 자연어 등록 via /api/events/parse-nl), `/settings`. Calendar intent (`lib/calendar-intent.ts`) detected on chat input — strong matches (캘린더/일정/스케줄 + time hint) auto-register events and skip chat; weaker matches pass through. Context pins (`lib/context-pins.ts`, localStorage `zeze1.context-pins.v1`, max 20×256ch, caps re-applied on read) are appended to every chat call as `contextHints`. Lab payload builders (`lib/lab-payloads.ts`) and scenario catalog (`lib/lab-scenarios.ts`) are pure client-side modules — no server calls. Safe-mode is a UX guard (visual blur + reveal toggle, persisted in localStorage), not a security control. Cmdk command palette (`components/command-palette.tsx`) opens on Ctrl+K with page jumps, `/api/quick-resolve` natural-language routing, recent-command history (`lib/palette-history.ts`, max 8), and global search across IOC/notes/shortcuts/macros/calendar; all external URLs from feeds/LLM go through `lib/url-safe.ts` (http(s)-only allowlist, javascript:/data: blocked). Cheatsheet modal (`components/cheatsheet-modal.tsx`) lists all shortcuts. Service worker (`public/service-worker.js`) handles `notificationclick` (focus existing window + navigate) and `push` (placeholder for future VAPID).
- **artifacts/mockup-sandbox** — Canvas mockup preview server.

## Shared libs

- **lib/api-spec** — OpenAPI 3.1 spec (`openapi.yaml`) + Orval config; `pnpm --filter @workspace/api-spec run codegen` regenerates client hooks + Zod validators.
- **lib/api-zod** — Generated Zod request/response validators.
- **lib/api-client-react** — Generated react-query hooks; import from `@workspace/api-client-react`.
- **lib/db** — Drizzle ORM schemas: `conversations`, `messages`, `userPrefs` (key/value JSONB), `shortcutsTable`, `macrosTable`, `eventsTable`, `pushSubscriptions` (endpoint+keys), `contextPins`, `paletteHistory`, `watchlistKeywords`. `pnpm --filter @workspace/db run push` to apply.
- **lib/integrations-openai-ai-server** — OpenAI server SDK wrapper (chat/audio/images/batch).
- **lib/integrations-openai-ai-react** — OpenAI React helpers (audio recorder hook).

## Personas

`jarvis | friday | edith` — system prompts in `artifacts/api-server/src/lib/personas.ts`. Persona is loaded per-message from the `userPrefs.persona` row.

## Operator Gate (Apr 2026)

- Single-operator login gate. Credentials live in `OPERATOR_USERNAME` + `OPERATOR_PASSWORD` env secrets; HMAC-signed session token stored in HTTP-only cookie `haean_session` (30 day TTL), signed with `SESSION_SECRET`. No DB row for the user — the cookie *is* the session.
- Server: `artifacts/api-server/src/lib/auth.ts` (token sign/verify + `requireAuth` middleware) and `routes/auth.ts` (`POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `GET /api/auth/status`). Mounted in `app.ts` via `app.use("/api", requireAuth, router)`. Public allowlist (no auth required): `/auth/*`, `/healthz`, `/push/vapid-public-key`. Per-IP login rate limit: 8 attempts / 15 min then 15 min lockout. If `OPERATOR_*` not set the gate auto-disables (dev convenience).
- Client: `artifacts/jarvis/src/components/auth-gate.tsx` wraps the Router and renders `pages/login.tsx` when `/api/auth/me` reports unauthenticated. Sidebar has a small logout icon button (next to 환경설정) that calls `POST /api/auth/logout` and dispatches `window` event `haean:logged-out` so the gate re-shows the login screen without a full reload.
- NIS emblem PNG (`src/assets/nis-emblem.png`, transparent bg) is shown on the login screen (large, with gold drop-shadow) and in the sidebar header (small, replacing the previous text-only watermark).

## PWA install assets (Apr 2026)

- Square install icons generated from the trimmed NIS emblem on a `#040a18` (deep navy) bg, written to `artifacts/jarvis/public/icons/`: `icon-192.png` / `icon-512.png` (purpose=any), `icon-maskable-192.png` / `icon-maskable-512.png` (purpose=maskable, 55% inner so they survive Android adaptive masks), `apple-touch-icon-180.png`, `apple-splash-1170x2532.png` + `apple-splash-1290x2796.png` (iOS launch images for iPhone 14 Pro / 15 Pro Max class devices).
- `manifest.webmanifest` lists all four PNG icons + the SVG fallback, and uses the navy as both `background_color` and `theme_color` so install/launch chrome blends with the HUD.
- `index.html` registers the apple-touch-icon, `apple-mobile-web-app-capable`, status-bar-style, app title "HAEAN", launch images, and Windows tile meta. Viewport gets `viewport-fit=cover` so the dynamic island / notch is handled, and `index.css` adds `env(safe-area-inset-*)` padding on `body` plus a `display-mode: standalone` block that disables tap highlights and overscroll for a more native feel.
- Service worker cache name bumped to `haean-cache-v9` (v7→v8 transparent icons, v8→v9 navy iOS icon + mobile layout).
- **iOS apple-touch-icon uses solid navy (#040a18) bg + emblem at 72%** — iOS fills transparent apple-touch-icons with white, which clashed with the dark theme. Android Chrome icons (`icon-192/512.png`) keep transparency since Chrome respects alpha.
- Regenerate icons (if the emblem ever changes) with ImageMagick from the trimmed source — script lives in shell history; the source is `artifacts/jarvis/src/assets/nis-emblem.png`.

## Mobile-responsive layout (Apr 2026)

- `components/layout.tsx` was refactored into a sidebar that's `hidden md:flex` on desktop and a `Sheet` drawer on mobile (<768px). A hamburger button (lucide `Menu`) appears in the top bar only on mobile and toggles `mobileSidebarOpen`. The drawer auto-closes on route change (effect on `location`).
- The clock+date moved out of the h-16 command-bar row into the h-6 classification banner above it, pinned to the **top-right corner**. On small screens only `HH:MM:SS` shows; `KST` appears at `sm`+, full date at `md`+. This frees the entire command-bar row for the input on mobile.
- `main` got `min-w-0` so the command bar doesn't overflow on narrow viewports.
- Sheet drawer has hidden `SheetTitle` + `SheetDescription` (sr-only) for Radix dialog a11y compliance.

## P8 C 패키지 — 어디서나 자비스 (Apr 2026)

- **Web Push (VAPID)** — `lib/push.ts` wraps `web-push`; service worker (`public/service-worker.js`, cache `haean-cache-v6`) handles `push` events with title HAEAN OS + tag/renotify so multiple alerts coalesce. Settings → "푸시 알림 / Web Push" toggles per-device subscription via `lib/push-client.ts` (fetches public key, requests permission, registers, POSTs to `/api/push/subscribe`).
- **Multi-device sync** — `lib/context-pins.ts` and `lib/palette-history.ts` are now thin async wrappers over `/api/sync/*` with a localStorage cache + one-time legacy migration (preserves the `zeze1.*` keys until first successful sync). Watchlist keywords have server endpoints + DB table ready, but `watchlist-store.ts` is still localStorage-only because the rich per-keyword metadata (source/case/paused) needs schema follow-up — tracked as future work.
- **Voice enhancements** — `lib/tts-player.ts` is a singleton with `playTtsBlob` / `stopTts` so a new TTS request always interrupts the previous one. `prefs.voice` (jsonb) overrides the persona-default voice everywhere via `(prefs as any)?.voice || persona.voice`. Settings → "음성 / Voice" lists the 6 OpenAI voices (alloy/nova/onyx/echo/shimmer/fable) with a per-voice 미리듣기 button and a global "🔇 음성 정지" stop button.
- **HUD boot intro** — `components/boot-splash.tsx` is mounted in `App.tsx` and gated by `sessionStorage["haean.boot.shown"]`. ~1.5 s typewriter sequence with HAEAN・OS title + 5 NIS-themed init lines, fades out on key/click/timeout. `?nosplash=1` query param skips it (handy for deep links / e2e tests).

## Notes

- Orval `zod` output: target/schemas use absolute paths so it does NOT regenerate the `lib/api-zod/src/index.ts` barrel. The barrel only re-exports `./generated/api`; types should be derived via `z.infer<typeof Schema>`.
- API server tsconfig sets `noImplicitReturns: false` to accommodate Express 5 handler return shapes.
- p-retry v7 uses named export `AbortError`, not `pRetry.AbortError`.
