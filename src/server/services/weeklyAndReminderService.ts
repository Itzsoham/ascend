import {
  addCalendarDays,
  getCurrentAscensionDayKey,
  getWeekDateKeysMonToSun,
} from '@/domain/dates/ascendDates';
import {
  DEFAULT_DAY_BOUNDARY_TIME,
  DEFAULT_TIMEZONE,
  EVENT_SCHEMA_VERSION,
} from '@/domain/progression/progressionConfig';
import { computeOverallStreaks } from '@/domain/rules/streakRules';
import type {
  AttributeCode,
  NotificationEventRecord,
  ReminderEntityType,
  ReminderRecord,
  SettingsRecord,
  WeeklyReviewMode,
  WeeklyReviewRecord,
} from '@/domain/types';
import { generateUuid, nowIsoUtc } from '@/lib/utils';
import type { CloudDataStore, CloudTxContext } from '../db/txContext';
import { NotFoundError, ValidationError } from '../lib/errors';
import { executeIdempotent } from '../lib/idempotency';

function getSafeBoundary(settings?: SettingsRecord | null) {
  return {
    timezone: settings?.timezone ?? DEFAULT_TIMEZONE,
    dayBoundaryTime: settings?.dayBoundaryTime ?? DEFAULT_DAY_BOUNDARY_TIME,
  };
}

export async function calculateWeeklySnapshotInTx(
  tx: CloudTxContext,
  weekStartDayKey: string
): Promise<WeeklyReviewRecord['calculatedSnapshot']> {
  const weekDays = getWeekDateKeysMonToSun(weekStartDayKey);
  const weekStart = weekDays[0];
  const weekEnd = weekDays[6];
  const weekSet = new Set(weekDays);

  const [
    profile,
    categories,
    habitCompletions,
    questCompletions,
    xpTransactions,
    attrTransactions,
    dailyRecords,
    skillStages,
    dungeonCheckpoints,
  ] = await Promise.all([
    tx.getProfile(),
    tx.listCategories(),
    tx.listHabitCompletions(),
    tx.listQuestCompletions(),
    tx.listXpTransactions(),
    tx.listAttributeTransactions(),
    tx.listDailyRecords(),
    tx.listSkillStages(),
    tx.listDungeonCheckpoints(),
  ]);

  const catNameById = new Map(categories.map((c) => [c.id, c.name]));

  const validHabits = habitCompletions.filter(
    (c) => c.status === 'valid' && weekSet.has(c.ascensionDayKey)
  );
  const validQuests = questCompletions.filter(
    (c) => c.status === 'valid' && weekSet.has(c.ascensionDayKey)
  );

  const domainCounts = new Map<string, number>();
  for (const h of validHabits) {
    const label = catNameById.get(h.categoryIdSnapshot) ?? 'General';
    domainCounts.set(label, (domainCounts.get(label) ?? 0) + 1);
  }
  for (const q of validQuests) {
    const label = catNameById.get(q.categoryIdSnapshot) ?? 'General';
    domainCounts.set(label, (domainCounts.get(label) ?? 0) + 1);
  }

  const attrTotals = new Map<AttributeCode, number>();
  for (const txItem of attrTransactions) {
    if (weekSet.has(txItem.ascensionDayKey)) {
      attrTotals.set(
        txItem.attributeCode,
        (attrTotals.get(txItem.attributeCode) ?? 0) + txItem.amount
      );
    }
  }

  const xpEarned = xpTransactions
    .filter((t) => weekSet.has(t.ascensionDayKey))
    .reduce((sum, t) => sum + t.amount, 0);

  const weekDaily = dailyRecords.filter((d) => weekSet.has(d.dayKey));
  const activeDays = weekDaily.filter(
    (d) => d.completedHabitCount > 0 || d.completedQuestCount > 0
  ).length;
  const qualifyingDays = weekDaily.filter((d) => d.qualifiesForStreak).length;

  const settings = await tx.getSettings();
  const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
  const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);
  const streaks = computeOverallStreaks(dailyRecords, currentDayKey, profile?.journeyStartDate);

  const skillsAdvanced = skillStages.filter((s) => {
    if (!s.completedAt) return false;
    const dayKey = s.completedAt.slice(0, 10);
    return dayKey >= weekStart && dayKey <= weekEnd;
  }).length;

  const dungeonsProgressed = dungeonCheckpoints.filter((c) => {
    if (!c.completedAt) return false;
    const dayKey = c.completedAt.slice(0, 10);
    return dayKey >= weekStart && dayKey <= weekEnd;
  }).length;

  return {
    completedHabits: validHabits.length,
    completedQuests: validQuests.length,
    activeDays,
    qualifyingDays,
    xpEarned,
    currentStreak: streaks.currentStreak,
    longestStreak: streaks.longestStreak,
    byDomain: Array.from(domainCounts.entries())
      .map(([categoryName, count]) => ({ categoryName, count }))
      .sort((a, b) => b.count - a.count),
    byAttribute: Array.from(attrTotals.entries())
      .map(([code, points]) => ({ code, points }))
      .filter((a) => a.points !== 0)
      .sort((a, b) => b.points - a.points),
    skillsAdvanced,
    dungeonsProgressed,
  };
}

