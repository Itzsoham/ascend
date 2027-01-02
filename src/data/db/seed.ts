import {
  APP_VERSION,
  ATTRIBUTE_DEFINITIONS,
  DEFAULT_CATEGORIES,
  DEFAULT_DAY_BOUNDARY_TIME,
  DEFAULT_QUALIFYING_MIN_XP,
  DEFAULT_TIMEZONE,
  EVENT_SCHEMA_VERSION,
} from '@/domain/progression/progressionConfig';
import { getCurrentAscensionDayKey } from '@/domain/dates/ascendDates';
import type {
  AccountabilityMode,
  ActivityEventRecord,
  ActivityManagementMode,
  AttributeRecord,
  CategoryRecord,
  ProfileRecord,
  SettingsRecord,
  ThemePreference,
  WeeklyReviewMode,
} from '@/domain/types';
import { generateUuid, nowIsoUtc } from '@/lib/utils';
import type { AscendDatabase } from './schema';

export function buildDefaultCategories(timestamp: string): CategoryRecord[] {
  return DEFAULT_CATEGORIES.map((seed) => ({
    id: seed.id,
    name: seed.name,
    color: seed.color,
    isDefault: true,
    status: 'active',
    sortOrder: seed.sortOrder,
    createdAt: timestamp,
    updatedAt: timestamp,
  }));
}

export function buildDefaultAttributes(timestamp: string): AttributeRecord[] {
  return ATTRIBUTE_DEFINITIONS.map((def) => ({
    id: `attr-${def.code.toLowerCase()}`,
    code: def.code,
    name: def.name,
    description: def.description,
    currentXp: 0,
    currentLevel: 1,
    updatedAt: timestamp,
  }));
}

export function buildDefaultSettings(overrides?: Partial<SettingsRecord>): SettingsRecord {
  const now = nowIsoUtc();
  return {
    id: 'default',
    timezone: overrides?.timezone ?? DEFAULT_TIMEZONE,
    dayBoundaryTime: overrides?.dayBoundaryTime ?? DEFAULT_DAY_BOUNDARY_TIME,
    qualifyingDayRule: overrides?.qualifyingDayRule ?? 'at_least_one_completion',
    qualifyingMinXp: overrides?.qualifyingMinXp ?? DEFAULT_QUALIFYING_MIN_XP,
    theme: overrides?.theme ?? 'dark',
    soundEnabled: overrides?.soundEnabled ?? false,
    updatedAt: overrides?.updatedAt ?? now,
  };
}

export async function ensureBaseDefaults(db: AscendDatabase): Promise<void> {
  const now = nowIsoUtc();
  await db.transaction('rw', [db.settings, db.categories, db.attributes], async () => {
    const existingSettings = await db.settings.get('default');
    if (!existingSettings) {
      await db.settings.put(buildDefaultSettings({ updatedAt: now }));
    }

    const categoryCount = await db.categories.count();
    if (categoryCount === 0) {
      await db.categories.bulkPut(buildDefaultCategories(now));
    }

    const existingAttrs = await db.attributes.toArray();
    const existingCodes = new Set(existingAttrs.map((a) => a.code));
    const missingAttrs = buildDefaultAttributes(now).filter(
      (attr) => !existingCodes.has(attr.code)
    );
    if (missingAttrs.length > 0) {
      await db.attributes.bulkPut(missingAttrs);
    }
  });
}

export interface InitializeJourneyInput {
  displayName: string;
  avatarAccent?: string;
  timezone: string;
  dayBoundaryTime: string;
  theme: ThemePreference;
  preservedJourneyStartDate?: string | null;
  activityManagementMode?: ActivityManagementMode;
  accountabilityMode?: AccountabilityMode;
  weeklyReviewMode?: WeeklyReviewMode;
  focusDomains?: string[];
}

export async function initializeJourneyProfile(
  db: AscendDatabase,
  input: InitializeJourneyInput
): Promise<{ profile: ProfileRecord; settings: SettingsRecord }> {
  const now = nowIsoUtc();
  const computedDayKey = getCurrentAscensionDayKey(input.timezone, input.dayBoundaryTime);
  const journeyStartDate = input.preservedJourneyStartDate || computedDayKey;

  const profile: ProfileRecord = {
    id: generateUuid(),
    displayName: input.displayName.trim(),
    avatarAccent: input.avatarAccent ?? '#38bdf8',
    createdAt: now,
    journeyStartAt: now,
    journeyStartDate,
    timezone: input.timezone,
    createdWithAppVersion: APP_VERSION,
    onboardingCompleted: true,
    activityManagementMode: input.activityManagementMode ?? 'manual',
    accountabilityMode: input.accountabilityMode ?? 'balanced',
    weeklyReviewMode: input.weeklyReviewMode ?? 'both',
    focusDomains: input.focusDomains ?? [],
    updatedAt: now,
  };

  const settings: SettingsRecord = buildDefaultSettings({
    timezone: input.timezone,
    dayBoundaryTime: input.dayBoundaryTime,
    theme: input.theme,
    updatedAt: now,
  });

  const startEvent: ActivityEventRecord = {
    id: generateUuid(),
    type: 'journey.started',
    entityType: 'profile',
    entityId: profile.id,
    occurredAt: now,
    exactTimeKnown: true,
    recordedAt: now,
    ascensionDayKey: computedDayKey,
    timezone: input.timezone,
    data: {
      displayName: profile.displayName || null,
      journeyStartDate: profile.journeyStartDate,
      dayBoundaryTime: settings.dayBoundaryTime,
      preservedLegacyStart: Boolean(input.preservedJourneyStartDate),
    },
    schemaVersion: EVENT_SCHEMA_VERSION,
  };

  await db.transaction(
    'rw',
    [db.profiles, db.settings, db.categories, db.attributes, db.activityEvents],
    async () => {
      const existingProfiles = await db.profiles.toArray();
      if (existingProfiles.length === 0) {
        await db.profiles.put(profile);
        await db.activityEvents.put(startEvent);
      }
      await db.settings.put(settings);

      const categoryCount = await db.categories.count();
      if (categoryCount === 0) {
        await db.categories.bulkPut(buildDefaultCategories(now));
      }

      const existingAttrs = await db.attributes.toArray();
      const existingCodes = new Set(existingAttrs.map((a) => a.code));
      const missingAttrs = buildDefaultAttributes(now).filter(
        (attr) => !existingCodes.has(attr.code)
      );
      if (missingAttrs.length > 0) {
        await db.attributes.bulkPut(missingAttrs);
      }
    }
  );

  const savedProfile = (await db.profiles.toCollection().first()) ?? profile;
  const savedSettings = (await db.settings.get('default')) ?? settings;
  return { profile: savedProfile, settings: savedSettings };
}
