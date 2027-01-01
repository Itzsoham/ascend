import { addCalendarDays } from '@/domain/dates/ascendDates';
import {
  DEFAULT_TIMEZONE,
  DIFFICULTY_BASE_XP,
  EVENT_SCHEMA_VERSION,
} from '@/domain/progression/progressionConfig';
import { computeAttributePointsAllocation } from '@/domain/progression/progression';
import { evaluateQualifyingDay } from '@/domain/rules/streakRules';
import { LegacyKhataDatabaseSchema } from '@/domain/validation/schemas';
import type {
  ActivityEventRecord,
  AttributeCode,
  AttributeTransactionRecord,
  DailyRecord,
  Difficulty,
  HabitCompletionRecord,
  HabitRecord,
  MigrationArchiveRecord,
  SettingsRecord,
  XpTransactionRecord,
} from '@/domain/types';
import { nowIsoUtc } from '@/lib/utils';
import type { AscendDatabase } from '../schema';
import { ensureBaseDefaults } from '../seed';

export const LEGACY_STORAGE_KEY = 'ascend_khata_v1';
export const LEGACY_MIGRATION_ARCHIVE_ID = 'archive-ascend-khata-v1';

export interface LegacyTargetsSnapshot {
  wakeMax: string;
  napMax: number;
  runMin: number;
  studyMin: number;
}

export interface LegacyDayEntry {
  date: string;
  wake: string;
  nap: number | null;
  run: number | null;
  study: number | null;
  isRest: boolean;
  targetsSnapshot?: LegacyTargetsSnapshot;
}

export interface LegacyKhataDatabase {
  version: 1;
  config: {
    wakeMax: string;
    napMax: number;
    runMin: number;
    studyBaseMin: number;
    restDays: number[];
  };
  days: Record<string, LegacyDayEntry>;
}

export interface LegacyStorageInspection {
  found: boolean;
  valid: boolean;
  error?: string;
  rawPayload?: string;
  parsed?: LegacyKhataDatabase;
  totalDays: number;
  filledDays: number;
  restDays: number;
  hasMeaningfulData: boolean;
  earliestMeaningfulDate: string | null;
  alreadyMigrated: boolean;
}

export interface LegacyMigrationResult {
  status: 'already_migrated' | 'nothing_to_migrate' | 'migrated';
  migratedHabits: number;
  migratedCompletions: number;
  migratedDailyRecords: number;
  earliestDate: string | null;
  archiveId?: string;
}

function isLegacyEntryFilled(entry: LegacyDayEntry): boolean {
  return (
    entry.wake.trim() !== '' || entry.nap !== null || entry.run !== null || entry.study !== null
  );
}

interface LegacyDayEvalResult {
  score: number;
  status: 'PASS' | 'FAIL' | 'REST' | 'PENDING';
  wakePassed: boolean;
  napPassed: boolean;
  sleepPassed: boolean;
  runPassed: boolean;
  studyPassed: boolean;
  effectiveWakeMax: string;
  effectiveNapMax: number;
  effectiveRunMin: number;
  effectiveStudyTarget: number;
  penaltyApplied: boolean;
}

function evaluateLegacyDaysChronologically(
  legacy: LegacyKhataDatabase
): Record<string, LegacyDayEvalResult> {
  const keys = Object.keys(legacy.days).sort();
  const results: Record<string, LegacyDayEvalResult> = {};

  for (const key of keys) {
    const entry = legacy.days[key];
    const prevKey = addCalendarDays(key, -1);
    const prevFailed = results[prevKey]?.status === 'FAIL';

    const effectiveWakeMax = entry.targetsSnapshot?.wakeMax ?? legacy.config.wakeMax;
    const effectiveNapMax = entry.targetsSnapshot?.napMax ?? legacy.config.napMax;
    const effectiveRunMin = entry.targetsSnapshot?.runMin ?? legacy.config.runMin;
    const baseStudy = entry.targetsSnapshot?.studyMin ?? legacy.config.studyBaseMin;
    const effectiveStudyTarget = baseStudy + (prevFailed ? 30 : 0);

    if (entry.isRest) {
      results[key] = {
        score: 0,
        status: 'REST',
        wakePassed: false,
        napPassed: false,
        sleepPassed: false,
        runPassed: false,
        studyPassed: false,
        effectiveWakeMax,
        effectiveNapMax,
        effectiveRunMin,
        effectiveStudyTarget,
        penaltyApplied: false,
      };
      continue;
    }

    const wakePassed = entry.wake !== '' && entry.wake <= effectiveWakeMax;
    const napPassed = entry.nap !== null && entry.nap <= effectiveNapMax;
    const sleepPassed = wakePassed && napPassed;
    const runPassed = entry.run !== null && entry.run >= effectiveRunMin;
    const studyPassed = entry.study !== null && entry.study >= effectiveStudyTarget;
    const score = (sleepPassed ? 1 : 0) + (runPassed ? 1 : 0) + (studyPassed ? 1 : 0);
    const filled = isLegacyEntryFilled(entry);

    results[key] = {
      score,
      status: !filled ? 'PENDING' : score >= 2 ? 'PASS' : 'FAIL',
      wakePassed,
      napPassed,
      sleepPassed,
      runPassed,
      studyPassed,
      effectiveWakeMax,
      effectiveNapMax,
      effectiveRunMin,
      effectiveStudyTarget,
      penaltyApplied: prevFailed,
    };
  }

  return results;
}

