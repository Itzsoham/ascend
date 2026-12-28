# ASCEND Project Status and Roadmap

**Review date:** 28 December 2026  
**Project version:** 1.0.0 (package metadata)  
**Document scope:** Current code and behavior in this repository, followed by a proposed update plan. This document describes the implementation as found; roadmap items are recommendations and are not implemented by this document.

## 1. Project summary

ASCEND is a local-first, single-page daily habit tracker with a dark "System" interface. It records wake time, nap length, run duration, and study duration. These inputs are scored as three pillars: sleep (wake and nap together), running, and studying. Two passing pillars clear the day. A failed active day adds 30 minutes to the next day's study target. The app tracks passed days and advances one level for every seven passes.

The application runs in the browser without an application server or account. Its only runtime data store is browser `localStorage`. Users can export and import a JSON backup to move or preserve their data.

## 2. Current technology and repository layout

| Area | Current implementation |
| --- | --- |
| Runtime | Browser JavaScript, authored in TypeScript |
| Build tool | Vite 6 |
| Type checking | TypeScript 5.7, strict compiler options |
| UI | Hand-rendered HTML strings and DOM event listeners; no UI framework |
| Styling | One CSS file with responsive layouts and dark cyan visual theme |
| Persistence | `localStorage`, key `ascend_khata_v1` |
| Data interchange | JSON export and import, schema version 1 |
| Automated tests | No test script or test files are present in the repository |
| Backend / authentication | None |

### Files

- `index.html` - document shell, title, font links, and application entry point.
- `src/main.ts` - UI rendering, state, event binding, date navigation, and import/export.
- `src/logic.ts` - date utilities, day creation, scoring, penalty propagation, and progression.
- `src/storage.ts` - defaults and local database load/save behavior.
- `src/types.ts` - TypeScript data and evaluation types.
- `src/styles.css` - all application styling, including responsive table behavior.
- `package.json` / `package-lock.json` - scripts and pinned dependency resolution.
- `README.md` - short initial description and local development instructions.

## 3. Shipped behavior

### Daily tracking and scoring

- Wake time passes when it is at or before the configured maximum.
- Nap passes when a value is present and at or below the configured maximum.
- Sleep passes only when both wake and nap pass. It counts as one of the three pillars.
- Run passes when the recorded minutes meet or exceed the run target.
- Study passes when recorded minutes meet or exceed the base study target plus any penalty from the immediately preceding failed day.
- A non-rest day passes at 2 or 3 pillars. It fails below 2 once evaluated as complete or once it is a past day with any input. A blank day is pending. Today with partial input and fewer than 2 passes is in progress.
- A rest day is excluded from active scoring and does not trigger a penalty.
- The default targets are wake by 07:00, nap at most 30 minutes, run at least 25 minutes, and study at least 90 minutes. Sunday is the default configured rest day.

Each new day stores a snapshot of the targets in effect when it was created. This preserves historical targets when configuration changes later. A "New Day Template" action refreshes the selected day's target snapshot while retaining its recorded values.

### Views and navigation

- **Today / selected day:** editable values, target feedback, score, status, penalty information, and a rest-day toggle. Historical days can be selected from the calendar or tables and edited in this panel.
- **This week:** Monday-to-Sunday table with values, score, and status.
- **Calendar:** month navigation and per-day status/score display.
- **All days:** descending list of stored entries and pass/fail totals.
- **Progression:** total passed days, current level, and progress toward the next level.
- **Configuration:** wake, nap, run, and study targets plus weekday rest-day selection.

### Data lifecycle

- A new database is created with version `1`, default settings, and an entry for the current local date.
- Reads tolerate missing individual configuration properties by applying defaults. A malformed JSON value or unsupported top-level shape falls back to a fresh default database.
- Edits are saved immediately to `localStorage`.
- Export downloads the entire database as a dated JSON file.
- Import accepts a JSON file when it has `version: 1`, `config`, and `days`; accepted data replaces the in-memory database and is saved.
- Data is isolated to the current browser profile and origin. Clearing browser site data, changing browser/profile, or using another device does not sync data.

## 4. Current limitations and risks

These are observations from the source, not claims that users have reported them.

