# ASCEND (V1)

**ASCEND** is a local-first personal progression system built with React 19, TypeScript, Tailwind CSS, and IndexedDB (Dexie.js). It combines repeatable habits, daily and goal quests, quest groups, seven character attributes, an immutable XP/event ledger, streaks, calendar tracking, consistency heatmaps, and daily reviews.

## Local Persistence & Privacy

- All data is stored locally in your browser's **IndexedDB** database (`ascend_v1_db`).
- No account, login, remote backend, or third-party analytics are required.
- Fonts (`Rajdhani` and `JetBrains Mono`) are bundled locally so the app works offline once built.
- If legacy data exists in `localStorage` under `ascend_khata_v1`, the initialization flow detects it, lets you download a backup first, and migrates valid date-only entries idempotently without inventing clock times or overwriting the original key.

## Backup & Restore

- Go to **Settings -> Export & Import Backup (JSON)** to export a versioned JSON backup (`formatVersion: 1`) containing your profile, settings, habits, quests, groups, completions, XP ledger, attribute transactions, activity events, daily records, and daily reviews.
- Imports are validated with Zod and previewed with entity counts before writing to IndexedDB, supporting both **Safe Merge** (add missing IDs only) and **Replace Local Database**.

## Commands

```bash
npm install
npm run dev          # Start Vite development server
npm run build        # Typecheck (tsc) and build production bundle into dist/
npm run preview      # Preview production build locally
npm test             # Run Vitest unit, migration, and UI component tests
npm run test:e2e     # Run Playwright browser end-to-end tests
npm run lint         # Run ESLint across the repository
npm run format:check # Verify Prettier formatting
```
