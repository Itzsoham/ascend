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
