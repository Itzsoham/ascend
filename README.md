# ASCEND — Private Cloud & Complete Personal Edition

**ASCEND** is a private, single-owner cross-device progression system combining daily habits, quests, quest groups, hierarchical Skill mastery paths, time-bounded Dungeons, achievements & milestones, personal rewards, daily/weekly reflections, opt-in reminders, an immutable XP/attribute ledger, and offline-capable PWA sync.

## Architecture Overview

- **Frontend:** React 19, TypeScript, Tailwind CSS, TanStack Query, React Router, Recharts, bundled local fonts (`Rajdhani`, `JetBrains Mono`), and PWA service worker (`vite-plugin-pwa` + Workbox).
- **Backend API:** Hono (`src/server/app.ts`) running via `@hono/node-server` in development (`src/server/dev.ts`) and Vercel Node serverless (`api/index.ts` + `vercel.json`).
- **Authentication:** Private single-owner **Better Auth** email + password (`src/server/auth/auth.ts`). Public sign-up is disabled; owner identity is restricted to `OWNER_EMAIL`.
- **Database:** PostgreSQL (Neon) via Prisma (`prisma/schema.prisma`, `@prisma/adapter-neon`), storing authoritative state, optimistic `version` locks (`409 Conflict`), and `ProcessedAction` idempotency keys (`X-Action-Id`).
- **Offline Cache & Outbox:** Browser IndexedDB (`ascend_v1_db` Dexie schema v3) caches Cloud bootstrap snapshots (`cloudCache`) and durably queues offline mutations (`syncQueue`, `syncMeta`) with FIFO replay and conflict controls, while keeping all V1 local stores (`profiles`, `habits`, `quests`, etc.) intact.

## Environment Setup

Copy `.env.example` to `.env` and populate values locally (never commit `.env` and never prefix backend secrets with `VITE_`):

- `DATABASE_URL` — Neon pooled PostgreSQL connection string (runtime & Prisma).
- `DIRECT_URL` — Neon direct (unpooled) connection string (Prisma migrations).
- `BETTER_AUTH_SECRET` — Random cryptographic secret (>= 32 chars, e.g. `openssl rand -base64 32`).
- `BETTER_AUTH_URL` — Canonical app URL (`http://localhost:5174` locally, `https://...` in production).
- `OWNER_EMAIL` — Private single-owner login email.
- `OWNER_BOOTSTRAP_PASSWORD` — Initial bootstrap password used by CLI seed scripts.
- `OWNER_DISPLAY_NAME` — Optional default display name during owner seed.

## Database Migrations & Owner Bootstrap

Once `DATABASE_URL` and `DIRECT_URL` point to a reachable Neon PostgreSQL instance:

```bash
npm run db:generate            # Generate Prisma client from prisma/schema.prisma
npm run db:deploy              # Apply prisma/migrations/0001_init/migration.sql to Neon
npm run owner:seed             # Provision/update the single owner user + Better Auth password account
```

To rotate or reset the owner password later via CLI (`OWNER_EMAIL` and `OWNER_BOOTSTRAP_PASSWORD` from `.env`):

```bash
npm run owner:reset-password
```

## Development & Verification Commands

Run both frontend and backend locally in separate terminals:

```bash
npm run dev:api                # Start Hono API server on http://127.0.0.1:3001
npm run dev                    # Start Vite frontend on http://localhost:5174 (proxies /api -> :3001)
```

Build, quality gates, and test suites:

```bash
npm run typecheck              # Strict TypeScript check across client + server
npm run lint                   # ESLint across repository
npm run format:check           # Prettier check across src/ and e2e/
npm test                       # Vitest unit, domain, server route, offline sync, and UI tests
npm run build                  # Typecheck + production bundle + PWA service worker into dist/
npm run preview                # Preview production build on http://127.0.0.1:4173 (proxies /api -> :3001)
npm run test:e2e               # Playwright Chrome E2E tests (auth, adoption, expanded lifecycle, offline queue, PWA)
```

## Local V1 Data Preservation & Cloud Adoption

- Existing V1 browser storage (`ascend_v1_db` IndexedDB and legacy `localStorage` key `ascend_khata_v1`) is **never overwritten or wiped automatically**.
- Upon signing in to Cloud on a browser with existing V1 records, ASCEND surfaces a non-destructive adoption banner allowing you to:
  1. **Download Safety Backup** (`ascend-v1-safety-backup-*.json`) first.
  2. **Adopt Local Data into Cloud** idempotently (`POST /api/migrate/adopt-local`) preserving timestamps, streaks, completions, and XP ledger totals.
- You can also upload any exported V1 JSON backup later from **Onboarding** or **Settings -> Migrate Existing ASCEND V1 Backup to Cloud**.

## Offline Sync, Conflict Resolution & PWA Updates

- Header status pill (**Cloud Synced** / **Offline · N queued** / **Pending** / **Conflict** / **Re-auth Needed**) opens **Cloud Sync & Offline Outbox** (`SyncStatusControl`).
- While offline, supported completions and edits apply optimistically to local UI cache and enqueue in IndexedDB `syncQueue`, replaying automatically in order on reconnect with `X-Action-Id`.
- If another device incremented a record's `version` (`409 Conflict`), choose **Keep My Local Edit** (rebases onto `serverVersion` and retries) or **Accept Cloud Version** (discards queued delta cleanly).
- Service Worker (`dist/sw.js`) uses Workbox `NetworkOnly` for `/api/*` routes so authenticated API responses are never served stale from cache, and prompts before applying new app updates (`Update App`).

## Vercel Deployment & Secret Rotation Runbook

1. Connect the repository in Vercel (`vercel.json` routes `/api/(.*)` to `api/index.ts` Node serverless and SPA fallback for client routes, outputting `dist/` via `npm run build`).
2. Add production Environment Variables in Vercel Project Settings (`DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` matching your `https://` domain, `OWNER_EMAIL`, and `OWNER_BOOTSTRAP_PASSWORD` for CLI seeding).
3. Run `npm run db:deploy` and `npm run owner:seed` against the target database.
4. For secret rotation: update `BETTER_AUTH_SECRET` in Vercel (invalidating existing sessions cleanly) and rotate Postgres credentials in Neon -> update `DATABASE_URL`/`DIRECT_URL` in Vercel and redeploy.
