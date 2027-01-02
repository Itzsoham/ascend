# ASCEND V1 — Product & Engineering Master Specification

**Document status:** Ready for V1 implementation  
**Product:** ASCEND  
**Version:** 1.0  
**Journey start:** Preserve the user's actual configured start timestamp; never hard-code a date or reset an existing journey.  
**Primary goal:** Build a reliable, enjoyable, local-first personal progression system that helps its owner make real-life progress.

---

## 0. Instructions for the coding agent

Treat this document as the source of truth for the V1 implementation.

Before changing code:

1. Inspect the existing repository, package manager, scripts, source files, current UI, data model and Git status.
2. Read and understand the existing implementation, especially `src/logic.ts`, `src/storage.ts` and `src/main.ts` if they still exist.
3. Identify the existing data stored under `ascend_khata_v1` and any other persistence keys.
4. Do not overwrite, delete, reset or silently discard existing user data.
5. Produce a short implementation plan and identify any conflict between this specification and the current code before making destructive changes.
6. Implement in the phases in this document. Keep the application runnable after each phase.
7. Do not add features marked “Later” to V1.
8. Do not invent product rules where this document explicitly says a rule is configurable or needs a future decision. Use the defaults below and keep them centralised in configuration.
9. Add tests for business rules and data migration. Do not rely on visual testing alone.
10. At completion, report what was implemented, tests run, migration behaviour, known limitations and how to run the app.

The user wants a working personal product, not a demo mockup. All visible controls must work. Avoid dead buttons, fake statistics, fabricated history and placeholder functionality presented as complete.

---

# 1. Product vision

ASCEND is a personal real-life progression system inspired by RPG character progression. It combines habit building, quests, skill development foundations, personal attributes, XP, levels, ranks, streaks and progress reviews.

It should help the user:
- Build consistency without becoming obsessed with streaks.
- Make progress across different areas of life.
- See small improvements that are easy to overlook day to day.
- Turn longer-term goals into practical actions.
- Review their journey honestly.
- Enjoy a game-like experience without letting the app become a distraction.

**Product principles**
1. Real-life progress is more important than app engagement.
2. Consistency matters more than perfection.
3. Missed days are information, not moral failure.
4. Never fabricate or silently rewrite historical data.
5. Avoid punishing mechanics and unsafe challenges.
6. Keep V1 focused, fast, usable and dependable.
7. Keep the data model extensible without building speculative features now.

## 1.1 V1 scope

V1 is a single-user, local-first application. It does not require login, a cloud account or a remote backend.

V1 includes:
- Personal profile and journey settings.
- Seven character attributes.
- Habits and habit completions.
- Daily and goal quests.
- Quest categories and grouped quest lists.
- XP awards, levels and ranks.
- Daily activity and streak calculation.
- Dashboard.
- Calendar and basic history.
- Basic statistics and consistency graph.
- Essential activity/event history.
- Daily review.
- Data export/import and safe local persistence.

V1 does not include:
- Multi-user accounts or public profiles.
- Social features, friends or leaderboards.
- Cloud synchronisation.
- Paid subscriptions or payments.
- Pets, equipment, inventory or an in-app shop.
- User-created or catalogue dungeons.
- Full skill-tree unlocking system.
- AI recommendations.
- Push notifications or background reminders.
- Complex achievement catalogue.
- Public launch/multi-tenant architecture.

Do not block future development, but do not implement these features now.

---

# 2. Technology stack

Use the following stack unless repository inspection reveals a compelling compatibility issue. Explain any proposed substitution before making it.

| Layer | Technology | Purpose |
|---|---|---|
| Framework | React 19 | Component-based UI |
| Build tool | Vite | Development and production builds |
| Language | TypeScript, strict mode | Type safety |
| Styling | Tailwind CSS | Utility-first styling |
| UI primitives | shadcn/ui with Radix UI | Accessible components |
| Icons | Lucide React | Consistent iconography |
| Routing | React Router | Client-side routes |
| Local database | IndexedDB | Persistent structured local data |
| Database wrapper | Dexie.js | IndexedDB schema, queries and transactions |
| State | Zustand | Small client/UI state stores |
| Forms | React Hook Form + Zod | Forms and validation |
| Charts | Recharts | Progress and consistency charts |
| Dates | date-fns | Date calculations and formatting |
| Timezone | date-fns-tz or equivalent maintained timezone utility | IANA timezone-aware date handling |
| Animation | Motion for React (`motion`) | Subtle transitions and game feedback |
| Toasts | Sonner | Success/error feedback |
| Testing | Vitest + React Testing Library | Unit and component tests |
| Browser testing | Playwright | Critical user-flow tests |
| Linting | ESLint | Static checks |
| Formatting | Prettier | Consistent formatting |

Use the repository's existing package manager and lockfile. Do not introduce a second package manager.

## 2.1 Why local database first, not Neon immediately?

Neon is a managed PostgreSQL database, not a complete application backend. A browser application must not connect directly to Neon using privileged database credentials. A Neon-backed V1 would also need a server/API layer, authentication or another secure identity strategy, deployment and operational configuration.

For a single-user personal V1, Dexie + IndexedDB avoids that extra infrastructure and works offline.

**Important:** Local-first does not mean “throwaway storage.” Build a proper repository/data-access boundary so the UI and business logic do not depend directly on Dexie.

Future cloud path:
- Keep stable UUIDs for all entities.
- Store timestamps in ISO-8601 UTC form and preserve the IANA timezone used for date interpretation.
- Keep domain logic separate from persistence.
- Use repository interfaces/functions so a future API/PostgreSQL adapter can replace or complement the local adapter.
- Keep export/import versioned.
- Preserve event IDs, entity IDs, original timestamps and source metadata during migration.

Do not implement cloud sync or Neon now. When cloud support is planned, evaluate Neon + a secure API layer (for example, a small Node/Hono service) and authentication as a separate architecture decision.

## 2.2 Architecture

Use a feature-oriented structure. Adapt names to the current repository, but keep responsibilities separated.

```text
src/
  app/
    App.tsx
    router.tsx
    providers/
  components/
    layout/
    ui/
    feedback/
  features/
    dashboard/
    profile/
    habits/
    quests/
    progression/
    calendar/
    history/
    reviews/
    settings/
  domain/
    types/
    rules/
    progression/
    dates/
    validation/
  data/
    db/
      database.ts
      schema.ts
      migrations/
      seed.ts
    repositories/
    export/
    import/
  stores/
  hooks/
  lib/
  styles/
  test/
```

Guidelines:
- UI components should not query Dexie directly.
- Put XP, level, rank, streak and day-boundary logic in tested domain modules.
- Use database transactions when a user action changes multiple records.
- Use Zustand for transient UI state, not as the only source of persistent application data.
- Avoid one giant component or one giant application file.
- Do not over-abstract simple code.

---

# 3. User profile and journey

A single local profile is created on first launch.

Profile fields:
- `id`: UUID.
- `displayName`: optional.
- `createdAt`: exact timestamp with offset/UTC representation.
- `journeyStartAt`: exact journey start timestamp.
- `journeyStartDate`: local calendar date derived from journey start.
- `timezone`: IANA timezone, initially `Asia/Kolkata`.
- `createdWithAppVersion`.
- `updatedAt`.

The journey start is established once, when the user explicitly starts their ASCEND journey. If the existing app already has a valid start date, preserve it. Do not reset the journey just because the app is upgraded or the database changes.

Display:
- Journey start date and time.
- Journey day number.
- Current level and rank.
- Total XP.
- Current and longest overall streak.

The profile may later be linked to an online account, but V1 must work without one.

---

# 4. Character attributes

Use these seven attributes in V1:

| Attribute | Meaning | Example activities |
|---|---|---|
| STR — Strength | Physical strength and capability | Strength training, progressive resistance workouts |
| VIT — Vitality | Health, energy and recovery | Sleep routine, walking, recovery, nutrition-related healthy actions |
| INT — Intelligence | Learning and knowledge | Technical study, reading, courses |
| DIS — Discipline | Consistency and self-control | Completing planned commitments, routine consistency |
| CRT — Creativity | Creative thinking and expression | Writing, music, design, creating content |
| SOC — Social | Communication and relationships | Meaningful conversations, social activities, communication practice |
| WIS — Wisdom | Reflection and sound judgement | Journaling, reflection, deliberate decision-making |

Each activity can contribute to one primary attribute and optionally one secondary attribute. Keep this mapping configurable in the activity editor or central rules; do not award every attribute for every action.

Store attribute progression as durable data or reconstructable transactions. Do not rely only on a displayed number with no history.

