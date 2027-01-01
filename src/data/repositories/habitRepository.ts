import { getCurrentAscensionDayKey } from '@/domain/dates/ascendDates';
import {
  computeAttributePointsAllocation,
  getDefaultXpForDifficulty,
} from '@/domain/progression/progression';
import { EVENT_SCHEMA_VERSION } from '@/domain/progression/progressionConfig';
import { validateHabitCompletion } from '@/domain/rules/habitRules';
import type {
  ActivityEventRecord,
  AttributeCode,
  AttributeTransactionRecord,
  Difficulty,
  EntityStatus,
  HabitCompletionRecord,
  HabitFrequencyConfig,
  HabitRecord,
  HabitTrackingType,
  XpTransactionRecord,
} from '@/domain/types';
import { generateUuid, nowIsoUtc } from '@/lib/utils';
import type { AscendDatabase } from '../db/schema';
import {
  emitProgressionTransitionEventsInTx,
  getActiveSettings,
  getSafeBoundary,
  getTotalXpInTx,
  recomputeDailyRecordInTx,
  syncAttributesInTx,
  type ProgressionFeedbackPayload,
} from './internalSync';

export interface CreateHabitInput {
  name: string;
  description: string;
  categoryId: string;
  trackingType: HabitTrackingType;
  targetValue: number;
  targetUnit: string;
  frequencyConfig: HabitFrequencyConfig;
  difficulty: Difficulty;
  primaryAttributeCode: AttributeCode;
  secondaryAttributeCode?: AttributeCode | null;
  startDate: string;
  endDate?: string | null;
}

export async function createHabit(
  db: AscendDatabase,
  input: CreateHabitInput
): Promise<HabitRecord> {
  const now = nowIsoUtc();
  const settings = await getActiveSettings(db);
  const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
  const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

  const habit: HabitRecord = {
    id: generateUuid(),
    name: input.name.trim(),
    description: input.description.trim(),
    categoryId: input.categoryId,
    trackingType: input.trackingType,
    targetValue: input.trackingType === 'binary' ? 1 : input.targetValue,
    targetUnit: input.trackingType === 'binary' ? 'check-in' : input.targetUnit.trim() || 'units',
    frequencyConfig: input.frequencyConfig,
    difficulty: input.difficulty,
    xpReward: getDefaultXpForDifficulty(input.difficulty),
    primaryAttributeCode: input.primaryAttributeCode,
    secondaryAttributeCode:
      input.secondaryAttributeCode && input.secondaryAttributeCode !== input.primaryAttributeCode
        ? input.secondaryAttributeCode
        : null,
    status: 'active',
    startDate: input.startDate,
    endDate: input.endDate && input.endDate.trim() !== '' ? input.endDate.trim() : null,
    legacySource: null,
    createdAt: now,
    updatedAt: now,
  };

  const event: ActivityEventRecord = {
    id: generateUuid(),
    type: 'habit.created',
    entityType: 'habit',
    entityId: habit.id,
    occurredAt: now,
    exactTimeKnown: true,
    recordedAt: now,
    ascensionDayKey: currentDayKey,
    timezone,
    data: {
      name: habit.name,
      difficulty: habit.difficulty,
      xpReward: habit.xpReward,
      trackingType: habit.trackingType,
      frequencyType: habit.frequencyConfig.type,
      primaryAttributeCode: habit.primaryAttributeCode,
      secondaryAttributeCode: habit.secondaryAttributeCode,
    },
    schemaVersion: EVENT_SCHEMA_VERSION,
  };

  await db.transaction('rw', [db.habits, db.activityEvents], async () => {
    await db.habits.put(habit);
    await db.activityEvents.put(event);
  });

  return habit;
}