export async function saveWeeklyReviewCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  input: {
    weekStartDayKey: string;
    mode?: WeeklyReviewMode;
    wentWell: string;
    progressOverlooked: string;
    learned: string;
    difficulties: string;
    needsAttention: string;
    nextWeekFocus: string;
    status?: 'draft' | 'completed';
    expectedVersion?: number;
  }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      { actionId, operation: 'weekly_review.save', getResultReference: (r) => r.id },
      async () => {
        const now = nowIsoUtc();
        const settings = (await tx.getSettings()) ?? undefined;
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const weekDays = getWeekDateKeysMonToSun(input.weekStartDayKey);
        const normalizedStart = weekDays[0];
        const normalizedEnd = addCalendarDays(normalizedStart, 6);

        const existing = await tx.getWeeklyReviewByStartKey(normalizedStart);
        const profile = await tx.getProfile();
        const mode = input.mode ?? profile?.weeklyReviewMode ?? 'both';
        const calculatedSnapshot = await calculateWeeklySnapshotInTx(tx, normalizedStart);

        const saved = await tx.putWeeklyReview(
          {
            id: existing?.id ?? generateUuid(),
            weekStartDayKey: normalizedStart,
            weekEndDayKey: normalizedEnd,
            mode,
            calculatedSnapshot,
            wentWell: input.wentWell.trim(),
            progressOverlooked: input.progressOverlooked.trim(),
            learned: input.learned.trim(),
            difficulties: input.difficulties.trim(),
            needsAttention: input.needsAttention.trim(),
            nextWeekFocus: input.nextWeekFocus.trim(),
            status: input.status ?? 'completed',
            version: existing?.version ?? 1,
            createdAt: existing?.createdAt ?? now,
            updatedAt: now,
          },
          input.expectedVersion
        );

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'weekly_review.saved',
            entityType: 'weekly_review',
            entityId: saved.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: getCurrentAscensionDayKey(timezone, dayBoundaryTime),
            timezone,
            data: {
              weekStartDayKey: saved.weekStartDayKey,
              weekEndDayKey: saved.weekEndDayKey,
              status: saved.status,
              xpEarned: saved.calculatedSnapshot.xpEarned,
            },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        return saved;
      }
    )
  );
}