V1 should show:
- Current value/level for each attribute.
- Progress toward the next attribute milestone if such milestones are implemented.
- Recent activities contributing to the attribute.

Do not imply that these numbers are scientifically validated measurements. They are game-style indicators of recorded activity.

---

# 5. XP, levels and ranks

## 5.1 Core concepts

- **XP:** Experience earned by completing eligible activities.
- **Character level:** Overall progression derived from total valid XP.
- **Attribute progression:** Development associated with a particular attribute.
- **Rank:** A title derived from character level.
- **Streak:** Consecutive qualifying local calendar days.

One overall character level is shared across all life domains. Activities can also increase relevant attributes.

## 5.2 XP rules

Use difficulty-based default XP, not unrestricted arbitrary XP entry.

Suggested default values:
| Difficulty | Base XP |
|---|---:|
| Easy | 10 |
| Normal | 20 |
| Challenging | 35 |
| Hard | 50 |

These values are initial configuration and may be tuned. Do not let a user award unlimited XP by repeatedly editing a quest.

Rules:
- XP is awarded when an eligible completion is recorded.
- A completion should award XP at most once unless the activity's recurrence rules allow another completion.
- Repeated habits can award XP for each valid occurrence, subject to their frequency/target configuration.
- Completing every item in a quest group can award a clearly displayed group bonus.
- Do not deduct XP for simply missing a planned activity.
- Do not add XP for opening the app or viewing screens.
- Every XP change must have a transaction/ledger record with a reason and reference.
- Correcting an accidental completion must reverse its original XP transaction, not erase the original transaction.

## 5.3 Level curve

Implement the level curve as a pure, tested, centralised function. V1 maximum level is 100.

Use this initial configurable curve:
- Level 1 begins at 0 total XP.
- XP required to advance from level `L` to `L + 1` is `100 + 25 × (L - 1)`.
- Total XP thresholds are cumulative.
- Level is capped at 100 in V1; XP beyond the level-100 threshold may continue accumulating as total XP, but the displayed level remains 100.

Do not scatter level constants across UI components. Put the curve in one progression configuration module.

## 5.4 Rank mapping

Use this initial mapping:

| Rank | Level range |
|---|---:|
| E | 1–10 |
| D | 11–20 |
| C | 21–30 |
| B | 31–40 |
| A | 41–50 |
| S | 51–75 |
| Monarch | 76–100 |

Rank is derived from level. Do not make rank an independent editable field.

Show:
- Current level and rank.
- XP earned toward next level.
- Percentage progress to next level.
- A clear level-up event when a threshold is crossed.

At level 100, show maximum level reached and do not display an impossible next-level progress bar.

---

# 6. Habits

Habits represent repeatable behaviours and consistency patterns.

Habit fields:
- ID.
- Name.
- Optional description.
- Category.
- Primary attribute and optional secondary attribute.
- Difficulty / XP configuration.
- Tracking type.
- Schedule/frequency.
- Start date and optional end date.
- Active/paused/archived status.
- Optional target value and unit.
- Created and updated timestamps.

Supported tracking types:
- Binary: done/not done.
- Count: e.g. number of pages, repetitions or sessions.
- Duration: e.g. minutes.
- Quantity: numeric value with unit.

Supported frequency:
- Daily.
- Selected weekdays.
- Several times per week.
- Weekly target.
- Monthly target.
- Custom interval where practical.

Habit completion records must be separate from the habit definition. Editing a habit's name or schedule must not rewrite historical completion records.

Habit detail screen:
- Current streak.
- Best streak.
- Completion count.
- Calendar history.
- Frequency and target.
- Recent completion records.
- Edit, pause, archive actions.

A missed habit does not automatically deduct XP. A user may record an explicitly negative habit separately in a future feature, but negative-habit tracking is not required for V1.

---

# 7. Quests

Quests are defined tasks or outcomes. V1 supports two primary types:

1. **Daily quest:** A repeatable daily commitment.
2. **Goal quest:** A one-off or longer-term outcome with optional deadline.

Quest fields:
- ID.
- Title.
- Optional description.
- Type: daily or goal.
- Category.
- Difficulty.
- XP reward.
- Primary attribute and optional secondary attribute.
- Optional due date.
- Optional schedule/recurrence.
- Optional checklist.
- Optional attachment metadata, but actual image upload is not required for V1.
- Status: active, completed, paused or archived.
- Created/updated timestamps.

Quest screens/views:
- Active quests.
- Completed quests.
- Archived/paused quests.
- Quest detail.
- Creation/edit form.

Quest detail should show:
- Description and category.
- Completion count.
- Completion calendar/history.
- Streak where recurrence makes streak meaningful.
- XP awarded.
- Associated attributes.
- Checklist progress, if present.

Do not treat every goal quest as a streak. Streaks only apply where recurrence is defined.

## 7.1 Quest lists / groups

Allow related quests to be grouped, for example a “Morning Routine” group containing several actions.

Group fields:
- ID, title, optional description, category, status.
- Ordered quest references.
- Optional completion bonus XP.

Rules:
- Completing an individual item awards its normal XP.
- Completing all currently required active items in the group awards the group bonus once for that group occurrence.
- Prevent duplicate bonus awards for the same group occurrence.
- Show group progress, e.g. 3/5.
- Group completion must not silently mark unfinished items as complete.

---

# 8. Categories and life domains

Provide sensible default categories, including:
- Physical
- Mind
- Learning
- Routine
- Social
- Detox
- Finance

Allow the user to create, rename and archive custom categories.

Categories are organisational labels, not hard-coded life limits. Keep category IDs stable. Renaming a category should not break historical references.

Activities can map to attributes independently of category.

---

# 9. Daily activity, day boundary and streaks

## 9.1 Configurable day boundary

The user chose a custom day boundary.

Settings:
- `timezone`: initially `Asia/Kolkata`.
- `dayBoundaryTime`: configurable local time.
- Initial default: `04:00` local time. Make this easy to change in Settings.

A logical ASCEND day runs from the configured boundary until the next day's boundary. For a 04:00 boundary, 02:00 belongs to the previous ASCEND day.

Implement a tested helper that maps a timestamp to an ASCEND local date using the configured IANA timezone and boundary. Do not rely on the browser's current timezone implicitly.

Changing the day boundary must not rewrite original event timestamps. Historical day attribution should be handled explicitly:
- Store event timestamps as the source of truth.
- Store the day key assigned at the time of recording.
- If the user changes the boundary, warn that future records use the new setting; do not silently recalculate all historical streaks.

## 9.2 Daily status

A daily record summarises the user's day:
- Date key.
- Qualifying activity status.
- XP earned that day.
- Completed habit/quest counts.
- Optional daily reflection.
- Whether it was a planned rest day, if rest-day support is enabled.

Do not fabricate a completed day from an app visit. A day qualifies based on actual recorded completion events and configured rules.

## 9.3 Streak definitions

Keep these separate:
- Journey day: calendar-day position since journey start.
- Overall current streak: consecutive qualifying ASCEND days.
- Overall longest streak.
- Per-habit streak: consecutive qualifying days/periods for a habit, according to its schedule.

V1 should make the overall qualifying-day rule explicit in settings. Default: a day qualifies when the user completes at least one eligible habit or quest. Do not count an empty app open as activity.

For weekly/monthly habits, calculate their own consistency by the configured period; do not force them into a daily streak.

Never delete historical day records when a streak breaks.

---

# 10. Dashboard

The dashboard should be clear and motivating, not crowded.

Show:
- Greeting and current ASCEND day.
- Current level, rank and total XP.
- Progress to next level.
- Today's XP.
- Today's completed / remaining habits and quests.
- Current overall streak.
- Today's activity summary.
- Quick actions to add a habit or quest.
- A small recent activity section.

Use separate screens for detailed stats, history, calendars and settings.

Empty states should explain how to get started. Do not display invented numbers or fake sample events in a real user profile.

---

# 11. Calendar, history and statistics

## 11.1 Calendar

Provide month view and a useful day detail panel.

Show activity density/status by ASCEND day. Clicking a day should show:
- Completed habits and quests.
- XP earned.
- Relevant activity events.
- Daily reflection, if any.

Do not mark a day as successful just because it has a timestamped app event unrelated to progress.

## 11.2 Consistency graph

Provide a GitHub-style activity heatmap showing qualifying activity by day. Use real stored data only.

## 11.3 Statistics

V1 statistics:
- Total XP.
- Current level and rank.
- Levels gained in a selected date range.
- Current and longest streak.
- Completed habit occurrences.
- Completed quests.
- Activity by category.
- XP over time.
- Consistency heatmap.