export async function updateHabit(
  db: AscendDatabase,
  habitId: string,
  input: CreateHabitInput
): Promise<HabitRecord> {
  const existing = await db.habits.get(habitId);
  if (!existing) {
    throw new Error('Habit not found.');
  }

  const now = nowIsoUtc();
  const updated: HabitRecord = {
    ...existing,
    name: input.name.trim(),
    description: input.description.trim(),
    categoryId: input.categoryId,
    trackingType: input.trackingType,
    targetValue: input.trackingType === 'binary' ? 1 : input.targetValue,
    targetUnit: input.trackingType === 'binary' ? 'check-in' : input.targetUnit.trim() || 'units',
    frequencyConfig: input.frequencyConfig,
    difficulty: input.difficulty,
    xpReward: getDefaultXpForDifficulty(input.difficulty),
    primaryAttributeCode: input.primaryAttributeCode,
    secondaryAttributeCode:
      input.secondaryAttributeCode && input.secondaryAttributeCode !== input.primaryAttributeCode
        ? input.secondaryAttributeCode
        : null,
    startDate: input.startDate,
    endDate: input.endDate && input.endDate.trim() !== '' ? input.endDate.trim() : null,
    updatedAt: now,
  };

  // Editing definition does NOT mutate historical habitCompletions or xpTransactions
  await db.habits.put(updated);
  return updated;
}

export async function changeHabitStatus(
  db: AscendDatabase,
  habitId: string,
  nextStatus: EntityStatus
): Promise<HabitRecord> {
  const existing = await db.habits.get(habitId);
  if (!existing) {
    throw new Error('Habit not found.');
  }
  if (existing.status === nextStatus) return existing;

  const now = nowIsoUtc();
  const settings = await getActiveSettings(db);
  const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
  const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

  const updated: HabitRecord = {
    ...existing,
    status: nextStatus,
    updatedAt: now,
  };

  const event: ActivityEventRecord = {
    id: generateUuid(),
    type: 'habit.status_changed',
    entityType: 'habit',
    entityId: habitId,
    occurredAt: now,
    exactTimeKnown: true,
    recordedAt: now,
    ascensionDayKey: currentDayKey,
    timezone,
    data: {
      name: existing.name,
      fromStatus: existing.status,
      toStatus: nextStatus,
    },
    schemaVersion: EVENT_SCHEMA_VERSION,
  };

  await db.transaction('rw', [db.habits, db.activityEvents], async () => {
    await db.habits.put(updated);
    await db.activityEvents.put(event);
  });

  return updated;
}

export interface CompleteHabitParams {
  habitId: string;
  dayKey?: string;
  value?: number;
  note?: string;
  occurredAt?: string;
}

export interface CompleteHabitResult {
  completion: HabitCompletionRecord;
  progression: ProgressionFeedbackPayload;
}

