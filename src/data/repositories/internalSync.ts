import {
  DEFAULT_DAY_BOUNDARY_TIME,
  DEFAULT_QUALIFYING_MIN_XP,
  DEFAULT_TIMEZONE,
  EVENT_SCHEMA_VERSION,
} from '@/domain/progression/progressionConfig';
import {
  computeTotalXpFromLedger,
  deriveAllAttributesProgress,
  deriveLevelProgress,
} from '@/domain/progression/progression';
import { evaluateQualifyingDay } from '@/domain/rules/streakRules';
import type {
  ActivityEventRecord,
  AttributeCode,
  DailyRecord,
  LevelProgressState,
  RankTier,
  SettingsRecord,
} from '@/domain/types';
import { generateUuid, nowIsoUtc } from '@/lib/utils';
import type { AscendDatabase } from '../db/schema';
import { buildDefaultAttributes, buildDefaultSettings } from '../db/seed';

export async function getActiveSettings(db: AscendDatabase): Promise<SettingsRecord> {
  const found = await db.settings.get('default');
  if (found) return found;
  const fallback = buildDefaultSettings();
  await db.settings.put(fallback);
  return fallback;
}

export async function recomputeDailyRecordInTx(
  db: AscendDatabase,
  dayKey: string,
  settings: SettingsRecord,
  timestamp: string
): Promise<DailyRecord> {
  const [validHabits, validQuests, dayXpTxs, existingDaily] = await Promise.all([
    db.habitCompletions
      .where('ascensionDayKey')
      .equals(dayKey)
      .filter((c) => c.status === 'valid')
      .toArray(),
    db.questCompletions
      .where('ascensionDayKey')
      .equals(dayKey)
      .filter((c) => c.status === 'valid')
      .toArray(),
    db.xpTransactions.where('ascensionDayKey').equals(dayKey).toArray(),
    db.dailyRecords.where('dayKey').equals(dayKey).first(),
  ]);

  const completedHabitCount = validHabits.length;
  const completedQuestCount = validQuests.length;
  const xpEarned = dayXpTxs.reduce((sum, tx) => sum + tx.amount, 0);
  const qualifiesForStreak = evaluateQualifyingDay(
    { xpEarned, completedHabitCount, completedQuestCount },
    settings.qualifyingDayRule,
    settings.qualifyingMinXp ?? DEFAULT_QUALIFYING_MIN_XP
  );

  const nextRecord: DailyRecord = {
    id: existingDaily?.id ?? `day-${dayKey}`,
    dayKey,
    timezone: existingDaily?.timezone ?? settings.timezone ?? DEFAULT_TIMEZONE,
    qualifiesForStreak,
    xpEarned,
    completedHabitCount,
    completedQuestCount,
    isRestDay: existingDaily?.isRestDay ?? false,
    reflection: existingDaily?.reflection ?? '',
    legacyMetadata: existingDaily?.legacyMetadata ?? null,
    createdAt: existingDaily?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };

  await db.dailyRecords.put(nextRecord);
  return nextRecord;
}

export async function syncAttributesInTx(db: AscendDatabase, timestamp: string): Promise<void> {
  const [attrTxs, existingAttrs] = await Promise.all([
    db.attributeTransactions.toArray(),
    db.attributes.toArray(),
  ]);

  const derived = deriveAllAttributesProgress(attrTxs);
  const byCode = new Map(existingAttrs.map((a) => [a.code, a]));
  const defaults = buildDefaultAttributes(timestamp);
  const defaultByCode = new Map(defaults.map((a) => [a.code, a]));

  const updated = derived.map((state) => {
    const existing = byCode.get(state.code) ?? defaultByCode.get(state.code)!;
    return {
      ...existing,
      currentXp: state.totalPoints,
      currentLevel: state.level,
      updatedAt: timestamp,
    };
  });

  await db.attributes.bulkPut(updated);
}

export async function getTotalXpInTx(db: AscendDatabase): Promise<number> {
  const txs = await db.xpTransactions.toArray();
  return computeTotalXpFromLedger(txs);
}