Allow sensible date ranges, such as 7 days, 30 days, 90 days and all time.

Charts must be responsive, accessible and accompanied by readable values. Avoid charts that imply precision unsupported by the data.

---

# 12. Essential activity history and event log

The user selected **essential history**, not a forensic log of every keystroke or every field edit.

Record meaningful events:
- Journey/profile started.
- Habit created, activated, paused or archived.
- Habit completion recorded and corrected.
- Quest created, completed, paused, archived or corrected.
- Quest-group completion and group bonus awarded.
- XP awarded or reversed.
- Level-up and rank-up.
- Attribute progression change.
- Daily review saved.
- Significant settings changes, especially timezone/day-boundary changes.
- Data import/migration completed.

Do not log every text-field keystroke or every ordinary edit. For meaningful changes, retain enough information to explain what changed.

Recommended event structure:

```ts
type ActivityEvent = {
  id: string;
  type: string;
  entityType?: string;
  entityId?: string;
  occurredAt: string; // ISO-8601 UTC timestamp
  recordedAt: string; // ISO-8601 UTC timestamp
  ascensionDayKey?: string; // local logical day assigned at recording
  timezone: string;
  data: Record<string, unknown>;
  schemaVersion: number;
};
```

Store event timestamps in UTC ISO-8601 form. Store the timezone and logical ASCEND day key used when the event was recorded.

The timeline should be chronological and readable. It must distinguish event time from record time when they differ.

---

# 13. Accidental completion and reversal

The user selected **reversal with preserved history**.

If a completion was accidental:
1. Allow the user to undo/correct it.
2. Preserve the original completion record/event.
3. Create a correction/reversal event referencing the original.
4. Create a compensating negative XP ledger transaction if XP was already awarded.
5. Recalculate derived totals, level and streak from valid transactions/completions.
6. Show a clear confirmation and feedback.

Never silently delete the original completion or XP transaction.

If reversing a completion causes a level or rank to decrease, update the derived current state consistently and preserve both the original level-up event and the correction event. The UI should explain that a correction changed the current total.

Do not allow duplicate reversal of the same original transaction.

---

# 14. Daily review

Provide a lightweight daily review:
- What went well?
- What did I complete?
- What did I learn?
- What needs attention tomorrow?
- Optional mood/energy note.

Keep reflection optional. Saving a review should create a timestamped event and update the daily record. Do not award XP for writing a review by default.

---

# 15. Settings

V1 settings:
- Display name.
- Timezone.
- Custom ASCEND day boundary.
- Overall qualifying-day rule.
- Theme: dark/light/system.
- Sound effects on/off (if sound effects are implemented).
- Data export.
- Data import with validation and preview.
- Reset application data with strong confirmation.

Do not add notification permissions or background notification infrastructure in V1.

---

# 16. UI/UX and visual direction

The visual direction is a premium, dark, game-inspired interface. It should feel like a personal system interface, not a childish pixel game.

Principles:
- Dark-first design with restrained accent colours.
- Strong information hierarchy.
- Clean typography and spacing.
- Clear progress bars, rank labels and stat displays.
- Subtle animations for completion, XP gain and level-up.
- Sound effects must be optional and off if the user disables them.
- Respect reduced-motion preferences.
- Use accessible contrast and keyboard navigation.
- Responsive layouts for desktop and mobile.
- Avoid excessive gradients, glow effects and decorative clutter.
- Do not copy another app's exact branding, assets or screen designs.

Primary navigation:
- Dashboard
- Habits
- Quests
- Calendar
- Progress
- History
- Settings

Use confirmation dialogs for destructive actions. Use toast notifications for successful actions and clear error messages for failures.

---

# 17. Data model — initial Dexie schema

Use UUIDs for entity identifiers. Use ISO-8601 timestamps for persisted time values. Store local date keys as `YYYY-MM-DD`.

Suggested tables:

## `profiles`
- `id`
- `displayName`
- `createdAt`
- `journeyStartAt`
- `journeyStartDate`
- `timezone`
- `createdWithAppVersion`
- `updatedAt`

## `settings`
- `id` (single settings record)
- `timezone`
- `dayBoundaryTime`
- `qualifyingDayRule`
- `theme`
- `soundEnabled`
- `updatedAt`

## `attributes`
- `id`
- `code` (STR, VIT, INT, DIS, CRT, SOC, WIS)
- `name`
- `description`
- `currentValue` or derived progression value
- `updatedAt`

## `habits`
- `id`
- `name`
- `description`
- `categoryId`
- `trackingType`
- `targetValue`
- `targetUnit`
- `frequencyConfig`
- `difficulty`
- `xpReward`
- `primaryAttributeCode`
- `secondaryAttributeCode`
- `status`
- `startDate`
- `endDate`
- `createdAt`
- `updatedAt`

## `habitCompletions`
- `id`
- `habitId`
- `occurredAt`
- `recordedAt`
- `ascensionDayKey`
- `timezone`
- `value`
- `note`
- `status` (valid/reversed)
- `reversedByEventId`
- `xpTransactionId`

## `quests`
- `id`
- `title`
- `description`
- `type` (daily/goal)
- `categoryId`
- `difficulty`
- `xpReward`
- `primaryAttributeCode`
- `secondaryAttributeCode`
- `dueDate`
- `recurrenceConfig`
- `status`
- `createdAt`
- `updatedAt`

## `questChecklistItems`
- `id`
- `questId`
- `title`
- `sortOrder`
- `isRequired`
- `completedAt`

## `questCompletions`
- `id`
- `questId`
- `occurredAt`
- `recordedAt`
- `ascensionDayKey`
- `timezone`
- `note`
- `status`
- `reversedByEventId`
- `xpTransactionId`

## `questGroups`
- `id`
- `title`
- `description`
- `categoryId`
- `bonusXp`
- `status`
- `createdAt`
- `updatedAt`

## `questGroupItems`
- `id`
- `groupId`
- `questId`
- `sortOrder`

## `xpTransactions`
- `id`
- `amount` (positive award or negative reversal)
- `reason`
- `sourceType`
- `sourceId`
- `occurredAt`
- `recordedAt`
- `reversalOfTransactionId`
- `isReversal`

## `activityEvents`
- Use the structure defined in section 12.

## `dailyRecords`
- `id`
- `dayKey`
- `timezone`
- `qualifiesForStreak`
- `xpEarned`
- `completedHabitCount`
- `completedQuestCount`
- `reflection`
- `createdAt`
- `updatedAt`

## `dailyReviews`
- `id`
- `dayKey`
- `wentWell`
- `learned`
- `needsAttention`
- `tomorrowFocus`
- `createdAt`
- `updatedAt`

Use Dexie indexes for common lookups: IDs, status, category, entity references, timestamps and day keys. Avoid indexing every field without a query need.

Use database transactions for completion + XP transaction + event creation + daily summary updates. These writes must succeed or fail together.

This schema is a starting point. Add a table only when it supports a V1 feature. Do not build a speculative universal schema.

---

# 18. Data integrity and migrations

## 18.1 Dexie schema versioning

Use Dexie versioned schema migrations. Never drop user tables in a normal application upgrade.

## 18.2 Existing ASCEND data

The existing application may contain data in localStorage under `ascend_khata_v1`. Inspect the actual structure before migration.

Migration requirements:
- Detect existing data.
- Validate it before import.
- Preserve historical dates and target snapshots where available.
- Map existing sleep/running/study records into the new domain model only when the mapping is semantically sound.
- Preserve original records in a migration backup/export.
- Do not fabricate timestamps if the old record only contains a date.
- For date-only legacy records, retain the date and mark exact time as unknown rather than inventing one.
- Make migration idempotent so it cannot duplicate records when run again.
- Show migration success/failure to the user.
- Do not delete the old localStorage data until successful migration and verification.
- Offer a downloadable backup before migration if practical.

If a legacy field cannot be represented accurately, preserve it in a legacy metadata field or migration archive rather than discarding it.

## 18.3 Export/import

Provide versioned JSON export containing:
- Export format version.
- Export timestamp.
- App version.
- Profile and settings.
- All user-created entities.
- Completions and daily records.
- XP transactions.
- Activity events.
- Relevant legacy metadata.

Import must:
- Validate file shape and version.
- Preview counts before applying.
- Avoid accidental duplicate import.
- Preserve IDs and timestamps.
- Use a transaction where possible.
- Explain unsupported versions and failures.
- Never silently overwrite the user's current data.

---

# 19. Validation, error handling and privacy

