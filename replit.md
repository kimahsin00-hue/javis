# Overview

This project is a pnpm workspace monorepo using TypeScript, designed as a sophisticated operating system for intelligence analysis, codenamed "HAEAN OS" (海眼, formerly ZEZE1 OS). It aims to provide comprehensive tools for intelligence operators, offering features ranging from secure communication and threat intelligence gathering to pentesting playgrounds and multi-device synchronization.

The core purpose is to streamline intelligence operations through a unified platform, integrating various security tools, data analysis capabilities, and communication functionalities. Key capabilities include:

-   **Secure API Server**: An Express 5 API handling chat, TTS, security analyses (URL scanning, password checks, CVE search, breach checks), shortcut/macro management, news aggregation, IP/DNS/SSL lookups, IOC management, calendar events, web push notifications, and multi-device synchronization.
-   **Intelligence Operator Frontend**: A React + Vite + Tailwind PWA (`jarvis`) with a Korean UI and "NIS Operator" aesthetic, featuring a command palette, hotkeys, chat with personas, security tool integration, watchlist, IOC manager, pentest lab, and calendar.
-   **Monorepo Structure**: Organized as a pnpm workspace, enabling efficient management and sharing of code across packages.

The business vision is to deliver a robust and secure intelligence platform, potentially for government or private sector security agencies. The market potential lies in providing specialized tools for cybersecurity analysts, intelligence officers, and IT security professionals who require a high degree of integration and customization. The project's ambition is to be a critical operational tool, enhancing efficiency and effectiveness in intelligence gathering and analysis.

# User Preferences

I prefer iterative development with clear communication on major changes. Please ask before implementing significant architectural shifts or new features. When presenting information, prioritize conciseness and actionable insights.

# System Architecture

## Core Technologies

The project is built as a pnpm workspace monorepo. It uses Node.js 24 and TypeScript 5.9.

-   **Backend**: Express 5 for API services.
-   **Database**: PostgreSQL with Drizzle ORM for data persistence.
-   **Validation**: Zod is used for schema validation.
-   **API Codegen**: Orval generates API hooks and Zod schemas from an OpenAPI specification.
-   **Build Tool**: esbuild is used for CJS bundling.

## UI/UX Decisions (Frontend: `jarvis`)