export async function completeHabit(
  db: AscendDatabase,
  params: CompleteHabitParams
): Promise<CompleteHabitResult> {
  const settings = await getActiveSettings(db);
  const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
  const occurredAt = params.occurredAt ?? nowIsoUtc();
  const recordedAt = nowIsoUtc();
  const ascensionDayKey =
    params.dayKey ?? getCurrentAscensionDayKey(timezone, dayBoundaryTime, new Date(occurredAt));

  return db.transaction(
    'rw',
    [
      db.habits,
      db.habitCompletions,
      db.questCompletions,
      db.xpTransactions,
      db.attributeTransactions,
      db.attributes,
      db.activityEvents,
      db.dailyRecords,
    ],
    async () => {
      const habit = await db.habits.get(params.habitId);
      if (!habit) {
        throw new Error('Habit not found.');
      }

      const existingCompletions = await db.habitCompletions
        .where('habitId')
        .equals(habit.id)
        .toArray();

      const validation = validateHabitCompletion(
        habit,
        existingCompletions,
        ascensionDayKey,
        params.value
      );
      if (!validation.ok) {
        throw new Error(validation.reason || 'Cannot complete habit.');
      }

      const previousTotalXp = await getTotalXpInTx(db);
      const completionId = generateUuid();
      const xpTxId = generateUuid();
      const xpAmount = habit.xpReward;

      const completion: HabitCompletionRecord = {
        id: completionId,
        habitId: habit.id,
        habitNameSnapshot: habit.name,
        categoryIdSnapshot: habit.categoryId,
        primaryAttributeSnapshot: habit.primaryAttributeCode,
        secondaryAttributeSnapshot: habit.secondaryAttributeCode,
        xpAwardedSnapshot: xpAmount,
        occurredAt,
        exactTimeKnown: true,
        recordedAt,
        ascensionDayKey,
        timezone,
        value: validation.normalizedValue,
        unitSnapshot: habit.targetUnit,
        note: (params.note ?? '').trim(),
        status: 'valid',
        reversedByEventId: null,
        xpTransactionId: xpTxId,
        legacyMetadata: null,
      };

      const xpTx: XpTransactionRecord = {
        id: xpTxId,
        amount: xpAmount,
        reason: `Completed habit: ${habit.name}`,
        sourceType: 'habit_completion',
        sourceId: completionId,
        occurredAt,
        exactTimeKnown: true,
        recordedAt,
        ascensionDayKey,
        reversalOfTransactionId: null,
        isReversal: false,
      };

      const attrAllocations = computeAttributePointsAllocation(
        xpAmount,
        habit.primaryAttributeCode,
        habit.secondaryAttributeCode
      );
      const attrTxs: AttributeTransactionRecord[] = attrAllocations.map((alloc) => ({
        id: generateUuid(),
        attributeCode: alloc.code,
        amount: alloc.amount,
        reason: `Habit completion: ${habit.name}`,
        sourceType: 'habit_completion',
        sourceId: completionId,
        xpTransactionId: xpTxId,
        occurredAt,
        exactTimeKnown: true,
        recordedAt,
        ascensionDayKey,
        reversalOfTransactionId: null,
        isReversal: false,
      }));

      const completionEvent: ActivityEventRecord = {
        id: generateUuid(),
        type: 'habit.completed',
        entityType: 'habit_completion',
        entityId: completionId,
        occurredAt,
        exactTimeKnown: true,
        recordedAt,
        ascensionDayKey,
        timezone,
        data: {
          habitId: habit.id,
          habitName: habit.name,
          value: completion.value,
          unit: completion.unitSnapshot,
          xpAwarded: xpAmount,
          attributes: attrAllocations,
          note: completion.note || null,
        },
        schemaVersion: EVENT_SCHEMA_VERSION,
      };

      const xpEvent: ActivityEventRecord = {
        id: generateUuid(),
        type: 'xp.awarded',
        entityType: 'xp_transaction',
        entityId: xpTxId,
        occurredAt,
        exactTimeKnown: true,
        recordedAt,
        ascensionDayKey,
        timezone,
        data: {
          amount: xpAmount,
          reason: xpTx.reason,
          sourceType: xpTx.sourceType,
          sourceId: completionId,
        },
        schemaVersion: EVENT_SCHEMA_VERSION,
      };

      await db.habitCompletions.put(completion);
      await db.xpTransactions.put(xpTx);
      if (attrTxs.length > 0) {
        await db.attributeTransactions.bulkPut(attrTxs);
      }
      await db.activityEvents.bulkPut([completionEvent, xpEvent]);
      await recomputeDailyRecordInTx(db, ascensionDayKey, settings, recordedAt);
      await syncAttributesInTx(db, recordedAt);

      const nextTotalXp = previousTotalXp + xpAmount;
      const transition = await emitProgressionTransitionEventsInTx(db, {
        previousTotalXp,
        nextTotalXp,
        ascensionDayKey,
        timezone,
        occurredAt: recordedAt,
        causeType: 'award',
        sourceEntityId: completionId,
      });

      return {
        completion,
        progression: {
          xpDelta: xpAmount,
          leveledUp: transition.leveledUp,
          rankedUp: transition.rankedUp,
          newLevel: transition.nextState.level,
          newRank: transition.nextState.rank,
          previousLevel: transition.previousState.level,
          previousRank: transition.previousState.rank,
          levelDecreased: false,
          rankDecreased: false,
        },
      };
    }
  );
}

export interface ReversalResult {
  progression: ProgressionFeedbackPayload;
  reversedAmount: number;
  correctedDayKey: string;
}