- Validate all user input with Zod.
- Validate imported data before database writes.
- Handle IndexedDB unavailable/quota/write errors visibly.
- Do not silently swallow persistence failures.
- Keep personal data local in V1.
- Do not add analytics or third-party tracking by default.
- Do not collect sensitive personal information unnecessarily.
- Do not expose database internals or user data in logs.
- Confirm destructive reset actions and explain that reset is irreversible unless a backup exists.

---

# 20. Testing requirements

At minimum, write automated tests for:

## Progression
- XP reward calculation.
- Cumulative XP thresholds.
- Level transitions.
- Rank transitions.
- Level cap.
- XP reversal and derived total recalculation.

## Dates and streaks
- Custom day-boundary mapping.
- Events immediately before and after the boundary.
- Timezone handling.
- Journey day calculation.
- Consecutive qualifying days.
- Broken streak and longest streak.
- Weekly/monthly habit frequency behaviour.
- Changing the boundary without silently rewriting historical day keys.

## Habits and quests
- Completion and recurrence validation.
- Preventing duplicate completion.
- Correct completion count.
- Reversal behaviour.
- Group completion bonus awarded once.
- Editing definitions without rewriting past completions.

## Persistence and migration
- Atomic completion + XP + event transaction.
- Export/import round trip.
- Invalid import rejection.
- Idempotent legacy migration.
- Preserve date-only legacy data without inventing times.
- Database version upgrade.

## Critical browser flows
- First launch and profile creation.
- Create and complete a habit.
- Create and complete a quest.
- Undo an accidental completion.
- View calendar/history.
- Change day boundary.
- Export data and import into a clean test database.

---

# 21. Implementation phases

## Phase 0 — Repository audit and preservation
- Inspect current code and data.
- Document current features and behaviour.
- Identify the current localStorage schema.
- Create a migration/backup plan.
- Do not delete working functionality.

## Phase 1 — Foundation
- Set up or migrate to React 19 + Vite + TypeScript.
- Configure Tailwind and shadcn/ui.
- Add routing, linting, formatting and tests.
- Implement Dexie database, schema versioning and repositories.
- Implement profile, settings, timezone and day-boundary utilities.
- Add legacy data migration.

## Phase 2 — Core activity
- Build habits.
- Build quests.
- Build categories.
- Build quest groups and checklist items.
- Implement completion and reversal transactions.
- Implement essential activity events.

## Phase 3 — Progression
- Implement XP ledger.
- Implement attributes.
- Implement level curve and ranks.
- Implement streak calculations.
- Add level-up/rank-up feedback.

## Phase 4 — Daily experience
- Build dashboard.
- Build habit and quest views.
- Build calendar.
- Build activity timeline.
- Build consistency graph and basic statistics.
- Build daily review.

## Phase 5 — Reliability and polish
- Complete export/import.
- Add error states and destructive-action confirmations.
- Test responsive layouts and accessibility.
- Run all tests and production build.
- Fix regressions and document known limitations.

Do not begin Later features until all V1 acceptance criteria pass.

---

# 22. V1 acceptance criteria

V1 is ready when:

1. The app starts reliably and builds for production.
2. Existing supported user data is preserved or safely migrated.
3. A user can create, edit, pause and archive habits.
4. A user can create, edit, complete and reverse quests.
5. Recurring habits and daily quests behave according to their schedules.
6. Quest groups track progress and award their bonus only once per occurrence.
7. XP is recorded in a ledger and can be reversed without erasing history.
8. Level and rank are derived consistently from XP.
9. The seven attributes are visible and receive progression from mapped activities.
10. Custom day-boundary logic works across midnight and timezone changes.
11. Daily and per-habit streaks are calculated correctly.
12. Calendar and history show only real stored events.
13. The consistency graph and statistics use actual data.
14. Data export and validated import work.
15. A user can correct accidental completion while preserving the audit trail.
16. Core flows have automated tests.
17. No visible V1 control is inert or misleading.
18. The application remains usable offline.

---

# 23. Future extension notes — do not implement in V1

Keep these ideas in the product backlog:
- Neon/PostgreSQL cloud persistence and account authentication.
- Multi-device sync and conflict resolution.
- Skill progression paths with stages and unlock conditions.
- Dungeons and multi-day challenges.
- Achievement catalogue and rarity.
- User-defined rewards.
- Optional leaderboards and social features.
- Photo proof/attachments.
- Notifications and reminders.
- Weekly character review with automatic insights.
- Pets, equipment and cosmetic progression.
- More advanced analytics.
- Public multi-user release.

Future features must respect the V1 data model and preserve the user's existing journey.

---

# 24. Final engineering principles

- Preserve data before improving appearance.
- Prefer explicit domain rules over UI-specific calculations.
- Keep timestamps, day keys and timezones distinct.
- Treat XP as a ledger, not a mutable number.
- Treat completion corrections as compensating events.
- Make migrations repeatable and testable.
- Keep all user-facing numbers grounded in stored records.
- Keep the first release small enough to finish.
- Do not turn ASCEND into a project that consumes the time it is supposed to help the user use well.

**Definition of success:** The user can open ASCEND, understand what matters today, complete meaningful activities, see honest progression and trust that their journey will still be there tomorrow.


---

# 25. Complete Personal Edition — Scope Expansion

This section expands the original specification into the **Complete Personal Edition**. It supersedes the earlier “Later” list where a feature is explicitly promoted below.

The goal is to build a feature-complete personal product for one user, then run a one-week real-world trial, refine it and ship a stable personal release.

“Complete” means complete for the agreed personal use case. It does not mean implementing public social networking, subscriptions, multi-tenant administration or speculative features.

## 25.1 Scope decisions

Promote these systems into the Complete Personal Edition:
- Skill progression paths.
- Dungeons and structured challenges.
- Achievements.
- Personal rewards and milestones.
- Full character profile and progression timeline.
- Weekly character review.
- Reminder and notification settings.
- Expanded onboarding and personalisation.
- More complete game feedback and interactions.
- Stronger data management and recovery.

Still out of scope:
- Public leaderboards and competitive multiplayer.
- Friends, guilds, chat or social feeds.
- Subscription/payment systems.
- Public marketplace or user-generated challenge marketplace.
- Multi-user administration.
- Cloud sync and remote database implementation.
- AI-generated plans or recommendations.
- Pets, equipment and inventory shop unless explicitly added after personal testing.

The architecture should not prevent future expansion, but these are not release blockers.

---

# 26. Onboarding and personalisation

Onboarding should configure ASCEND around the user's goals and preferences. It should be skippable where a choice is not essential, and settings must remain editable later.

## 26.1 Onboarding flow

Suggested steps:
1. Welcome and product explanation.
2. Display name and optional avatar/accent choice.
3. Select life domains to focus on.
4. Review the seven character attributes and their meanings.
5. Choose preferred activity management mode.
6. Choose accountability/streak behaviour.
7. Choose weekly review mode.
8. Configure timezone and ASCEND day boundary.
9. Configure reminder preferences.
10. Create initial habits/quests or start with an empty dashboard.

Do not require sensitive personal information. Do not ask for age, gender, medical details or other data that is unnecessary for the product.

## 26.2 Activity management modes

Offer three modes:
- **Manual:** The user creates and manages all habits and quests.
- **Hybrid:** ASCEND can suggest templates or starting points, but the user approves what becomes active.
- **Automatic:** ASCEND can prepare a proposed routine from the user's selected goals and preferences. The user must still review/approve changes before they become active.

Because V1 has no AI service, “Automatic” means rule/template-based suggestions, not AI-generated coaching. Never silently create commitments or alter targets.

## 26.3 Accountability and streak modes

Offer:
- **Gentle:** Emphasise recovery and progress; show missed commitments neutrally.
- **Balanced:** Show missed commitments and streak impact clearly, with encouraging recovery guidance.
- **Strict:** Show direct accountability feedback and clearly identify missed commitments, but never shame the user or apply arbitrary XP penalties.

No mode should automatically deduct XP merely because a day was missed. Strict mode changes feedback and visibility, not the integrity of the ledger.

## 26.4 Weekly review modes

Offer:
- **Automatic:** Show calculated activity and progression insights.
- **Manual:** Show reflection prompts for the user to complete.
- **Both:** Combine calculated insights and personal reflection.

Users can change these preferences at any time.

## 26.5 Focus domains

Allow users to choose which life domains they want to focus on. Initial domain presets:
- Physical health.
- Career and intellectual growth.
- Communication and confidence.
- Social life and relationships.
- Financial growth.
- Mental and emotional wellbeing.
- Experiences and exploration.
- Lifestyle and personal discipline.