-   **Aesthetic**: "NIS Operator" theme with a deep navy, NIS gold (#c9a96e), and burgundy (#c8102e) for alerts.
-   **Typography**: Pretendard and IBM Plex Mono fonts.
-   **Branding**: Sidebar includes a "국가정보원 / NATIONAL INTELLIGENCE SERVICE" watermark. Every page displays a `// 비공개 // FOR INTERNAL USE` classification banner. A subtle Mugunghwa (무궁화) SVG watermark pattern is applied to the body.
-   **PWA**: Implemented as a Progressive Web App (PWA) with custom install icons and splash screens. Icons are square, generated from the NIS emblem on a deep navy background, supporting `any` and `maskable` purposes.
-   **Mobile Responsiveness**: `components/layout.tsx` refactors the sidebar into a hidden desktop element and a mobile `Sheet` drawer, toggled by a hamburger menu. The HUD page also features a dedicated sessions sidebar that adapts to mobile as a `Sheet` drawer. A shared `components/responsive-side-panel.tsx` (render-prop, takes `(closeMobile) => ReactNode`) wraps the same pattern for `news`, `tools`, and `watchlist` pages — desktop `<aside class="hidden md:flex">`, mobile `Sheet` drawer, floating `fixed top-[88px] left-2 md:hidden` toggle, with a `matchMedia('(min-width: 768px)')` listener that auto-closes the drawer on viewport upsize. Service worker cache is bumped (currently `haean-cache-v14`) every PWA-affecting deploy.
-   **Authentication Gate**: A single-operator login gate (`OPERATOR_USERNAME`/`OPERATOR_PASSWORD` env secrets) with HMAC-signed session tokens in an HTTP-only cookie (`haean_session`).
-   **Boot Splash**: A `components/boot-splash.tsx` displays a typewriter-style intro sequence on initial load.

## Technical Implementations & Feature Specifications

### API Server (`artifacts/api-server`)

-   **Endpoints**: `/api/conversations` (CRUD + SSE chat), `/api/tts`, `/api/security/*` (url-scan, password-check, password-generate, phishing-analyze, hash, encode, cve-search, breach-check), `/api/shortcuts`, `/api/macros`, `/api/prefs`, `/api/quick-resolve`, `/api/news` (RSS aggregator), `/api/news/cve`, `/api/ip-lookup`, `/api/dns`, `/api/ssl-check`, `/api/ioc` (CRUD), `/api/lab` (pentest playground), `/api/voice`, `/api/files/analyze` (multipart, 10MB cap), `/api/events` (calendar CRUD), `/api/events/parse-nl` (Korean NL to ISO event via GPT-4o-mini), `/api/push` (VAPID web-push), `/api/sync/context-pins`, `/api/sync/palette-history`, `/api/sync/watchlist` (multi-device sync).
-   **Chat**: Supports `contextHints` for untrusted reference data.
-   **File Analysis**: Supports image/PDF/text analysis with IOC regex extraction, 10MB cap, and in-memory rate limiting.
-   **Calendar**: `GET /events` caps `limit` to 200/500; `from`/`to` ISO range supported. `parse-nl` endpoint has a 500-character input cap and 15-second timeout.
-   **Authentication**: `requireAuth` middleware protects most API routes. Public endpoints include `/auth/*`, `/healthz`, `/push/vapid-public-key`. IP-based login rate limiting is implemented.

### Frontend (`artifacts/jarvis`)

-   **Framework**: React, Vite, wouter, Tailwind CSS.
-   **Chat Interface**: Markdown chat (react-markdown + remark-gfm) with code copy, file drag & drop analysis, and clipboard auto-detect for URL/IP/Hash.
-   **Speech Integration**: Web Speech API for STT + wake-word detection ("세이지" as default, supports various aliases). Server-side OpenAI TTS for replies.
-   **Personas**: SAGE, HANBIT, AEGIS-K with NIS-themed codenames, customizable voice settings. System prompts are defined in `artifacts/api-server/src/lib/personas.ts`.
-   **Hotkeys**: Space for PTT, Ctrl+K for command palette, Ctrl+M for mic, Ctrl+N for new session, `?` (Shift+/) for cheatsheet.
-   **Command Palette (Cmdk)**: Opens on Ctrl+K, offers page jumps, `/api/quick-resolve` natural-language routing, recent-command history, and global search.
-   **Navigation**: Pages include HUD console, security toolkit, news, watchlist, IOC manager, pentest playground, notes, shortcuts, calendar, and settings.
-   **Context Pins**: `lib/context-pins.ts` manages user-defined context appended to chat calls.
-   **Watchlist**: Client-side localStorage with polling against `/api/news/items` and `/api/news/cve-recent` for browser notifications.
-   **Pentest Lab**: Client-side payload builders and scenario catalog; "Safe Mode" is a UX guard.
-   **Calendar Intent**: `lib/calendar-intent.ts` detects calendar-related input in chat for auto-event registration.
-   **Web Push**: Client-side `lib/push-client.ts` manages per-device subscription and notification handling via a service worker.
-   **Multi-device Sync**: Client-side wrappers for context pins and palette history synchronize with `/api/sync/*` endpoints, with localStorage caching.
-   **Voice Enhancements**: `lib/tts-player.ts` handles TTS playback, allowing interruption and voice customization via user preferences.

## Shared Libraries

-   **`lib/api-spec`**: OpenAPI 3.1 specification (`openapi.yaml`) and Orval configuration.
-   **`lib/api-zod`**: Generated Zod request/response validators.
-   **`lib/api-client-react`**: Generated react-query hooks.
-   **`lib/db`**: Drizzle ORM schemas for `conversations`, `messages`, `userPrefs`, `shortcutsTable`, `macrosTable`, `eventsTable`, `pushSubscriptions`, `contextPins`, `paletteHistory`, `watchlistKeywords`.
-   **`lib/integrations-openai-ai-server`**: OpenAI server SDK wrapper.
-   **`lib/integrations-openai-ai-react`**: OpenAI React helpers (audio recorder hook).

# External Dependencies

-   **OpenAI API**: Used for chat streaming, TTS, phishing analysis, file analysis (GPT-4o-mini vision), quick-resolve natural language routing, and calendar natural language parsing.
-   **NVD (National Vulnerability Database)**: Used for CVE search.
-   **Have I Been Pwned (HIBP)**: Used for k-anonymity breach checks.
-   **Web-Push**: Library for VAPID web push notifications.
-   **RSS Feeds**: Aggregates news from various sources like Boannews/Dailysecu (with EUC-KR auto-decode), KISA, CERT-EU, HKCERT, and GitHub Advisories.
-   **ImageMagick**: Used for generating PWA icons (script in shell history).