export async function reverseHabitCompletion(
  db: AscendDatabase,
  completionId: string,
  reasonNote?: string
): Promise<ReversalResult> {
  const settings = await getActiveSettings(db);
  const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
  const now = nowIsoUtc();
  const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime, new Date(now));

  return db.transaction(
    'rw',
    [
      db.habitCompletions,
      db.questCompletions,
      db.xpTransactions,
      db.attributeTransactions,
      db.attributes,
      db.activityEvents,
      db.dailyRecords,
    ],
    async () => {
      const completion = await db.habitCompletions.get(completionId);
      if (!completion) {
        throw new Error('Habit completion record not found.');
      }
      if (completion.status === 'reversed') {
        throw new Error('This completion has already been reversed.');
      }

      const originalXpTx = await db.xpTransactions.get(completion.xpTransactionId);
      if (!originalXpTx) {
        throw new Error('Original XP transaction missing.');
      }

      const existingReversal = await db.xpTransactions
        .where('reversalOfTransactionId')
        .equals(originalXpTx.id)
        .first();
      if (existingReversal) {
        throw new Error('A reversal transaction already exists for this completion.');
      }

      const previousTotalXp = await getTotalXpInTx(db);
      const reversalEventId = generateUuid();
      const reversalXpTxId = generateUuid();
      const reversalAmount = -Math.abs(originalXpTx.amount);

      const reversalXpTx: XpTransactionRecord = {
        id: reversalXpTxId,
        amount: reversalAmount,
        reason: `Reversal of habit completion: ${completion.habitNameSnapshot}`,
        sourceType: 'reversal',
        sourceId: completion.id,
        occurredAt: now,
        exactTimeKnown: true,
        recordedAt: now,
        ascensionDayKey: completion.ascensionDayKey,
        reversalOfTransactionId: originalXpTx.id,
        isReversal: true,
      };

      const origAttrTxs = await db.attributeTransactions
        .where('xpTransactionId')
        .equals(originalXpTx.id)
        .toArray();
      const reversalAttrTxs: AttributeTransactionRecord[] = origAttrTxs.map((tx) => ({
        id: generateUuid(),
        attributeCode: tx.attributeCode,
        amount: -Math.abs(tx.amount),
        reason: `Reversal: ${tx.reason}`,
        sourceType: 'reversal',
        sourceId: completion.id,
        xpTransactionId: reversalXpTxId,
        occurredAt: now,
        exactTimeKnown: true,
        recordedAt: now,
        ascensionDayKey: completion.ascensionDayKey,
        reversalOfTransactionId: tx.id,
        isReversal: true,
      }));

      const reversalEvent: ActivityEventRecord = {
        id: reversalEventId,
        type: 'habit.completion_reversed',
        entityType: 'habit_completion',
        entityId: completion.id,
        occurredAt: now,
        exactTimeKnown: true,
        recordedAt: now,
        ascensionDayKey: currentDayKey,
        timezone,
        data: {
          habitId: completion.habitId,
          habitName: completion.habitNameSnapshot,
          correctedDayKey: completion.ascensionDayKey,
          reversedXp: Math.abs(reversalAmount),
          reasonNote: reasonNote?.trim() || 'User corrected completion',
          originalXpTransactionId: originalXpTx.id,
        },
        schemaVersion: EVENT_SCHEMA_VERSION,
      };

      const xpReversedEvent: ActivityEventRecord = {
        id: generateUuid(),
        type: 'xp.reversed',
        entityType: 'xp_transaction',
        entityId: reversalXpTxId,
        occurredAt: now,
        exactTimeKnown: true,
        recordedAt: now,
        ascensionDayKey: currentDayKey,
        timezone,
        data: {
          amount: reversalAmount,
          reversalOfTransactionId: originalXpTx.id,
          correctedDayKey: completion.ascensionDayKey,
        },
        schemaVersion: EVENT_SCHEMA_VERSION,
      };

      await db.habitCompletions.put({
        ...completion,
        status: 'reversed',
        reversedByEventId: reversalEventId,
      });
      await db.xpTransactions.put(reversalXpTx);
      if (reversalAttrTxs.length > 0) {
        await db.attributeTransactions.bulkPut(reversalAttrTxs);
      }
      await db.activityEvents.bulkPut([reversalEvent, xpReversedEvent]);
      await recomputeDailyRecordInTx(db, completion.ascensionDayKey, settings, now);
      await syncAttributesInTx(db, now);

      const nextTotalXp = previousTotalXp + reversalAmount;
      const transition = await emitProgressionTransitionEventsInTx(db, {
        previousTotalXp,
        nextTotalXp,
        ascensionDayKey: currentDayKey,
        timezone,
        occurredAt: now,
        causeType: 'reversal',
        sourceEntityId: completion.id,
      });

      return {
        reversedAmount: Math.abs(reversalAmount),
        correctedDayKey: completion.ascensionDayKey,
        progression: {
          xpDelta: reversalAmount,
          leveledUp: false,
          rankedUp: false,
          newLevel: transition.nextState.level,
          newRank: transition.nextState.rank,
          previousLevel: transition.previousState.level,
          previousRank: transition.previousState.rank,
          levelDecreased: transition.levelDecreased,
          rankDecreased: transition.rankDecreased,
        },
      };
    }
  );
}