These are filters and planning aids, not mandatory daily score categories. A user should not be expected to make progress in every domain every day.

---

# 27. Skills progression system

Skills are structured development paths that help a user build a capability through progressively harder stages.

A skill is not simply a category or a single habit. It represents a capability the user wants to develop.

Examples: Sleep Discipline, Communication, Strength Training, Deep Work, Financial Awareness, Reading and Public Speaking.

## 27.1 Skill structure

Each skill should support:
- ID and name.
- Description and intended outcome.
- Icon.
- Related attributes.
- Related life domain/category.
- Current skill level.
- Status: locked, available, active, completed or paused.
- Ordered stages.
- Stage unlock conditions.
- Tasks or recommended habits within each stage.
- Completion history.
- Optional notes.

## 27.2 Stages and progression

A skill contains stages. Each stage can contain:
- Stage title and explanation.
- Required tasks.
- Optional tasks.
- Minimum duration or occurrence count.
- Completion criteria.
- Next-stage unlock condition.
- Optional reward or achievement.

Example: Sleep Discipline

**Stage 1 — Establish a baseline**
- Set a consistent wake-up target.
- Keep the phone away from the bed.
- Avoid repeatedly snoozing.
- Complete the stage's configured consistency requirement.

**Stage 2 — Improve the routine**
- Establish a bedtime routine.
- Reduce phone use in bed.
- Track sleep/wake consistency.
- Complete the stage's configured consistency requirement.

**Stage 3 — Build sustainable consistency**
- Review sleep trends.
- Maintain a sustainable routine.
- Identify and address recurring disruptions.

This is an illustrative template, not medical advice or a rigid sleep prescription.

## 27.3 Unlock rules

- Stages unlock according to explicit configured conditions.
- A stage may require task completion, a number of qualifying days, or both.
- Do not unlock a stage merely because a user opened the screen.
- The user must see what is required and why the next stage is locked.
- Keep completed stages in history.
- Do not rewrite historical skill progression when a template is edited.
- Allow a user to pause a skill without losing progress.
- Provide a way to create a personal skill path from a template or from scratch.

## 27.4 Relationship to habits and quests

A skill stage may reference existing habits and quests. Avoid creating duplicate independent copies of the same activity.

Preferred model:
- A skill stage references an existing habit or quest ID where appropriate.
- Completing the linked habit/quest updates stage progress.
- A linked activity should not award duplicate XP merely because it is linked to a skill.
- Skill-stage completion may award a separate milestone bonus if configured.
- Display clearly whether XP came from the activity or the skill milestone.

---

# 28. Dungeons and challenges

Dungeons are focused, time-bounded challenges with a clear objective, checkpoints and completion conditions.

They differ from ordinary habits:
- A habit is an ongoing repeated behaviour.
- A quest is an individual task or defined outcome.
- A dungeon is a structured challenge that groups multiple actions or a sustained commitment over a period.

## 28.1 Dungeon categories

Provide starter categories:
- Physical.
- Mind.
- Learning.
- Routine.
- Social.
- Finance.
- Digital Detox.
- Emotional Wellbeing.
- Spiritual / Reflection.
- Personal Challenge.

Categories are editable and should not imply that the app prescribes religious beliefs or medical treatment.

## 28.2 Dungeon structure

Dungeon fields:
- ID.
- Name and description.
- Category.
- Difficulty.
- Duration or end condition.
- Start date.
- Expected end date.
- Status: available, active, completed, failed, abandoned or paused.
- Checkpoints.
- Linked quests and habits.
- Completion rules.
- XP reward.
- Attribute mapping.
- Optional achievement/reward unlock.
- Created timestamp and completion timestamp.

A dungeon can contain a single challenge, a sequence of tasks, a quest list, daily requirements over a defined period, or checkpoints/milestone stages.

## 28.3 Difficulty and safety

Use clear difficulty labels such as Normal, Challenging, Hard and Extreme, but do not make “Extreme” a badge of virtue.

Do not include or recommend challenges involving:
- Prolonged or unsafe fasting.
- Sleep deprivation.
- Excessive or twice-daily training without appropriate recovery.
- Avoiding necessary medication or healthcare.
- Dangerous cold/heat exposure.
- Self-punishment, humiliation or deprivation.
- Unsafe substance withdrawal without medical support.

Avoid challenges that treat ordinary rest, relationships, entertainment or pleasure as inherently bad.

For challenges involving food, exercise, mental health or other health-related behaviour, keep templates conservative and framed as general wellness activities. Users must be able to edit or decline them.

## 28.4 Dungeon lifecycle

- A user previews a dungeon before starting.
- Starting records the actual start timestamp and creates an active instance.
- Checkpoints update from real linked completions.
- Completion is based on explicit rules.
- A user can pause or abandon a dungeon with an optional reason.
- A failed/abandoned dungeon remains in history.
- Do not delete or hide unsuccessful attempts.
- XP and rewards are awarded once per valid completion.
- Reversal/correction rules apply to erroneous completion.

## 28.5 Dungeon templates and custom creation

Include a small set of safe starter templates and allow custom dungeon creation. Do not build a huge content catalogue. Templates should be examples the user can adapt.

---

# 29. Achievements

Achievements recognise meaningful milestones. They are not the same as XP, levels or rewards.

V1 achievement groups:
- Level milestones.
- Total XP milestones.
- Overall streak milestones.
- Habit consistency milestones.
- Quest completion milestones.
- Skill-stage milestones.
- Dungeon completion milestones.
- Exploration/personal-goal milestones.

Each achievement should include:
- Stable ID.
- Name.
- Description.
- Icon.
- Category.
- Unlock condition.
- Optional rarity.
- XP bonus, if any.
- Unlock timestamp.
- Progress toward unlock where practical.

Rarity labels may include Common, Rare, Epic, Legendary and Champion. Rarity is a presentation label, not a measure of a person's worth.

Rules:
- Achievements unlock from actual stored events and calculated conditions.
- An achievement must not unlock twice.
- Correcting an event may change eligibility; preserve the original unlock and record a correction/revocation event if the achievement is no longer valid.
- Do not award achievement XP repeatedly.
- Show locked and unlocked achievements.
- Show progress toward partially completed achievements.

---

# 30. Rewards and milestones

Rewards are user-defined real-life treats or experiences. They should make progress enjoyable without turning basic happiness, rest or social connection into something that must be earned.

Examples: buy a book, visit a place, plan a special meal, buy a small item within budget, take a day trip or spend time on a chosen hobby.

Do not imply that essential rest, food, healthcare, relationships or ordinary leisure must be earned.

## 30.1 Reward fields

- ID.
- Name.
- Description.
- Optional image/icon.
- Rarity/tier.
- Optional estimated cost.
- Optional linked milestone/achievement.
- Status: planned, unlocked, redeemed or archived.
- Created/unlocked/redeemed timestamps.

## 30.2 Milestones

Milestones are progression checkpoints such as:
- First completed day.
- First seven qualifying days.
- First 30-day consistency milestone.
- First skill stage completed.
- First dungeon completed.
- Character level milestones.

Milestones can unlock a reward or achievement, but do not have to.

## 30.3 Reward claiming

- The user can mark a reward as redeemed.
- Record when it was redeemed.
- Do not automatically make purchases or commitments.
- If a reward has an estimated cost, display it as information only.
- Avoid adding a currency/shop economy in this release.

---

# 31. Character profile and progression timeline

Create a character profile screen that consolidates:
- Display name/avatar.
- Level and rank.
- Total XP.
- Progress to next level.
- Seven attributes.
- Active skills and skill levels.
- Current overall streak and longest streak.
- Completed quests and dungeons.
- Achievements.
- Recent progression events.

## 31.1 Timeline

The timeline is a chronological view of meaningful events:
- Journey started.
- Habit/quest created or completed.
- Dungeon started or completed.
- Skill stage unlocked/completed.
- XP milestone reached.
- Level/rank changed.
- Achievement unlocked.
- Reward unlocked/redeemed.
- Weekly review saved.

Filters: All events, Activities, Progression, Skills, Dungeons, Achievements and Rewards.

Use the event log and domain records as the source of truth. Do not create a separate manually maintained timeline that can drift out of sync.

---

# 32. Weekly character review

Weekly review helps the user notice progress that can be missed when judging the week by mood or one difficult day.

Support the three onboarding modes defined in section 26.

## 32.1 Automatic insights

Calculate:
- Completed habits and quests.
- Active days and qualifying days.
- XP earned.
- Current/longest streak context.
- Progress by life domain.
- Progress by attribute.
- Skills advanced.
- Dungeons/checkpoints progressed.
- Activities planned but not completed, where data supports that comparison.