export interface ProgressionTransitionResult {
  previousState: LevelProgressState;
  nextState: LevelProgressState;
  leveledUp: boolean;
  rankedUp: boolean;
  levelDecreased: boolean;
  rankDecreased: boolean;
}

export async function emitProgressionTransitionEventsInTx(
  db: AscendDatabase,
  params: {
    previousTotalXp: number;
    nextTotalXp: number;
    ascensionDayKey: string;
    timezone: string;
    occurredAt: string;
    causeType: 'award' | 'reversal';
    sourceEntityId: string;
  }
): Promise<ProgressionTransitionResult> {
  const previousState = deriveLevelProgress(params.previousTotalXp);
  const nextState = deriveLevelProgress(params.nextTotalXp);

  const leveledUp = nextState.level > previousState.level;
  const rankedUp = nextState.rank !== previousState.rank && nextState.level > previousState.level;
  const levelDecreased = nextState.level < previousState.level;
  const rankDecreased =
    nextState.rank !== previousState.rank && nextState.level < previousState.level;

  const events: ActivityEventRecord[] = [];
  if (leveledUp) {
    events.push({
      id: generateUuid(),
      type: 'level.up',
      entityType: 'progression',
      entityId: params.sourceEntityId,
      occurredAt: params.occurredAt,
      exactTimeKnown: true,
      recordedAt: params.occurredAt,
      ascensionDayKey: params.ascensionDayKey,
      timezone: params.timezone,
      data: {
        fromLevel: previousState.level,
        toLevel: nextState.level,
        totalXp: nextState.totalXp,
      },
      schemaVersion: EVENT_SCHEMA_VERSION,
    });
  }

  if (rankedUp) {
    events.push({
      id: generateUuid(),
      type: 'rank.up',
      entityType: 'progression',
      entityId: params.sourceEntityId,
      occurredAt: params.occurredAt,
      exactTimeKnown: true,
      recordedAt: params.occurredAt,
      ascensionDayKey: params.ascensionDayKey,
      timezone: params.timezone,
      data: {
        fromRank: previousState.rank,
        toRank: nextState.rank,
        level: nextState.level,
      },
      schemaVersion: EVENT_SCHEMA_VERSION,
    });
  }

  if (
    params.causeType === 'reversal' &&
    (levelDecreased || rankDecreased || params.nextTotalXp < params.previousTotalXp)
  ) {
    events.push({
      id: generateUuid(),
      type: 'progression.corrected',
      entityType: 'progression',
      entityId: params.sourceEntityId,
      occurredAt: params.occurredAt,
      exactTimeKnown: true,
      recordedAt: params.occurredAt,
      ascensionDayKey: params.ascensionDayKey,
      timezone: params.timezone,
      data: {
        previousTotalXp: params.previousTotalXp,
        nextTotalXp: params.nextTotalXp,
        fromLevel: previousState.level,
        toLevel: nextState.level,
        fromRank: previousState.rank,
        toRank: nextState.rank,
        levelDecreased,
        rankDecreased,
      },
      schemaVersion: EVENT_SCHEMA_VERSION,
    });
  }

  if (events.length > 0) {
    await db.activityEvents.bulkPut(events);
  }

  return {
    previousState,
    nextState,
    leveledUp,
    rankedUp,
    levelDecreased,
    rankDecreased,
  };
}

export function buildAttributeSummaryLabel(
  primary: AttributeCode,
  secondary?: AttributeCode | null
): string {
  return secondary && secondary !== primary ? `${primary} + ${secondary}` : primary;
}

export interface ProgressionFeedbackPayload {
  xpDelta: number;
  leveledUp: boolean;
  rankedUp: boolean;
  newLevel: number;
  newRank: RankTier;
  previousLevel: number;
  previousRank: RankTier;
  levelDecreased: boolean;
  rankDecreased: boolean;
}

export function getSafeBoundary(settings?: SettingsRecord | null): {
  timezone: string;
  dayBoundaryTime: string;
} {
  return {
    timezone: settings?.timezone ?? DEFAULT_TIMEZONE,
    dayBoundaryTime: settings?.dayBoundaryTime ?? DEFAULT_DAY_BOUNDARY_TIME,
  };
}

export { nowIsoUtc };