export async function inspectLegacyKhataStorage(
  db: AscendDatabase,
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined
): Promise<LegacyStorageInspection> {
  const existingArchive = await db.migrationArchives.get(LEGACY_MIGRATION_ARCHIVE_ID);
  const alreadyMigrated = Boolean(existingArchive);

  if (!storage) {
    return {
      found: false,
      valid: false,
      totalDays: 0,
      filledDays: 0,
      restDays: 0,
      hasMeaningfulData: false,
      earliestMeaningfulDate: null,
      alreadyMigrated,
    };
  }

  const raw = storage.getItem(LEGACY_STORAGE_KEY);
  if (!raw) {
    return {
      found: false,
      valid: false,
      totalDays: 0,
      filledDays: 0,
      restDays: 0,
      hasMeaningfulData: false,
      earliestMeaningfulDate: null,
      alreadyMigrated,
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return {
      found: true,
      valid: false,
      error: 'Legacy storage key ascend_khata_v1 contains malformed JSON.',
      rawPayload: raw,
      totalDays: 0,
      filledDays: 0,
      restDays: 0,
      hasMeaningfulData: false,
      earliestMeaningfulDate: null,
      alreadyMigrated,
    };
  }

  const validation = LegacyKhataDatabaseSchema.safeParse(parsedJson);
  if (!validation.success) {
    return {
      found: true,
      valid: false,
      error: validation.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      rawPayload: raw,
      totalDays: 0,
      filledDays: 0,
      restDays: 0,
      hasMeaningfulData: false,
      earliestMeaningfulDate: null,
      alreadyMigrated,
    };
  }

  const data = validation.data;
  const entries = Object.values(data.days).sort((a, b) => a.date.localeCompare(b.date));
  const filledEntries = entries.filter(isLegacyEntryFilled);
  const restEntries = entries.filter((e) => e.isRest);
  const meaningfulEntries = entries.filter((e) => isLegacyEntryFilled(e) || e.isRest);

  // If there is only a single blank rest-day auto-entry created by opening the old app on a Sunday,
  // treat filledEntries as authoritative for whether the user actually entered logs.
  const earliestMeaningfulDate =
    filledEntries.length > 0
      ? filledEntries[0].date
      : meaningfulEntries.length > 1
        ? meaningfulEntries[0].date
        : null;

  return {
    found: true,
    valid: true,
    rawPayload: raw,
    parsed: data,
    totalDays: entries.length,
    filledDays: filledEntries.length,
    restDays: restEntries.length,
    hasMeaningfulData: filledEntries.length > 0 || entries.length > 1,
    earliestMeaningfulDate,
    alreadyMigrated,
  };
}

interface LegacyHabitBlueprint {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  trackingType: HabitRecord['trackingType'];
  targetValue: number;
  targetUnit: string;
  difficulty: Difficulty;
  primaryAttributeCode: AttributeCode;
  secondaryAttributeCode: AttributeCode | null;
}

function createAttributeTxForLegacy(
  xpTx: XpTransactionRecord,
  primary: AttributeCode,
  secondary: AttributeCode | null
): AttributeTransactionRecord[] {
  const allocations = computeAttributePointsAllocation(xpTx.amount, primary, secondary);
  return allocations.map((alloc) => ({
    id: `${xpTx.id}-attr-${alloc.code}`,
    attributeCode: alloc.code,
    amount: alloc.amount,
    reason: xpTx.reason,
    sourceType: 'legacy_migration',
    sourceId: xpTx.sourceId,
    xpTransactionId: xpTx.id,
    occurredAt: null,
    exactTimeKnown: false,
    recordedAt: xpTx.recordedAt,
    ascensionDayKey: xpTx.ascensionDayKey,
    reversalOfTransactionId: null,
    isReversal: false,
  }));
}

/**
 * Migrates valid `ascend_khata_v1` records into the V1 Dexie database.
 * - Idempotent: deterministic record IDs + archive guard prevent duplication on re-run.
 * - Never fabricates clock timestamps for date-only legacy entries (`occurredAt: null`, `exactTimeKnown: false`).
 * - Preserves raw legacy payload & target snapshots inside `migrationArchives` and `dailyRecords.legacyMetadata`.
 * - Never deletes `localStorage['ascend_khata_v1']` during migration.
 */
export async function migrateLegacyKhataData(
  db: AscendDatabase,
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
  timezone: string = DEFAULT_TIMEZONE
): Promise<LegacyMigrationResult> {
  await ensureBaseDefaults(db);

  const inspection = await inspectLegacyKhataStorage(db, storage);
  if (!inspection.found || !inspection.valid || !inspection.parsed || !inspection.rawPayload) {
    return {
      status: 'nothing_to_migrate',
      migratedHabits: 0,
      migratedCompletions: 0,
      migratedDailyRecords: 0,
      earliestDate: null,
    };
  }

  if (inspection.alreadyMigrated) {
    const existingArchive = await db.migrationArchives.get(LEGACY_MIGRATION_ARCHIVE_ID);
    return {
      status: 'already_migrated',
      migratedHabits: existingArchive?.summary.migratedHabits ?? 0,
      migratedCompletions: existingArchive?.summary.migratedCompletions ?? 0,
      migratedDailyRecords: existingArchive?.summary.totalLegacyDays ?? 0,
      earliestDate: existingArchive?.summary.earliestDate ?? null,
      archiveId: LEGACY_MIGRATION_ARCHIVE_ID,
    };
  }

  const legacy = inspection.parsed;
  const now = nowIsoUtc();
  const evals = evaluateLegacyDaysChronologically(legacy);
  const sortedDates = Object.keys(legacy.days).sort();
  const startDate =
    inspection.earliestMeaningfulDate ?? (sortedDates.length > 0 ? sortedDates[0] : '2027-01-01');

  const sleepBlueprint: LegacyHabitBlueprint = {
    id: 'legacy-habit-sleep',
    name: 'Sleep & Wake Discipline',
    description: `Migrated from legacy KHATA sleep pillar (Wake <= ${legacy.config.wakeMax}, Nap <= ${legacy.config.napMax}m).`,
    categoryId: 'cat-routine',
    trackingType: 'binary',
    targetValue: 1,
    targetUnit: 'check-in',
    difficulty: 'normal',
    primaryAttributeCode: 'VIT',
    secondaryAttributeCode: 'DIS',
  };

  const runBlueprint: LegacyHabitBlueprint = {
    id: 'legacy-habit-run',
    name: 'Running',
    description: `Migrated from legacy KHATA running pillar (Target >= ${legacy.config.runMin}m).`,
    categoryId: 'cat-physical',
    trackingType: 'duration',
    targetValue: Math.max(1, legacy.config.runMin),
    targetUnit: 'min',
    difficulty: 'normal',
    primaryAttributeCode: 'STR',
    secondaryAttributeCode: 'VIT',
  };

  const studyBlueprint: LegacyHabitBlueprint = {
    id: 'legacy-habit-study',
    name: 'Deep Study',
    description: `Migrated from legacy KHATA study pillar (Base target >= ${legacy.config.studyBaseMin}m).`,
    categoryId: 'cat-learning',
    trackingType: 'duration',
    targetValue: Math.max(1, legacy.config.studyBaseMin),
    targetUnit: 'min',
    difficulty: 'challenging',
    primaryAttributeCode: 'INT',
    secondaryAttributeCode: 'DIS',
  };

  const habitsToCreate = new Map<string, HabitRecord>();
  const completionsToCreate: HabitCompletionRecord[] = [];
  const xpTxsToCreate: XpTransactionRecord[] = [];
  const attrTxsToCreate: AttributeTransactionRecord[] = [];
  const eventsToCreate: ActivityEventRecord[] = [];
  const dailyRecordsToCreate: DailyRecord[] = [];

  const settings = (await db.settings.get('default')) as SettingsRecord | undefined;
  const qualifyingRule = settings?.qualifyingDayRule ?? 'at_least_one_completion';
  const qualifyingMinXp = settings?.qualifyingMinXp ?? 20;

  let restDayCount = 0;

  for (const dateKey of sortedDates) {
    const entry = legacy.days[dateKey];
    const ev = evals[dateKey];
    const filled = isLegacyEntryFilled(entry);
    if (!filled && !entry.isRest) continue;
    // Skip a single untouched Sunday auto-created blank rest entry if there are no other entries
    if (!filled && entry.isRest && sortedDates.length === 1) continue;

    let dayXp = 0;
    let dayHabitCount = 0;

    if (entry.isRest) {
      restDayCount++;
    }

    const ensureHabit = (bp: LegacyHabitBlueprint): HabitRecord => {
      const existing = habitsToCreate.get(bp.id);
      if (existing) return existing;
      const habit: HabitRecord = {
        id: bp.id,
        name: bp.name,
        description: bp.description,
        categoryId: bp.categoryId,
        trackingType: bp.trackingType,
        targetValue: bp.targetValue,
        targetUnit: bp.targetUnit,
        frequencyConfig: { type: 'daily' },
        difficulty: bp.difficulty,
        xpReward: DIFFICULTY_BASE_XP[bp.difficulty],
        primaryAttributeCode: bp.primaryAttributeCode,
        secondaryAttributeCode: bp.secondaryAttributeCode,
        status: 'active',
        startDate,
        endDate: null,
        legacySource: LEGACY_STORAGE_KEY,
        createdAt: now,
        updatedAt: now,
      };
      habitsToCreate.set(bp.id, habit);
      return habit;
    };

    const addMigratedCompletion = (
      bp: LegacyHabitBlueprint,
      pillarKey: string,
      value: number,
      unitSnapshot: string,
      note: string
    ) => {
      const habit = ensureHabit(bp);
      const compId = `legacy-comp-${pillarKey}-${dateKey}`;
      const xpTxId = `legacy-xp-${pillarKey}-${dateKey}`;
      const eventId = `legacy-evt-${pillarKey}-${dateKey}`;
      const xpAmount = habit.xpReward;

      const completion: HabitCompletionRecord = {
        id: compId,
        habitId: habit.id,
        habitNameSnapshot: habit.name,
        categoryIdSnapshot: habit.categoryId,
        primaryAttributeSnapshot: habit.primaryAttributeCode,
        secondaryAttributeSnapshot: habit.secondaryAttributeCode,
        xpAwardedSnapshot: xpAmount,
        occurredAt: null,
        exactTimeKnown: false,
        recordedAt: now,
        ascensionDayKey: dateKey,
        timezone,
        value,
        unitSnapshot,
        note,
        status: 'valid',
        reversedByEventId: null,
        xpTransactionId: xpTxId,
        legacyMetadata: {
          source: LEGACY_STORAGE_KEY,
          dateOnly: true,
          targetsSnapshot: entry.targetsSnapshot ?? null,
        },
      };

      const xpTx: XpTransactionRecord = {
        id: xpTxId,
        amount: xpAmount,
        reason: `Migrated completion: ${habit.name} (${dateKey})`,
        sourceType: 'legacy_migration',
        sourceId: compId,
        occurredAt: null,
        exactTimeKnown: false,
        recordedAt: now,
        ascensionDayKey: dateKey,
        reversalOfTransactionId: null,
        isReversal: false,
      };

      const attrTxs = createAttributeTxForLegacy(
        xpTx,
        habit.primaryAttributeCode,
        habit.secondaryAttributeCode
      );

      const event: ActivityEventRecord = {
        id: eventId,
        type: 'habit.completed',
        entityType: 'habit_completion',
        entityId: compId,
        occurredAt: null,
        exactTimeKnown: false,
        recordedAt: now,
        ascensionDayKey: dateKey,
        timezone,
        data: {
          habitId: habit.id,
          habitName: habit.name,
          value,
          unit: unitSnapshot,
          xpAwarded: xpAmount,
          migratedFrom: LEGACY_STORAGE_KEY,
          exactTimeKnown: false,
        },
        schemaVersion: EVENT_SCHEMA_VERSION,
      };

      completionsToCreate.push(completion);
      xpTxsToCreate.push(xpTx);
      attrTxsToCreate.push(...attrTxs);
      eventsToCreate.push(event);
      dayXp += xpAmount;
      dayHabitCount++;
    };

    if (!entry.isRest && filled) {
      if (ev.sleepPassed) {
        addMigratedCompletion(
          sleepBlueprint,
          'sleep',
          1,
          'check-in',
          `Legacy wake ${entry.wake}, nap ${entry.nap ?? 0}m`
        );
      }
      if (entry.run !== null && ev.runPassed) {
        addMigratedCompletion(
          runBlueprint,
          'run',
          entry.run,
          'min',
          `Legacy run ${entry.run}m (target >= ${ev.effectiveRunMin}m)`
        );
      }
      if (entry.study !== null && ev.studyPassed) {
        addMigratedCompletion(
          studyBlueprint,
          'study',
          entry.study,
          'min',
          `Legacy study ${entry.study}m (target >= ${ev.effectiveStudyTarget}m)`
        );
      }
    }

    const dailyRecord: DailyRecord = {
      id: `legacy-day-${dateKey}`,
      dayKey: dateKey,
      timezone,
      qualifiesForStreak: evaluateQualifyingDay(
        { xpEarned: dayXp, completedHabitCount: dayHabitCount, completedQuestCount: 0 },
        qualifyingRule,
        qualifyingMinXp
      ),
      xpEarned: dayXp,
      completedHabitCount: dayHabitCount,
      completedQuestCount: 0,
      isRestDay: entry.isRest,
      reflection: '',
      legacyMetadata: {
        source: LEGACY_STORAGE_KEY,
        rawEntry: entry,
        legacyEvaluation: ev,
      },
      createdAt: now,
      updatedAt: now,
    };

    dailyRecordsToCreate.push(dailyRecord);
  }

  const archive: MigrationArchiveRecord = {
    id: LEGACY_MIGRATION_ARCHIVE_ID,
    sourceKey: LEGACY_STORAGE_KEY,
    rawPayload: inspection.rawPayload,
    migratedAt: now,
    schemaVersion: 1,
    summary: {
      totalLegacyDays: sortedDates.length,
      migratedHabits: habitsToCreate.size,
      migratedCompletions: completionsToCreate.length,
      migratedRestDays: restDayCount,
      earliestDate: inspection.earliestMeaningfulDate,
    },
  };

  const migrationEvent: ActivityEventRecord = {
    id: 'legacy-evt-migration-complete',
    type: 'data.migrated',
    entityType: 'migration_archive',
    entityId: LEGACY_MIGRATION_ARCHIVE_ID,
    occurredAt: now,
    exactTimeKnown: true,
    recordedAt: now,
    ascensionDayKey: sortedDates[sortedDates.length - 1] ?? startDate,
    timezone,
    data: {
      sourceKey: LEGACY_STORAGE_KEY,
      migratedHabits: habitsToCreate.size,
      migratedCompletions: completionsToCreate.length,
      migratedDailyRecords: dailyRecordsToCreate.length,
      earliestDate: inspection.earliestMeaningfulDate,
    },
    schemaVersion: EVENT_SCHEMA_VERSION,
  };

  await db.transaction(
    'rw',
    [
      db.habits,
      db.habitCompletions,
      db.xpTransactions,
      db.attributeTransactions,
      db.activityEvents,
      db.dailyRecords,
      db.migrationArchives,
    ],
    async () => {
      // Idempotent guard inside the transaction
      const already = await db.migrationArchives.get(LEGACY_MIGRATION_ARCHIVE_ID);
      if (already) return;

      if (habitsToCreate.size > 0) {
        await db.habits.bulkPut(Array.from(habitsToCreate.values()));
      }
      if (completionsToCreate.length > 0) {
        await db.habitCompletions.bulkPut(completionsToCreate);
      }
      if (xpTxsToCreate.length > 0) {
        await db.xpTransactions.bulkPut(xpTxsToCreate);
      }
      if (attrTxsToCreate.length > 0) {
        await db.attributeTransactions.bulkPut(attrTxsToCreate);
      }
      if (eventsToCreate.length > 0) {
        await db.activityEvents.bulkPut(eventsToCreate);
      }
      for (const rec of dailyRecordsToCreate) {
        const existing = await db.dailyRecords.where('dayKey').equals(rec.dayKey).first();
        if (!existing) {
          await db.dailyRecords.put(rec);
        }
      }
      await db.migrationArchives.put(archive);
      await db.activityEvents.put(migrationEvent);
    }
  );

  return {
    status: 'migrated',
    migratedHabits: habitsToCreate.size,
    migratedCompletions: completionsToCreate.length,
    migratedDailyRecords: dailyRecordsToCreate.length,
    earliestDate: inspection.earliestMeaningfulDate,
    archiveId: LEGACY_MIGRATION_ARCHIVE_ID,
  };
}