Do not label a week a failure because a user focused on relationships, rest or experiences instead of career.

## 32.2 Manual reflection

Prompts:
- What went well this week?
- What progress might I have overlooked?
- What did I learn?
- What felt difficult?
- What needs attention?
- What do I want to prioritise next week?

All answers are optional.

## 32.3 Review record

Store:
- Week start/end day keys.
- Calculated summary snapshot.
- User reflections.
- Created/updated timestamps.
- Review completion status.

Historical review snapshots should remain understandable even if future calculation rules change.

---

# 33. Notifications and reminders

Include configurable reminders in the complete personal edition, but implement them with realistic browser/PWA constraints.

Support:
- Habit reminders.
- Quest due-date reminders.
- Daily review reminder.
- Weekly review reminder.
- Optional streak/progress summary reminder.

Requirements:
- User must opt in.
- Provide per-reminder enable/disable and time settings.
- Respect timezone and custom ASCEND day boundary.
- Avoid duplicate notifications.
- Do not send notifications for archived/paused activities.
- Provide an in-app reminder centre/history where practical.

Implementation note:
- Browser notifications may require permission and may not be reliable when the app is closed.
- Do not promise reliable background delivery from a normal browser tab.
- If installed as a PWA, assess service-worker capabilities and platform differences.
- If reliable server push is not available, explain the limitation in the UI.
- Do not add a backend solely to claim that notifications work.
- Provide an in-app due/overdue indicator as the reliable baseline.

---

# 34. Expanded game experience

The interface should provide satisfying feedback without encouraging compulsive use.

Implement:
- XP gain feedback after completion.
- Progress bar animation.
- Level-up celebration.
- Rank-up presentation.
- Achievement unlock animation.
- Dungeon checkpoint feedback.
- Skill stage unlock feedback.
- Optional subtle UI sounds.
- Loading, empty, success and error states.
- Reduced-motion support.

Rules:
- Animations should be short and skippable.
- Sound is optional and user-controlled.
- Respect OS reduced-motion preference.
- Never delay a core action just to play an animation.
- Avoid manipulative streak-loss alerts or guilt-based messaging.
- No loot boxes, random paid rewards or gambling-style mechanics.

---

# 35. Expanded navigation and information architecture

Recommended navigation:
- **Dashboard:** Today's actions and summary.
- **Habits:** Habit list, schedules and details.
- **Quests:** Daily/goal quests, groups and completion history.
- **Skills:** Skill library, active paths and stage progression.
- **Dungeons:** Templates, active challenges and completed attempts.
- **Calendar:** Daily/monthly activity history.
- **Progress:** Character profile, attributes, XP, level, rank and statistics.
- **Achievements:** Locked/unlocked achievements and progress.
- **Rewards:** Personal reward goals and redemption.
- **Timeline:** Chronological journey events.
- **Reviews:** Weekly and daily reflections.
- **Settings:** Profile, personalisation, reminders, appearance and data management.

On mobile, use compact primary navigation with secondary sections grouped sensibly. Do not put every destination into a crowded bottom bar.

---

# 36. Expanded data model

Add these tables to the initial Dexie model only as required by implemented features.

## `skills`
- `id`
- `name`
- `description`
- `categoryId`
- `primaryAttributeCode`
- `secondaryAttributeCode`
- `status`
- `currentStageId`
- `createdAt`
- `updatedAt`

## `skillStages`
- `id`
- `skillId`
- `title`
- `description`
- `sortOrder`
- `unlockConfig`
- `completionConfig`
- `status`
- `unlockedAt`
- `completedAt`

## `skillStageActivities`
- `id`
- `stageId`
- `activityType`
- `activityId`
- `isRequired`
- `sortOrder`

## `skillStageProgress`
- `id`
- `stageId`
- `progressKey`
- `currentValue`
- `targetValue`
- `updatedAt`

## `dungeonTemplates`
- `id`
- `name`
- `description`
- `categoryId`
- `difficulty`
- `durationConfig`
- `checkpointTemplate`
- `completionConfig`
- `safetyNotes`
- `isBuiltIn`
- `createdAt`
- `updatedAt`

## `dungeonInstances`
- `id`
- `templateId` (nullable for custom dungeon)
- `name`
- `description`
- `categoryId`
- `difficulty`
- `status`
- `startAt`
- `targetEndAt`
- `completedAt`
- `completionConfigSnapshot`
- `xpReward`
- `createdAt`
- `updatedAt`

## `dungeonCheckpoints`
- `id`
- `dungeonInstanceId`
- `title`
- `description`
- `sortOrder`
- `completionConfig`
- `status`
- `completedAt`

## `dungeonActivityLinks`
- `id`
- `dungeonInstanceId`
- `activityType`
- `activityId`
- `isRequired`

## `achievements`
- `id`
- `code`
- `name`
- `description`
- `category`
- `rarity`
- `unlockConfig`
- `xpReward`
- `isBuiltIn`

## `achievementUnlocks`
- `id`
- `achievementId`
- `unlockedAt`
- `progressSnapshot`
- `status`

## `rewards`
- `id`
- `name`
- `description`
- `rarity`
- `estimatedCost`
- `status`
- `linkedMilestoneId`
- `createdAt`
- `unlockedAt`
- `redeemedAt`

## `milestones`
- `id`
- `code`
- `name`
- `description`
- `unlockConfig`
- `rewardId`
- `createdAt`

## `weeklyReviews`
- `id`
- `weekStartDayKey`
- `weekEndDayKey`
- `mode`
- `calculatedSnapshot`
- `wentWell`
- `progressOverlooked`
- `learned`
- `difficulties`
- `needsAttention`
- `nextWeekFocus`
- `createdAt`
- `updatedAt`

## `reminders`
- `id`
- `entityType`
- `entityId`
- `title`
- `enabled`
- `time`
- `timezone`
- `repeatConfig`
- `lastTriggeredAt`
- `createdAt`
- `updatedAt`

## `notificationEvents`
- `id`
- `reminderId`
- `scheduledAt`
- `triggeredAt`
- `status`
- `errorMessage`

Add indexes for actual query paths. Keep snapshots for historical rules where later edits could otherwise change the meaning of an old completion or challenge.

---

# 37. Complete Personal Edition implementation plan

Do not attempt to implement every system in one unreviewable code-generation pass. Build quickly, but in coherent increments.

## Phase A — Audit and architecture foundation
- Audit repository and existing data.
- Confirm package manager and runtime.
- Preserve current working behaviour and data.
- Implement React/TypeScript architecture and Dexie repository boundary.
- Implement migrations, export/import and core date utilities.
- Add automated test setup.

## Phase B — Core daily loop
- Profile and onboarding.
- Habits and quests.
- Categories and quest groups.
- Completion, reversal and event history.
- Dashboard and calendar.

## Phase C — Progression and character
- XP ledger and level curve.
- Seven attributes.
- Rank mapping.
- Streak calculations.
- Character profile and progression timeline.

## Phase D — Advanced progression systems
- Skills and staged progression.
- Dungeon templates and custom dungeon instances.
- Checkpoints and completion rules.
- Achievements and milestones.
- Personal rewards.

## Phase E — Reflection and personalisation
- Daily review.
- Weekly character review.
- Activity management modes.
- Accountability modes.
- Review modes.
- Settings and reminders.

## Phase F — Game feel and responsive polish
- Animations and optional sound.
- Responsive desktop/mobile layouts.
- Accessibility and reduced-motion support.
- Empty, loading and error states.
- Final visual consistency.

## Phase G — One-week personal trial
- Use the app daily for seven consecutive calendar days.
- Do not add new feature scope during the trial.
- Record bugs, friction, missing essentials and optional ideas separately.
- Verify records, streaks, XP and historical dates remain correct.
- Test backup and restore.

## Phase H — Stabilisation and release
- Fix critical/high-impact issues.
- Run full unit and browser test suites.
- Test production build.
- Verify data migration and restore.
- Document release and backup procedure.
- Freeze the personal V1 scope and ship.

---

# 38. One-week trial feedback template

For each issue, record:
- Date observed.
- Screen/feature.
- What I tried to do.
- What happened.
- Expected behaviour.
- Classification: bug, UX friction, missing essential, or future idea.
- Severity: blocker, high, medium, low.

At the end of the week, review:
- Did I open ASCEND naturally without forcing myself?
- Did it make today's priorities clearer?
- Was recording an activity fast enough?
- Did XP feel fair and understandable?
- Did the streak system encourage consistency without creating pressure?
- Did the dashboard show useful information without clutter?
- Did the weekly review reveal progress I might have overlooked?
- Did I trust the history and backups?
- What did I ignore because it was unnecessary?
- What genuinely needs changing before release?