export async function createReminderCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  input: {
    entityType: ReminderEntityType;
    entityId?: string | null;
    title: string;
    enabled: boolean;
    time: string;
    timezone?: string;
    repeatConfig?: { days?: number[] };
  }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      { actionId, operation: 'reminder.create', getResultReference: (r) => r.id },
      async () => {
        const now = nowIsoUtc();
        const settings = await tx.getSettings();
        const timezone = input.timezone || settings?.timezone || DEFAULT_TIMEZONE;

        const created = await tx.putReminder({
          id: generateUuid(),
          entityType: input.entityType,
          entityId: input.entityId ?? null,
          title: input.title.trim(),
          enabled: input.enabled,
          time: input.time,
          timezone,
          repeatConfig: input.repeatConfig ?? {},
          lastTriggeredAt: null,
          version: 1,
          createdAt: now,
          updatedAt: now,
        });

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'reminder.created',
            entityType: 'reminder',
            entityId: created.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: getCurrentAscensionDayKey(
              timezone,
              settings?.dayBoundaryTime ?? DEFAULT_DAY_BOUNDARY_TIME
            ),
            timezone,
            data: { title: created.title, entityType: created.entityType, time: created.time },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        return created;
      }
    )
  );
}

export async function updateReminderCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  reminderId: string,
  patch: {
    title?: string;
    enabled?: boolean;
    time?: string;
    timezone?: string;
    repeatConfig?: { days?: number[] };
    expectedVersion?: number;
  }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      { actionId, operation: 'reminder.update', getResultReference: () => reminderId },
      async () => {
        const existing = await tx.getReminder(reminderId);
        if (!existing) throw new NotFoundError('Reminder not found.');
        const now = nowIsoUtc();

        const updated: ReminderRecord = await tx.putReminder(
          {
            ...existing,
            title: patch.title !== undefined ? patch.title.trim() : existing.title,
            enabled: patch.enabled !== undefined ? patch.enabled : existing.enabled,
            time: patch.time ?? existing.time,
            timezone: patch.timezone ?? existing.timezone,
            repeatConfig: patch.repeatConfig ?? existing.repeatConfig,
            updatedAt: now,
          },
          patch.expectedVersion
        );

        return updated;
      }
    )
  );
}

export async function deleteReminderCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  reminderId: string
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      { actionId, operation: 'reminder.delete', getResultReference: () => reminderId },
      async () => {
        const existing = await tx.getReminder(reminderId);
        if (!existing) throw new NotFoundError('Reminder not found.');
        await tx.deleteReminder(reminderId);
        return { deleted: true, id: reminderId };
      }
    )
  );
}

export async function recordNotificationEventCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  input: {
    reminderId: string;
    status: NotificationEventRecord['status'];
    scheduledAt?: string;
    errorMessage?: string | null;
  }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      { actionId, operation: 'reminder.event', getResultReference: (e) => e.id },
      async () => {
        const reminder = await tx.getReminder(input.reminderId);
        if (!reminder) throw new NotFoundError('Reminder not found.');
        if (!reminder.enabled && input.status === 'triggered') {
          throw new ValidationError('Reminder is disabled.');
        }

        // Prevent firing reminders for paused or archived habits/quests (Section 33)
        if (reminder.entityId && reminder.entityType === 'habit') {
          const habit = await tx.getHabit(reminder.entityId);
          if (habit && habit.status !== 'active') {
            throw new ValidationError(
              'Reminder skipped because the linked habit is paused or archived.'
            );
          }
        }
        if (reminder.entityId && reminder.entityType === 'quest') {
          const quest = await tx.getQuest(reminder.entityId);
          if (quest && quest.status !== 'active') {
            throw new ValidationError('Reminder skipped because the linked quest is not active.');
          }
        }

        const now = nowIsoUtc();
        const event: NotificationEventRecord = {
          id: generateUuid(),
          reminderId: reminder.id,
          scheduledAt: input.scheduledAt ?? now,
          triggeredAt: input.status === 'triggered' ? now : null,
          status: input.status,
          errorMessage: input.errorMessage ?? null,
        };
        await tx.insertNotificationEvents([event]);

        if (input.status === 'triggered') {
          await tx.putReminder({
            ...reminder,
            lastTriggeredAt: now,
            updatedAt: now,
          });
        }

        return event;
      }
    )
  );
}
