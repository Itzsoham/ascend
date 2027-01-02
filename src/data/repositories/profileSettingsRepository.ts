import { getCurrentAscensionDayKey } from '@/domain/dates/ascendDates';
import { EVENT_SCHEMA_VERSION } from '@/domain/progression/progressionConfig';
import type {
  AccountabilityMode,
  ActivityEventRecord,
  ActivityManagementMode,
  CategoryRecord,
  DailyRecord,
  DailyReviewRecord,
  QualifyingDayRule,
  SettingsRecord,
  ThemePreference,
  WeeklyReviewMode,
} from '@/domain/types';
import { generateUuid, nowIsoUtc } from '@/lib/utils';
import type { AscendDatabase } from '../db/schema';
import { ensureBaseDefaults } from '../db/seed';
import { getActiveSettings, getSafeBoundary } from './internalSync';

export interface UpdateProfileSettingsInput {
  displayName: string;
  avatarAccent?: string;
  timezone: string;
  dayBoundaryTime: string;
  qualifyingDayRule: QualifyingDayRule;
  qualifyingMinXp: number;
  theme: ThemePreference;
  soundEnabled: boolean;
  activityManagementMode?: ActivityManagementMode;
  accountabilityMode?: AccountabilityMode;
  weeklyReviewMode?: WeeklyReviewMode;
  focusDomains?: string[];
}

export interface SettingsUpdateOutcome {
  boundaryOrTimezoneChanged: boolean;
  settings: SettingsRecord;
}

export async function updateProfileAndSettings(
  db: AscendDatabase,
  input: UpdateProfileSettingsInput
): Promise<SettingsUpdateOutcome> {
  const now = nowIsoUtc();

  return db.transaction('rw', [db.profiles, db.settings, db.activityEvents], async () => {
    const profile = await db.profiles.toCollection().first();
    const prevSettings = await getActiveSettings(db);

    const boundaryOrTimezoneChanged =
      prevSettings.timezone !== input.timezone ||
      prevSettings.dayBoundaryTime !== input.dayBoundaryTime;

    if (profile) {
      await db.profiles.put({
        ...profile,
        displayName: input.displayName.trim(),
        avatarAccent: input.avatarAccent ?? profile.avatarAccent,
        timezone: input.timezone,
        activityManagementMode: input.activityManagementMode ?? profile.activityManagementMode,
        accountabilityMode: input.accountabilityMode ?? profile.accountabilityMode,
        weeklyReviewMode: input.weeklyReviewMode ?? profile.weeklyReviewMode,
        focusDomains: input.focusDomains ?? profile.focusDomains,
        updatedAt: now,
      });
    }

    const nextSettings: SettingsRecord = {
      ...prevSettings,
      timezone: input.timezone,
      dayBoundaryTime: input.dayBoundaryTime,
      qualifyingDayRule: input.qualifyingDayRule,
      qualifyingMinXp: Math.max(1, Math.round(input.qualifyingMinXp)),
      theme: input.theme,
      soundEnabled: input.soundEnabled,
      updatedAt: now,
    };
    await db.settings.put(nextSettings);

    const currentDayKey = getCurrentAscensionDayKey(
      nextSettings.timezone,
      nextSettings.dayBoundaryTime,
      new Date(now)
    );

    // Log significant configuration changes (timezone, boundary, qualifying rule)
    if (
      boundaryOrTimezoneChanged ||
      prevSettings.qualifyingDayRule !== nextSettings.qualifyingDayRule ||
      prevSettings.qualifyingMinXp !== nextSettings.qualifyingMinXp
    ) {
      const event: ActivityEventRecord = {
        id: generateUuid(),
        type: 'settings.updated',
        entityType: 'settings',
        entityId: 'default',
        occurredAt: now,
        exactTimeKnown: true,
        recordedAt: now,
        ascensionDayKey: currentDayKey,
        timezone: nextSettings.timezone,
        data: {
          previousTimezone: prevSettings.timezone,
          newTimezone: nextSettings.timezone,
          previousDayBoundaryTime: prevSettings.dayBoundaryTime,
          newDayBoundaryTime: nextSettings.dayBoundaryTime,
          previousQualifyingRule: prevSettings.qualifyingDayRule,
          newQualifyingRule: nextSettings.qualifyingDayRule,
          historicalRecordsPreserved: true,
        },
        schemaVersion: EVENT_SCHEMA_VERSION,
      };
      await db.activityEvents.put(event);
    }

    return {
      boundaryOrTimezoneChanged,
      settings: nextSettings,
    };
  });
}