Do not interpret a missed day during the trial as a failed product. Evaluate whether the product supports recovery and honest tracking.

---

# 39. Updated definition of done

The Complete Personal Edition is ready for its one-week trial when:
- All core V1 acceptance criteria in section 22 pass.
- Skills, dungeons, achievements, rewards and milestones work end to end.
- Character profile and timeline are grounded in persisted data.
- Weekly review supports automatic, manual and combined modes.
- Reminder settings and their limitations are clear.
- Onboarding preferences can be changed later.
- Important completion and progression actions are recoverable/auditable.
- Export and restore have been tested.
- No major screen contains fake data or dead controls.
- Desktop and mobile layouts are usable.
- Automated tests cover critical domain rules.

The public/social/cloud capabilities remain outside this personal release.

**Release principle:** Build the complete personal experience, test it in real life for one week, fix what the evidence shows, and ship. Do not hold the release hostage to an endless feature wishlist.


---

# 40. Authoritative Architecture Update — Private Cloud Deployment

**This section supersedes conflicting architecture, storage, deployment and offline-behaviour statements in earlier sections.** If an earlier section says V1 is local-only, has no authentication, or uses IndexedDB as the primary database, follow this section instead.

## 40.1 Deployment decision

ASCEND will initially be deployed as a **private, single-user cloud application**.

The owner will use the same account and the same data from:
- Desktop/PC browser.
- Android phone browser or installed PWA.
- iPhone browser or installed PWA, if desired.

There is no public registration. The initial account is provisioned privately by the owner/developer. Do not expose an open sign-up route.

The application is hosted on the public internet but protected by authentication. “Private” means only the authorised owner can access application data and authenticated application screens.

## 40.2 Authoritative stack

Use this stack for the private cloud edition:

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React 19 + Vite + TypeScript | Responsive application |
| Styling | Tailwind CSS + shadcn/ui | UI and design system |
| Routing | React Router | Client-side navigation |
| Server-state/cache | TanStack Query | API data fetching, caching and invalidation |
| UI state | Zustand | Transient client state |
| Backend/API | Node.js + Hono + TypeScript | Authenticated API and business operations |
| Validation | Zod | Request and domain input validation |
| Database | Neon PostgreSQL | Authoritative shared persistent data |
| ORM | Prisma | Typed database access and migrations |
| Authentication | Better Auth | Private account/session management |
| PWA | Vite PWA plugin + Workbox where appropriate | Installability and service-worker support |
| Offline storage | IndexedDB + Dexie.js | Cached data and durable pending-action queue |
| Charts | Recharts | Statistics and progression charts |
| Dates | date-fns + date-fns-tz (or maintained equivalent) | Date and timezone logic |
| Animation | Motion for React | UI feedback |
| Notifications | Browser Notification API, with documented PWA limitations | Client reminders |
| Testing | Vitest, React Testing Library, Playwright | Unit, component and end-to-end testing |
| Hosting | Vercel | Frontend and compatible API deployment |
| Source control | GitHub | Versioning and deployment integration |

Use one package manager and preserve the repository's existing lockfile unless a deliberate migration is documented.

## 40.3 Backend deployment compatibility

The backend must be deployable in the selected Vercel runtime. Use Hono's supported Vercel adapter/runtime configuration.

Do not assume that a long-running Node server can be deployed as a persistent process on Vercel. Keep API handlers compatible with serverless execution:
- No in-memory session or application state as a source of truth.
- No reliance on process lifetime for scheduled jobs.
- No local filesystem persistence.
- Database connections must be configured for serverless usage.
- Use Neon-supported connection configuration and Prisma's supported deployment approach.
- Keep secrets in server-side environment variables.

If the selected Vercel plan/runtime has a constraint that makes the chosen adapter unsuitable, report it and propose a compatible hosting option before changing architecture.

## 40.4 Data ownership and source of truth

Neon PostgreSQL is the authoritative source of truth for synced application data.

IndexedDB is a local cache and offline queue, not a competing authoritative database.

The app must not show an offline completion as permanently synced until the server confirms it. Clearly distinguish:
- Saved locally / waiting to sync.
- Syncing.
- Synced.
- Sync failed / needs attention.

The user's journey start timestamp, timezone, day boundary, completions, XP ledger, progression and event history live in the central database after successful sync.

The same account opened on another device reads the same server-side records.

## 40.5 Authentication and privacy

- Use Better Auth with a private owner account.
- Disable public registration in production.
- Provision the first owner account through a controlled setup/seed/admin process; never hard-code a password.
- Use secure, HTTP-only cookies and appropriate same-site settings.
- Enforce authentication on every protected API route.
- Enforce ownership checks in the server/data layer, not only in the UI.
- Do not trust a user ID supplied by the browser as proof of ownership.
- Protect session and account management routes.
- Use secure production environment variables.
- Do not expose Neon connection strings, database credentials, auth secrets or privileged tokens in client bundles.
- Do not log sensitive session data.
- Add rate limiting or abuse protection to authentication endpoints where supported.
- Include a safe account recovery procedure appropriate for a private single-user deployment.

Do not make the app public just because the deployment has a public URL.

## 40.6 Recommended environment variables

Use placeholders in documentation; never commit real values.

Server-only:
- `DATABASE_URL`
- `DIRECT_URL` if required by the chosen Prisma/Neon migration configuration.
- `BETTER_AUTH_SECRET`
- `BETTER_AUTH_URL` or the equivalent canonical application URL setting.

Client-visible:
- Only non-secret public configuration, such as the public application base URL if required.

Never prefix a database URL or authentication secret with a Vite client-exposed environment prefix.

Provide `.env.example` with empty placeholders and document how to configure Vercel environment variables.

---

# 41. Offline-first interaction and synchronisation

The user explicitly chose: **queue offline actions and synchronise when internet returns.**

This is a real feature requirement, not just a service-worker cache. Implement it deliberately.

## 41.1 What should work offline?

At minimum, after the user has authenticated and opened ASCEND online at least once:
- Previously loaded dashboard and profile information can be viewed from cache.
- Previously loaded habits, quests, skills and active dungeons can be viewed.
- The user can record eligible completions for cached entities.
- The user can create supported habits/quests and edit supported records offline if their IDs and required data can be safely generated locally.
- The user can record daily reflections/reviews offline.
- Offline actions are persisted in IndexedDB until synchronisation succeeds.

Do not promise that first-time login, expired-session renewal or account recovery works offline.

Clearly mark stale cached information where appropriate.

## 41.2 Offline action queue

Create a durable IndexedDB/Dexie outbox table.

Suggested `syncQueue` record:

```ts
type SyncQueueItem = {
  id: string;                 // Stable UUID/idempotency key
  actionId: string;            // Unique client-generated action ID
  entityType: string;
  entityId: string;
  operation: string;
  payload: Record<string, unknown>;
  createdAt: string;           // Client ISO timestamp
  occurredAt: string;          // User action time
  timezone: string;
  ascensionDayKey: string;     // Day key assigned at action time
  status: "pending" | "syncing" | "failed" | "synced";
  attemptCount: number;
  lastAttemptAt?: string;
  lastError?: string;
  syncedAt?: string;
};
```

Requirements:
- Generate stable UUIDs client-side for offline-created entities and actions.
- Persist the queue item before showing the action as safely recorded locally.
- Use `actionId` as a server-side idempotency key.
- Retrying a request must not create duplicate completions, XP transactions, events, rewards or achievements.
- Keep a pending action until the server confirms success.
- Use exponential backoff for transient failures, with a sensible retry ceiling and manual retry.
- Do not retry permanent validation/authentication errors indefinitely.
- On authentication expiry, retain queued data locally and ask the user to reconnect/re-authenticate; do not discard the queue.
- Show pending/failed sync status and a manual “Retry sync” action.
- Never silently drop a queue item.

## 41.3 Synchronisation triggers

Attempt sync:
- When the app starts and an authenticated session is available.
- When network connectivity returns.
- When the app returns to the foreground.
- After a new offline action is queued while online.
- When the user manually requests sync.

Browser online/offline events are hints, not proof that the API is reachable. A sync attempt must handle actual request failures.

## 41.4 Server-side idempotency and atomicity

For each queued action, the backend must:
1. Authenticate the user.
2. Validate ownership and payload.
3. Check whether the action/idempotency key was already processed.
4. If already processed, return the prior successful result without reapplying effects.
5. Otherwise execute the domain operation in a database transaction.
6. Persist the completion/change, XP ledger transaction, activity event and required progression updates atomically.
7. Record the idempotency result.
8. Return the canonical server result.