1. **No automated test coverage.** Scoring, rest-day handling, date boundaries, penalty behavior, and persistence have no checked-in unit or browser tests. The project has no `test` script.
2. **Import validation is shallow.** The import path checks only the top-level version/config/days fields before replacing the current database. It does not validate each date key, day entry, numeric range, time format, configuration values, or target snapshot. Invalid but parseable content can lead to incorrect UI behavior or runtime errors. Rejected top-level imports also fail silently; only malformed JSON displays an alert.
3. **Storage failures are not surfaced.** `localStorage` access and writes can fail (for example, storage disabled or quota exhausted). Save errors are not caught or shown to the user.
4. **Backup download cleanup is immediate.** The export code revokes the object URL immediately after initiating the download. Browser behavior varies; safer cleanup should occur after the browser has had time to consume the URL.
5. **Single-file UI organization.** Rendering, application state, event wiring, and file operations are concentrated in `src/main.ts`. This is manageable at current size but makes adding features and focused tests harder.
6. **Full UI re-render on each edit.** Every input change saves and rebuilds the full page, then reattaches listeners. This can interrupt focus and is a source of avoidable work as the UI grows.
7. **Accessibility is partial.** Sections and several controls have labels, and focus outlines are provided. However, calendar buttons have date-only title text without a descriptive accessible name, configuration inputs are not range-validated beyond browser hints and basic clamping, and there is no dedicated import/export status announcement.
8. **Font delivery depends on Google Fonts.** The app remains usable with fallback fonts, but the intended typography requires network access to Google Fonts.
9. **No documented release/deployment process.** The README only covers `npm install` and `npm run dev`. Build output, preview, deployment, backup handling, and support expectations are undocumented.
10. **Historical rule semantics need a product decision before expansion.** Rest-day configuration is used when evaluating days without an entry, while each stored entry also has its own `isRest` flag. Target snapshots are stored per day, but rest-day settings are not snapshotted. Future changes should define whether old rest days follow the current schedule or preserve the schedule that was active at the time.

## 5. Recommended future update plan

The order below prioritizes data safety and correctness before larger feature work.

### Phase 1 - Protect data and lock down behavior

- Add unit tests for date-key conversion, week boundaries, target snapshots, scoring thresholds, rest days, pending/in-progress/failed statuses, penalty application, and level progression.
- Add schema validation for imported backups, including nested values, allowed weekdays, dates, finite non-negative durations, and valid `HH:MM` times.
- Show clear success and failure messages for import, export, load, and save operations. Do not replace current data unless the complete import validates.
- Add a versioned migration path for future database changes instead of resetting unsupported versions.
- Fix export URL cleanup timing and cover export/import round trips.

### Phase 2 - Improve daily use and accessibility

- Keep input focus stable while saving or update only the affected section.
- Add explicit accessible names to calendar day buttons, clear keyboard states, and live announcements for save/import results.
- Validate configuration and daily values with visible feedback and consistent bounds.
- Add empty states and explain the meaning of pending, in-progress, rest, pass, and fail statuses in the UI.
- Review small-screen layouts and keyboard-only use across every view.

### Phase 3 - Make the code easier to extend

- Separate UI rendering, event handlers, data validation, and persistence into focused modules.
- Introduce a small repository/storage interface so the app can continue using local storage while tests use an in-memory implementation.
- Reduce repeated date evaluation work and avoid recreating target entries purely to render an empty calendar cell.
- Add a documented dependency update and build check workflow. Keep the deployment setup static unless a backend is intentionally introduced.

### Phase 4 - Product improvements (select based on user priorities)

- **History and insights:** streaks, weekly/monthly summaries, pillar trends, and filters for the all-days list.
- **Planning:** configurable daily pillars, custom goals, and a clear policy for schedule changes and historical rest days.
- **Reminders:** optional local notifications, with permission requested only after the user enables reminders.
- **Portability:** documented backup restore flow and optional file-based backup reminders. Cloud sync would require a backend, identity, privacy policy, and conflict-resolution design.
- **Installability:** evaluate a PWA manifest and service worker for app installation and offline asset caching. Local data already works offline after the page assets are available, but fonts currently come from a remote service.

## 6. Suggested acceptance criteria for the next release

- Core rules have automated tests, including penalty propagation across consecutive dates and rest days.
- Invalid or incompatible imports leave existing data untouched and explain why the file was rejected.
- Storage failures are visible and do not appear as successful saves.
- Importing an exported file reproduces the same configuration and day records.
- Main workflows are usable by keyboard and expose meaningful accessible labels and status updates.
- README explains install, development, production build, local preview, data location, and backup/restore.

## 7. Development and release notes

Available npm scripts:

```bash
npm install
npm run dev
npm run build
npm run preview
```

`npm run build` runs TypeScript (`tsc`) and then creates the Vite production bundle. `npm run preview` serves the built bundle locally. No automated test or lint command is currently defined.

Before a release, decide and document the supported browser baseline, database migration policy, and whether backups are the user's only recovery path. The current architecture can be hosted as static files; no server-side environment variables or backend services are required.

## 8. Source of truth

This document was written from the checked-in application source and package configuration on the review date. For exact behavior, `src/logic.ts`, `src/storage.ts`, and `src/main.ts` remain the source of truth. Update this document when rules, data shape, or shipped views change.