export async function createCategory(
  db: AscendDatabase,
  input: { name: string; color: string }
): Promise<CategoryRecord> {
  const now = nowIsoUtc();
  const settings = await getActiveSettings(db);
  const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
  const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

  const existing = await db.categories.toArray();
  const maxOrder = existing.reduce((m, c) => Math.max(m, c.sortOrder), 0);

  const cat: CategoryRecord = {
    id: generateUuid(),
    name: input.name.trim(),
    color: input.color,
    isDefault: false,
    status: 'active',
    sortOrder: maxOrder + 1,
    createdAt: now,
    updatedAt: now,
  };

  await db.transaction('rw', [db.categories, db.activityEvents], async () => {
    await db.categories.put(cat);
    await db.activityEvents.put({
      id: generateUuid(),
      type: 'category.created',
      entityType: 'category',
      entityId: cat.id,
      occurredAt: now,
      exactTimeKnown: true,
      recordedAt: now,
      ascensionDayKey: currentDayKey,
      timezone,
      data: { name: cat.name, color: cat.color },
      schemaVersion: EVENT_SCHEMA_VERSION,
    });
  });

  return cat;
}

export async function updateCategory(
  db: AscendDatabase,
  categoryId: string,
  patch: { name?: string; color?: string; status?: 'active' | 'archived' }
): Promise<CategoryRecord> {
  const existing = await db.categories.get(categoryId);
  if (!existing) throw new Error('Category not found.');

  const now = nowIsoUtc();
  const settings = await getActiveSettings(db);
  const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
  const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

  const updated: CategoryRecord = {
    ...existing,
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    color: patch.color ?? existing.color,
    status: patch.status ?? existing.status,
    updatedAt: now,
  };

  await db.transaction('rw', [db.categories, db.activityEvents], async () => {
    await db.categories.put(updated);
    await db.activityEvents.put({
      id: generateUuid(),
      type: 'category.updated',
      entityType: 'category',
      entityId: categoryId,
      occurredAt: now,
      exactTimeKnown: true,
      recordedAt: now,
      ascensionDayKey: currentDayKey,
      timezone,
      data: {
        previousName: existing.name,
        newName: updated.name,
        status: updated.status,
      },
      schemaVersion: EVENT_SCHEMA_VERSION,
    });
  });

  return updated;
}