The client marks the queue item synced only after receiving a successful canonical response.

## 41.5 Conflict handling

Do not use silent last-write-wins for every entity.

Use these initial rules:
- **Completion events:** Append-only and idempotent. Two devices recording separate genuine completions should not overwrite one another.
- **XP transactions and activity events:** Server-authoritative append-only records with idempotency.
- **Profile/settings edits:** Use an explicit version or `updatedAt` check. If both devices changed the same setting, surface a conflict and let the user choose.
- **Habit/quest definitions:** Use optimistic concurrency/version checks. If a stale offline edit conflicts with a newer server edit, preserve the local draft and ask the user to resolve it.
- **Deletion/archive:** Represent destructive changes as explicit server operations/tombstones where needed; do not let stale cached data silently recreate deleted entities.
- **Historical day keys:** Preserve the timezone and ASCEND day key assigned when the event was recorded. Do not recompute it during sync.

For V1's single-user case, keep conflict UI simple, but do not silently overwrite meaningful data.

## 41.6 Server time versus client time

Store both client occurrence time and server receipt time:
- `occurredAt`: when the user says the action happened on the device.
- `recordedAt` / `serverReceivedAt`: when the backend accepted it.
- `timezone`: IANA timezone used by the client.
- `ascensionDayKey`: logical day assigned at the time of the action.

Client time may be wrong. Do not claim it is cryptographically verified. Preserve both timestamps for honest history and debugging.

## 41.7 Offline limitations

- Background sync support varies by browser and operating system.
- Do not promise immediate sync while the app is fully closed.
- A queued action must sync when the app next opens or resumes and can reach the API.
- Push notifications are not guaranteed without a supported push service/backend setup.
- The UI must show pending work so the user knows whether a device has synced.

---

# 42. PWA requirements

ASCEND must be installable on desktop and mobile.

Implement:
- Web app manifest with name, short name, icons, theme colour and standalone display mode.
- HTTPS deployment.
- Service worker for app-shell caching.
- Responsive layouts for phone and desktop.
- Install guidance where supported.
- Offline fallback screen.
- Cached static assets.
- Carefully scoped data caching.
- Update strategy that avoids unexpectedly losing pending offline actions.

Security requirements:
- Do not cache authenticated API responses in a shared/public cache.
- Do not cache sensitive data in a way that can leak between accounts.
- Clear account-specific local cache and queued data only through an explicit sign-out/reset flow with clear user messaging.
- Never delete unsynced user actions silently on sign-out.
- Ensure a service-worker update cannot erase the IndexedDB outbox.

PWA testing:
- Android Chrome install and use.
- Desktop Chrome/Edge install and use.
- iOS Safari Add to Home Screen where applicable.
- Verify login, refresh, offline queue, reconnect and cross-device sync.

---

# 43. Cloud database schema additions

Add the following server-side concepts to the PostgreSQL/Prisma model.

## `User`
Managed by Better Auth or its supported adapter. Keep application profile data in a related profile model where appropriate.

## `Profile`
- `id`
- `userId` (unique owner relation)
- `displayName`
- `journeyStartAt`
- `journeyStartDate`
- `timezone`
- `createdAt`
- `updatedAt`

## Ownership

All user-owned domain entities must include an owner relation (`userId` directly or through a safely enforced parent relation). Every query must be scoped to the authenticated user.

## `ProcessedAction`
- `id`
- `userId`
- `actionId` (unique per user)
- `operation`
- `resultReference`
- `processedAt`

Add a unique constraint on `(userId, actionId)`.

## `Sync metadata`
Use `version` or an equivalent concurrency token on mutable entities such as profiles, settings, habits, quests, skill definitions and dungeon instances.

The browser's IndexedDB schema should include:
- Cached server entities and their server version.
- `syncQueue`.
- Local drafts where needed.
- Last successful sync timestamp.
- Per-entity sync/conflict status.

Use Prisma migrations. Never edit production schema manually without a migration.

---

# 44. Deployment and operational checklist

## Development
- Local frontend and API development commands documented.
- `.env.example` committed.
- Real `.env` ignored by Git.
- Local Neon development database/branch used separately from production where practical.
- Prisma migrations run through documented scripts.

## Production
- Deploy frontend and API to Vercel.
- Configure production Neon database and connection settings.
- Configure Better Auth canonical URL and secret.
- Disable public sign-up.
- Create the owner's account securely.
- Enforce HTTPS.
- Configure allowed origins and cookie settings.
- Verify private routes cannot be accessed unauthenticated.
- Verify one user's data cannot be queried by another user context.
- Configure Vercel environment variables.
- Run production migrations as a controlled release step.
- Test backup/export and restore procedure.
- Set up Neon backups/restore capability according to the selected plan.
- Document how to rotate secrets and recover access.

## Observability
- Log server errors without logging secrets or private user content.
- Surface sync failures in the UI.
- Provide a small diagnostics view with app version, last successful sync, pending queue count and last sync error.
- Do not add third-party analytics by default.

---

# 45. Revised implementation phases for private cross-device release

The earlier implementation plan is updated as follows.

## Phase A — Repository and cloud architecture audit
- Inspect current app and preserve existing user data.
- Confirm Vite/React migration plan.
- Create frontend/backend workspace layout appropriate to the repository.
- Configure TypeScript, linting, tests and environment variables.
- Set up Neon development database and Prisma schema.
- Configure Better Auth with private registration disabled.
- Establish authenticated API and repository/service boundaries.

## Phase B — Core cloud data model
- Create profile, settings and domain tables.
- Implement Prisma migrations.
- Implement server-side ownership checks.
- Implement XP ledger and activity event transactions.
- Implement stable IDs and idempotency.
- Migrate existing local ASCEND data safely.

## Phase C — Core daily experience
- Habits, quests, groups and completions.
- Reversal and audit events.
- Dashboard, calendar and history.
- Shared account data across devices.

## Phase D — Progression systems
- Attributes, XP, levels and ranks.
- Skills and stages.
- Dungeons and checkpoints.
- Achievements, milestones and rewards.
- Character profile and timeline.

## Phase E — Personalisation and reviews
- Onboarding.
- Accountability and activity management modes.
- Daily and weekly reviews.
- Settings and reminders.

## Phase F — PWA and offline queue
- Manifest and service worker.
- Dexie cache and durable outbox.
- Idempotent API sync.
- Retry, conflict and authentication-expiry handling.
- Pending/synced/failed UI.
- Cross-device verification.

## Phase G — UX polish and testing
- Animations, optional sounds and responsive layouts.
- Accessibility and reduced-motion support.
- Unit, integration and Playwright tests.
- Android and desktop PWA checks.
- Offline/reconnect and multi-device sync tests.

## Phase H — One-week personal trial
- Use the deployed private app on phone and PC.
- Confirm that actions sync in both directions.
- Test offline completion and later synchronisation.
- Test accidental completion reversal across devices.
- Verify streaks, timezones and custom day boundary.
- Record bugs and friction without expanding scope.

## Phase I — Stabilisation and release
- Fix critical/high-impact issues.
- Verify production database backup and restore.
- Verify private access and account recovery.
- Run production build and migration checks.
- Document release, rollback and backup steps.
- Freeze the personal release.

---

# 46. Revised cloud-release acceptance criteria

In addition to section 22 and section 39, the private cloud edition is ready when:

1. The owner can securely sign in.
2. Public registration is disabled.
3. The same account works on PC and phone.
4. A completion made on one online device appears on the other after refresh/sync.
5. The journey start timestamp is identical across devices.
6. Data is stored centrally in Neon PostgreSQL.
7. No database credentials or auth secrets are exposed to the browser.
8. All user-owned API queries enforce authenticated ownership.
9. Offline actions are persisted in the local outbox.
10. Reconnection synchronises queued actions without duplicates.
11. Retrying a previously processed action is idempotent.
12. A failed sync remains visible and recoverable.
13. Conflicting edits are surfaced rather than silently overwritten.
14. Historical event timestamps and ASCEND day keys survive sync unchanged.
15. A service-worker update does not erase pending actions.
16. The user can export data and restore it using a documented procedure.
17. The app clearly communicates sync state.
18. The app remains usable for cached views and supported actions while offline.

**Final deployment principle:** One private account, one authoritative cloud database, multiple devices, and a durable offline queue. The user's ASCEND journey must remain continuous regardless of which device they use or whether the internet is temporarily unavailable.