export async function toggleRestDay(db: AscendDatabase, dayKey: string): Promise<DailyRecord> {
  const now = nowIsoUtc();
  const settings = await getActiveSettings(db);
  const { timezone } = getSafeBoundary(settings);

  return db.transaction('rw', [db.dailyRecords, db.activityEvents], async () => {
    const existing = await db.dailyRecords.where('dayKey').equals(dayKey).first();
    const nextIsRest = !(existing?.isRestDay ?? false);

    const record: DailyRecord = {
      id: existing?.id ?? `day-${dayKey}`,
      dayKey,
      timezone: existing?.timezone ?? timezone,
      qualifiesForStreak: existing?.qualifiesForStreak ?? false,
      xpEarned: existing?.xpEarned ?? 0,
      completedHabitCount: existing?.completedHabitCount ?? 0,
      completedQuestCount: existing?.completedQuestCount ?? 0,
      isRestDay: nextIsRest,
      reflection: existing?.reflection ?? '',
      legacyMetadata: existing?.legacyMetadata ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await db.dailyRecords.put(record);
    await db.activityEvents.put({
      id: generateUuid(),
      type: 'daily.rest_toggled',
      entityType: 'daily_record',
      entityId: record.id,
      occurredAt: now,
      exactTimeKnown: true,
      recordedAt: now,
      ascensionDayKey: dayKey,
      timezone,
      data: {
        dayKey,
        isRestDay: nextIsRest,
      },
      schemaVersion: EVENT_SCHEMA_VERSION,
    });

    return record;
  });
}

export interface SaveDailyReviewInput {
  dayKey: string;
  completedSummary: string;
  wentWell: string;
  learned: string;
  needsAttention: string;
  tomorrowFocus: string;
  mood: string;
  energy: string;
}

export async function saveDailyReview(
  db: AscendDatabase,
  input: SaveDailyReviewInput
): Promise<DailyReviewRecord> {
  const now = nowIsoUtc();
  const settings = await getActiveSettings(db);
  const { timezone } = getSafeBoundary(settings);

  return db.transaction('rw', [db.dailyReviews, db.dailyRecords, db.activityEvents], async () => {
    const existingReview = await db.dailyReviews.where('dayKey').equals(input.dayKey).first();
    const review: DailyReviewRecord = {
      id: existingReview?.id ?? generateUuid(),
      dayKey: input.dayKey,
      completedSummary: input.completedSummary.trim(),
      wentWell: input.wentWell.trim(),
      learned: input.learned.trim(),
      needsAttention: input.needsAttention.trim(),
      tomorrowFocus: input.tomorrowFocus.trim(),
      mood: input.mood.trim(),
      energy: input.energy.trim(),
      createdAt: existingReview?.createdAt ?? now,
      updatedAt: now,
    };
    await db.dailyReviews.put(review);

    // Update reflection summary on dailyRecord without fabricating qualifying status or XP
    const existingDaily = await db.dailyRecords.where('dayKey').equals(input.dayKey).first();
    const summaryLine =
      review.wentWell || review.learned || review.tomorrowFocus || review.completedSummary;
    const nextDaily: DailyRecord = {
      id: existingDaily?.id ?? `day-${input.dayKey}`,
      dayKey: input.dayKey,
      timezone: existingDaily?.timezone ?? timezone,
      qualifiesForStreak: existingDaily?.qualifiesForStreak ?? false,
      xpEarned: existingDaily?.xpEarned ?? 0,
      completedHabitCount: existingDaily?.completedHabitCount ?? 0,
      completedQuestCount: existingDaily?.completedQuestCount ?? 0,
      isRestDay: existingDaily?.isRestDay ?? false,
      reflection: summaryLine,
      legacyMetadata: existingDaily?.legacyMetadata ?? null,
      createdAt: existingDaily?.createdAt ?? now,
      updatedAt: now,
    };
    await db.dailyRecords.put(nextDaily);

    await db.activityEvents.put({
      id: generateUuid(),
      type: 'daily_review.saved',
      entityType: 'daily_review',
      entityId: review.id,
      occurredAt: now,
      exactTimeKnown: true,
      recordedAt: now,
      ascensionDayKey: input.dayKey,
      timezone,
      data: {
        dayKey: input.dayKey,
        mood: review.mood || null,
        energy: review.energy || null,
        updatedExisting: Boolean(existingReview),
      },
      schemaVersion: EVENT_SCHEMA_VERSION,
    });

    return review;
  });
}

export async function resetAllApplicationData(db: AscendDatabase): Promise<void> {
  const allTables = [
    db.profiles,
    db.settings,
    db.categories,
    db.attributes,
    db.habits,
    db.habitCompletions,
    db.quests,
    db.questChecklistItems,
    db.questDailyChecklistProgress,
    db.questCompletions,
    db.questGroups,
    db.questGroupItems,
    db.questGroupBonusAwards,
    db.xpTransactions,
    db.attributeTransactions,
    db.activityEvents,
    db.dailyRecords,
    db.dailyReviews,
    db.migrationArchives,
  ];

  await db.transaction('rw', allTables, async () => {
    await Promise.all(allTables.map((t) => t.clear()));
  });

  await ensureBaseDefaults(db);
}
