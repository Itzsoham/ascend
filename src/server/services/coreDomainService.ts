import { getCurrentAscensionDayKey } from '@/domain/dates/ascendDates';
import {
  computeAttributePointsAllocation,
  computeTotalXpFromLedger,
  deriveAllAttributesProgress,
  deriveLevelProgress,
  getDefaultXpForDifficulty,
} from '@/domain/progression/progression';
import {
  APP_VERSION,
  DEFAULT_DAY_BOUNDARY_TIME,
  DEFAULT_QUALIFYING_MIN_XP,
  DEFAULT_TIMEZONE,
  EVENT_SCHEMA_VERSION,
  EXPORT_FORMAT_VERSION,
} from '@/domain/progression/progressionConfig';
import { validateHabitCompletion } from '@/domain/rules/habitRules';
import {
  computeQuestGroupProgress,
  getQuestGroupOccurrenceKey,
  validateQuestCompletion,
} from '@/domain/rules/questRules';
import { computeOverallStreaks, evaluateQualifyingDay } from '@/domain/rules/streakRules';
import type {
  AccountabilityMode,
  AchievementRecord,
  AchievementUnlockRecord,
  ActivityEventRecord,
  ActivityManagementMode,
  AttributeCode,
  AttributeProgressState,
  AttributeRecord,
  AttributeTransactionRecord,
  CategoryRecord,
  DailyRecord,
  DailyReviewRecord,
  Difficulty,
  DungeonActivityLinkRecord,
  DungeonCheckpointRecord,
  DungeonInstanceRecord,
  DungeonTemplateRecord,
  EntityStatus,
  HabitCompletionRecord,
  HabitFrequencyConfig,
  HabitRecord,
  HabitTrackingType,
  LevelProgressState,
  MigrationArchiveRecord,
  MilestoneRecord,
  NotificationEventRecord,
  ProfileRecord,
  QualifyingDayRule,
  QuestAttachmentMeta,
  QuestChecklistItemRecord,
  QuestCompletionRecord,
  QuestDailyChecklistProgressRecord,
  QuestGroupBonusAwardRecord,
  QuestGroupItemRecord,
  QuestGroupRecord,
  QuestRecord,
  QuestStatus,
  QuestType,
  ReminderRecord,
  RewardRecord,
  SettingsRecord,
  SkillRecord,
  SkillStageActivityRecord,
  SkillStageProgressRecord,
  SkillStageRecord,
  ThemePreference,
  WeeklyReviewMode,
  WeeklyReviewRecord,
  XpTransactionRecord,
} from '@/domain/types';
import type { AscendExportBundle } from '@/domain/validation/schemas';
import type { OverallStreakSummary } from '@/domain/rules/streakRules';
import {
  buildDefaultAttributes,
  buildDefaultCategories,
  buildDefaultSettings,
} from '@/data/db/seed';
import { generateUuid, nowIsoUtc } from '@/lib/utils';
import type { CloudDataStore, CloudTxContext, CoreUserDataset } from '../db/txContext';
import { NotFoundError, ValidationError } from '../lib/errors';
import { executeIdempotent } from '../lib/idempotency';
import { ensureExpandedDefaultsInTx, syncExpandedSystemsInTx } from './expandedDomainService';

export interface CloudProgressionFeedback {
  xpDelta: number;
  leveledUp: boolean;
  rankedUp: boolean;
  newLevel: number;
  newRank: string;
  previousLevel: number;
  previousRank: string;
  levelDecreased: boolean;
  rankDecreased: boolean;
}

export interface AscendCloudSnapshot {
  initialized: boolean;
  profile: ProfileRecord | null;
  settings: SettingsRecord;
  currentDayKey: string;
  categories: CategoryRecord[];
  attributes: AttributeRecord[];
  attributeProgress: AttributeProgressState[];
  habits: HabitRecord[];
  habitCompletions: HabitCompletionRecord[];
  quests: QuestRecord[];
  questChecklistItems: QuestChecklistItemRecord[];
  questDailyChecklistProgress: QuestDailyChecklistProgressRecord[];
  questCompletions: QuestCompletionRecord[];
  questGroups: QuestGroupRecord[];
  questGroupItems: QuestGroupItemRecord[];
  questGroupBonusAwards: QuestGroupBonusAwardRecord[];
  xpTransactions: XpTransactionRecord[];
  attributeTransactions: AttributeTransactionRecord[];
  activityEvents: ActivityEventRecord[];
  dailyRecords: DailyRecord[];
  dailyReviews: DailyReviewRecord[];
  weeklyReviews: WeeklyReviewRecord[];
  migrationArchives: MigrationArchiveRecord[];
  skills: SkillRecord[];
  skillStages: SkillStageRecord[];
  skillStageActivities: SkillStageActivityRecord[];
  skillStageProgress: SkillStageProgressRecord[];
  dungeonTemplates: DungeonTemplateRecord[];
  dungeonInstances: DungeonInstanceRecord[];
  dungeonCheckpoints: DungeonCheckpointRecord[];
  dungeonActivityLinks: DungeonActivityLinkRecord[];
  achievements: AchievementRecord[];
  achievementUnlocks: AchievementUnlockRecord[];
  milestones: MilestoneRecord[];
  rewards: RewardRecord[];
  reminders: ReminderRecord[];
  notificationEvents: NotificationEventRecord[];
  levelProgress: LevelProgressState;
  streaks: OverallStreakSummary;
}

async function ensureDefaultsInTx(
  tx: CloudTxContext,
  now: string
): Promise<{
  settings: SettingsRecord;
  categories: CategoryRecord[];
  attributes: AttributeRecord[];
}> {
  let settings = await tx.getSettings();
  if (!settings) {
    settings = await tx.upsertSettings(buildDefaultSettings({ updatedAt: now }));
  }

  let categories = await tx.listCategories();
  if (categories.length === 0) {
    await tx.insertCategoriesIfMissing(buildDefaultCategories(now));
    categories = await tx.listCategories();
  }

  let attributes = await tx.listAttributes();
  const existingCodes = new Set(attributes.map((a) => a.code));
  const missingAttrs = buildDefaultAttributes(now).filter((a) => !existingCodes.has(a.code));
  if (missingAttrs.length > 0) {
    await tx.putAttributes(missingAttrs);
    attributes = await tx.listAttributes();
  }

  return { settings, categories, attributes };
}

async function syncAttributesInTx(tx: CloudTxContext, now: string): Promise<void> {
  const [attrTxs, existingAttrs] = await Promise.all([
    tx.listAttributeTransactions(),
    tx.listAttributes(),
  ]);
  const derived = deriveAllAttributesProgress(attrTxs);
  const byCode = new Map(existingAttrs.map((a) => [a.code, a]));
  const defaultsByCode = new Map(buildDefaultAttributes(now).map((a) => [a.code, a]));

  const updated = derived.map((state) => {
    const base = byCode.get(state.code) ?? defaultsByCode.get(state.code)!;
    return {
      ...base,
      currentXp: state.totalPoints,
      currentLevel: state.level,
      updatedAt: now,
    };
  });

  await tx.putAttributes(updated);
}

async function recomputeDailyRecordInTx(
  tx: CloudTxContext,
  dayKey: string,
  settings: SettingsRecord,
  timestamp: string
): Promise<DailyRecord> {
  const [habitCompletions, questCompletions, dayXpTxs, existingDaily] = await Promise.all([
    tx.listHabitCompletions({ dayKey }),
    tx.listQuestCompletions({ dayKey }),
    tx.listXpTransactions(dayKey),
    tx.getDailyRecordByDayKey(dayKey),
  ]);

  const completedHabitCount = habitCompletions.filter((c) => c.status === 'valid').length;
  const completedQuestCount = questCompletions.filter((c) => c.status === 'valid').length;
  const xpEarned = dayXpTxs.reduce((sum, item) => sum + item.amount, 0);
  const qualifiesForStreak = evaluateQualifyingDay(
    { xpEarned, completedHabitCount, completedQuestCount },
    settings.qualifyingDayRule,
    settings.qualifyingMinXp ?? DEFAULT_QUALIFYING_MIN_XP
  );

  return tx.putDailyRecord({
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
  });
}

async function emitProgressionTransitionsInTx(
  tx: CloudTxContext,
  params: {
    previousTotalXp: number;
    nextTotalXp: number;
    ascensionDayKey: string;
    timezone: string;
    occurredAt: string;
    causeType: 'award' | 'reversal';
    sourceEntityId: string;
  }
) {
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
    await tx.insertActivityEvents(events);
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

function getSafeBoundary(settings?: SettingsRecord | null): {
  timezone: string;
  dayBoundaryTime: string;
} {
  return {
    timezone: settings?.timezone ?? DEFAULT_TIMEZONE,
    dayBoundaryTime: settings?.dayBoundaryTime ?? DEFAULT_DAY_BOUNDARY_TIME,
  };
}

export function buildSnapshotFromDataset(dataset: CoreUserDataset): AscendCloudSnapshot {
  const now = nowIsoUtc();
  const settings = dataset.settings ?? buildDefaultSettings({ updatedAt: now });
  const categories =
    dataset.categories.length > 0 ? dataset.categories : buildDefaultCategories(now);
  const attributes =
    dataset.attributes.length > 0 ? dataset.attributes : buildDefaultAttributes(now);

  const currentDayKey = getCurrentAscensionDayKey(settings.timezone, settings.dayBoundaryTime);
  const totalXp = computeTotalXpFromLedger(dataset.xpTransactions);
  const levelProgress = deriveLevelProgress(totalXp);
  const attributeProgress = deriveAllAttributesProgress(dataset.attributeTransactions);
  const streaks = computeOverallStreaks(
    dataset.dailyRecords,
    currentDayKey,
    dataset.profile?.journeyStartDate
  );

  const initialized = Boolean(
    dataset.profile &&
    (dataset.profile.onboardingCompleted ?? true) &&
    (dataset.profile.displayName.length > 0 ||
      dataset.habits.length > 0 ||
      dataset.quests.length > 0 ||
      dataset.profile.onboardingCompleted === true)
  );

  return {
    initialized,
    profile: dataset.profile,
    settings,
    currentDayKey,
    categories,
    attributes,
    attributeProgress,
    habits: dataset.habits,
    habitCompletions: dataset.habitCompletions,
    quests: dataset.quests,
    questChecklistItems: dataset.questChecklistItems,
    questDailyChecklistProgress: dataset.questDailyChecklistProgress,
    questCompletions: dataset.questCompletions,
    questGroups: dataset.questGroups,
    questGroupItems: dataset.questGroupItems,
    questGroupBonusAwards: dataset.questGroupBonusAwards,
    xpTransactions: dataset.xpTransactions,
    attributeTransactions: dataset.attributeTransactions,
    activityEvents: dataset.activityEvents,
    dailyRecords: dataset.dailyRecords,
    dailyReviews: dataset.dailyReviews,
    weeklyReviews: dataset.weeklyReviews,
    migrationArchives: dataset.migrationArchives,
    skills: dataset.skills,
    skillStages: dataset.skillStages,
    skillStageActivities: dataset.skillStageActivities,
    skillStageProgress: dataset.skillStageProgress,
    dungeonTemplates: dataset.dungeonTemplates,
    dungeonInstances: dataset.dungeonInstances,
    dungeonCheckpoints: dataset.dungeonCheckpoints,
    dungeonActivityLinks: dataset.dungeonActivityLinks,
    achievements: dataset.achievements,
    achievementUnlocks: dataset.achievementUnlocks,
    milestones: dataset.milestones,
    rewards: dataset.rewards,
    reminders: dataset.reminders,
    notificationEvents: dataset.notificationEvents,
    levelProgress,
    streaks,
  };
}

export async function getBootstrapSnapshot(
  store: CloudDataStore,
  userId: string
): Promise<AscendCloudSnapshot> {
  const initial = await store.loadCoreDataset(userId);
  if (
    !initial.settings ||
    initial.categories.length === 0 ||
    initial.attributes.length === 0 ||
    initial.dungeonTemplates.length === 0 ||
    initial.achievements.length === 0 ||
    initial.milestones.length === 0
  ) {
    const now = nowIsoUtc();
    await store.runInTx(userId, async (tx) => {
      await ensureDefaultsInTx(tx, now);
      await ensureExpandedDefaultsInTx(tx, userId, now);
    });
    return buildSnapshotFromDataset(await store.loadCoreDataset(userId));
  }
  return buildSnapshotFromDataset(initial);
}

export interface UpdateProfileAndSettingsCloudInput {
  displayName: string;
  avatarAccent?: string;
  timezone: string;
  dayBoundaryTime: string;
  qualifyingDayRule: QualifyingDayRule;
  qualifyingMinXp: number;
  theme: ThemePreference;
  soundEnabled: boolean;
  onboardingCompleted?: boolean;
  activityManagementMode?: ActivityManagementMode;
  accountabilityMode?: AccountabilityMode;
  weeklyReviewMode?: WeeklyReviewMode;
  focusDomains?: string[];
  preservedJourneyStartDate?: string | null;
  expectedProfileVersion?: number;
  expectedSettingsVersion?: number;
}

export async function updateProfileAndSettingsCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  input: UpdateProfileAndSettingsCloudInput
) {
  return store.runInTx(userId, async (tx) => {
    const res = await executeIdempotent(
      tx,
      {
        actionId,
        operation: 'profile_settings.update',
        getResultReference: (data) => data.settings.id,
      },
      async () => {
        const now = nowIsoUtc();
        const { settings: prevSettings } = await ensureDefaultsInTx(tx, now);
        const prevProfile = await tx.getProfile();

        const computedToday = getCurrentAscensionDayKey(input.timezone, input.dayBoundaryTime);
        const journeyStartDate =
          prevProfile?.journeyStartDate && input.onboardingCompleted !== true
            ? prevProfile.journeyStartDate
            : input.preservedJourneyStartDate || prevProfile?.journeyStartDate || computedToday;

        const nextProfile = await tx.upsertProfile(
          {
            id: prevProfile?.id ?? `${userId}:profile`,
            displayName: input.displayName.trim(),
            avatarAccent: input.avatarAccent ?? prevProfile?.avatarAccent ?? '#38bdf8',
            createdAt: prevProfile?.createdAt ?? now,
            journeyStartAt: prevProfile?.journeyStartAt ?? now,
            journeyStartDate,
            timezone: input.timezone,
            createdWithAppVersion: prevProfile?.createdWithAppVersion ?? '2.0.0',
            onboardingCompleted:
              input.onboardingCompleted ?? prevProfile?.onboardingCompleted ?? true,
            activityManagementMode:
              input.activityManagementMode ?? prevProfile?.activityManagementMode ?? 'manual',
            accountabilityMode:
              input.accountabilityMode ?? prevProfile?.accountabilityMode ?? 'balanced',
            weeklyReviewMode: input.weeklyReviewMode ?? prevProfile?.weeklyReviewMode ?? 'both',
            focusDomains: input.focusDomains ?? prevProfile?.focusDomains ?? [],
            version: prevProfile?.version ?? 1,
            updatedAt: now,
          },
          input.expectedProfileVersion
        );

        const boundaryOrTimezoneChanged =
          prevSettings.timezone !== input.timezone ||
          prevSettings.dayBoundaryTime !== input.dayBoundaryTime;

        const nextSettings = await tx.upsertSettings(
          {
            ...prevSettings,
            timezone: input.timezone,
            dayBoundaryTime: input.dayBoundaryTime,
            qualifyingDayRule: input.qualifyingDayRule,
            qualifyingMinXp: Math.max(1, Math.round(input.qualifyingMinXp)),
            theme: input.theme,
            soundEnabled: input.soundEnabled,
            updatedAt: now,
          },
          input.expectedSettingsVersion
        );

        const currentDayKey = getCurrentAscensionDayKey(
          nextSettings.timezone,
          nextSettings.dayBoundaryTime,
          new Date(now)
        );

        if (prevProfile && !prevProfile.onboardingCompleted && nextProfile.onboardingCompleted) {
          await tx.insertActivityEvents([
            {
              id: generateUuid(),
              type: 'journey.started',
              entityType: 'profile',
              entityId: nextProfile.id,
              occurredAt: now,
              exactTimeKnown: true,
              recordedAt: now,
              ascensionDayKey: currentDayKey,
              timezone: nextSettings.timezone,
              data: {
                displayName: nextProfile.displayName || null,
                journeyStartDate: nextProfile.journeyStartDate,
                dayBoundaryTime: nextSettings.dayBoundaryTime,
              },
              schemaVersion: EVENT_SCHEMA_VERSION,
            },
          ]);
        } else if (
          boundaryOrTimezoneChanged ||
          prevSettings.qualifyingDayRule !== nextSettings.qualifyingDayRule ||
          prevSettings.qualifyingMinXp !== nextSettings.qualifyingMinXp
        ) {
          await tx.insertActivityEvents([
            {
              id: generateUuid(),
              type: 'settings.updated',
              entityType: 'settings',
              entityId: nextSettings.id,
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
            },
          ]);
        }

        return {
          boundaryOrTimezoneChanged,
          profile: nextProfile,
          settings: nextSettings,
        };
      }
    );
    return res;
  });
}

export async function createCategoryCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  input: { id?: string; name: string; color: string }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'category.create',
        getResultReference: (c) => c.id,
      },
      async () => {
        const now = nowIsoUtc();
        const { settings, categories } = await ensureDefaultsInTx(tx, now);
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);
        const maxOrder = categories.reduce((m, c) => Math.max(m, c.sortOrder), 0);

        const created = await tx.putCategory({
          id: input.id ?? generateUuid(),
          name: input.name.trim(),
          color: input.color,
          isDefault: false,
          status: 'active',
          sortOrder: maxOrder + 1,
          version: 1,
          createdAt: now,
          updatedAt: now,
        });

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'category.created',
            entityType: 'category',
            entityId: created.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: currentDayKey,
            timezone,
            data: { name: created.name, color: created.color },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        return created;
      }
    )
  );
}

export async function updateCategoryCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  categoryId: string,
  patch: {
    name?: string;
    color?: string;
    status?: 'active' | 'archived';
    expectedVersion?: number;
  }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'category.update',
        getResultReference: (c) => c.id,
      },
      async () => {
        const existing = await tx.getCategory(categoryId);
        if (!existing) throw new NotFoundError('Category not found.');

        const now = nowIsoUtc();
        const { settings } = await ensureDefaultsInTx(tx, now);
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

        const updated = await tx.putCategory(
          {
            ...existing,
            name: patch.name !== undefined ? patch.name.trim() : existing.name,
            color: patch.color ?? existing.color,
            status: patch.status ?? existing.status,
            updatedAt: now,
          },
          patch.expectedVersion
        );

        await tx.insertActivityEvents([
          {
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
          },
        ]);

        return updated;
      }
    )
  );
}

export interface CreateHabitCloudInput {
  id?: string;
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

export async function createHabitCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  input: CreateHabitCloudInput
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'habit.create',
        getResultReference: (h) => h.id,
      },
      async () => {
        const now = nowIsoUtc();
        const { settings } = await ensureDefaultsInTx(tx, now);
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

        const habit = await tx.putHabit({
          id: input.id ?? generateUuid(),
          name: input.name.trim(),
          description: input.description.trim(),
          categoryId: input.categoryId,
          trackingType: input.trackingType,
          targetValue: input.trackingType === 'binary' ? 1 : input.targetValue,
          targetUnit:
            input.trackingType === 'binary' ? 'check-in' : input.targetUnit.trim() || 'units',
          frequencyConfig: input.frequencyConfig,
          difficulty: input.difficulty,
          xpReward: getDefaultXpForDifficulty(input.difficulty),
          primaryAttributeCode: input.primaryAttributeCode,
          secondaryAttributeCode:
            input.secondaryAttributeCode &&
            input.secondaryAttributeCode !== input.primaryAttributeCode
              ? input.secondaryAttributeCode
              : null,
          status: 'active',
          startDate: input.startDate,
          endDate: input.endDate && input.endDate.trim() !== '' ? input.endDate.trim() : null,
          legacySource: null,
          version: 1,
          createdAt: now,
          updatedAt: now,
        });

        await tx.insertActivityEvents([
          {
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
          },
        ]);

        return habit;
      }
    )
  );
}

export async function updateHabitCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  habitId: string,
  input: CreateHabitCloudInput & { expectedVersion?: number }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'habit.update',
        getResultReference: (h) => h.id,
      },
      async () => {
        const existing = await tx.getHabit(habitId);
        if (!existing) throw new NotFoundError('Habit not found.');

        const now = nowIsoUtc();
        return tx.putHabit(
          {
            ...existing,
            name: input.name.trim(),
            description: input.description.trim(),
            categoryId: input.categoryId,
            trackingType: input.trackingType,
            targetValue: input.trackingType === 'binary' ? 1 : input.targetValue,
            targetUnit:
              input.trackingType === 'binary' ? 'check-in' : input.targetUnit.trim() || 'units',
            frequencyConfig: input.frequencyConfig,
            difficulty: input.difficulty,
            xpReward: getDefaultXpForDifficulty(input.difficulty),
            primaryAttributeCode: input.primaryAttributeCode,
            secondaryAttributeCode:
              input.secondaryAttributeCode &&
              input.secondaryAttributeCode !== input.primaryAttributeCode
                ? input.secondaryAttributeCode
                : null,
            startDate: input.startDate,
            endDate: input.endDate && input.endDate.trim() !== '' ? input.endDate.trim() : null,
            updatedAt: now,
          },
          input.expectedVersion
        );
      }
    )
  );
}

export async function changeHabitStatusCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  habitId: string,
  nextStatus: EntityStatus,
  expectedVersion?: number
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'habit.status',
        getResultReference: (h) => h.id,
      },
      async () => {
        const existing = await tx.getHabit(habitId);
        if (!existing) throw new NotFoundError('Habit not found.');
        if (existing.status === nextStatus) return existing;

        const now = nowIsoUtc();
        const { settings } = await ensureDefaultsInTx(tx, now);
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

        const updated = await tx.putHabit(
          {
            ...existing,
            status: nextStatus,
            updatedAt: now,
          },
          expectedVersion
        );

        await tx.insertActivityEvents([
          {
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
          },
        ]);

        return updated;
      }
    )
  );
}

export async function completeHabitCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  params: {
    habitId: string;
    dayKey?: string;
    value?: number;
    note?: string;
    occurredAt?: string;
  }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'habit.complete',
        getResultReference: (r) => r.completion.id,
      },
      async () => {
        const recordedAt = nowIsoUtc();
        const { settings } = await ensureDefaultsInTx(tx, recordedAt);
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const occurredAt = params.occurredAt ?? recordedAt;
        const ascensionDayKey =
          params.dayKey ??
          getCurrentAscensionDayKey(timezone, dayBoundaryTime, new Date(occurredAt));

        const habit = await tx.getHabit(params.habitId);
        if (!habit) throw new NotFoundError('Habit not found.');

        const existingCompletions = await tx.listHabitCompletions({ habitId: habit.id });
        const validation = validateHabitCompletion(
          habit,
          existingCompletions,
          ascensionDayKey,
          params.value
        );
        if (!validation.ok) {
          throw new ValidationError(validation.reason || 'Cannot complete habit.');
        }

        const existingXpTxs = await tx.listXpTransactions();
        const previousTotalXp = computeTotalXpFromLedger(existingXpTxs);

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

        await tx.putHabitCompletion(completion);
        await tx.insertXpTransactions([xpTx]);
        await tx.insertAttributeTransactions(attrTxs);
        await tx.insertActivityEvents([
          {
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
          },
          {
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
          },
        ]);

        await recomputeDailyRecordInTx(tx, ascensionDayKey, settings, recordedAt);
        await syncAttributesInTx(tx, recordedAt);
        await syncExpandedSystemsInTx(tx, userId, recordedAt, ascensionDayKey, settings);

        const nextTotalXp = previousTotalXp + xpAmount;
        const transition = await emitProgressionTransitionsInTx(tx, {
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
          } satisfies CloudProgressionFeedback,
        };
      }
    )
  );
}

export async function reverseHabitCompletionCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  completionId: string,
  reasonNote?: string
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'habit.completion_reverse',
        getResultReference: () => completionId,
      },
      async () => {
        const now = nowIsoUtc();
        const { settings } = await ensureDefaultsInTx(tx, now);
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime, new Date(now));

        const completion = await tx.getHabitCompletion(completionId);
        if (!completion) throw new NotFoundError('Habit completion record not found.');
        if (completion.status === 'reversed') {
          throw new ValidationError('This completion has already been reversed.');
        }

        const originalXpTx = await tx.getXpTransaction(completion.xpTransactionId);
        if (!originalXpTx) throw new NotFoundError('Original XP transaction missing.');

        const existingReversal = await tx.findXpReversal(originalXpTx.id);
        if (existingReversal) {
          throw new ValidationError('A reversal transaction already exists for this completion.');
        }

        const previousTotalXp = computeTotalXpFromLedger(await tx.listXpTransactions());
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

        const origAttrTxs = await tx.findAttributeTransactionsByXpTxId(originalXpTx.id);
        const reversalAttrTxs: AttributeTransactionRecord[] = origAttrTxs.map((item) => ({
          id: generateUuid(),
          attributeCode: item.attributeCode,
          amount: -Math.abs(item.amount),
          reason: `Reversal: ${item.reason}`,
          sourceType: 'reversal',
          sourceId: completion.id,
          xpTransactionId: reversalXpTxId,
          occurredAt: now,
          exactTimeKnown: true,
          recordedAt: now,
          ascensionDayKey: completion.ascensionDayKey,
          reversalOfTransactionId: item.id,
          isReversal: true,
        }));

        await tx.putHabitCompletion({
          ...completion,
          status: 'reversed',
          reversedByEventId: reversalEventId,
        });
        await tx.insertXpTransactions([reversalXpTx]);
        await tx.insertAttributeTransactions(reversalAttrTxs);
        await tx.insertActivityEvents([
          {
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
          },
          {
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
          },
        ]);

        await recomputeDailyRecordInTx(tx, completion.ascensionDayKey, settings, now);
        await syncAttributesInTx(tx, now);
        await syncExpandedSystemsInTx(tx, userId, now, currentDayKey, settings);

        const nextTotalXp = previousTotalXp + reversalAmount;
        const transition = await emitProgressionTransitionsInTx(tx, {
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
          } satisfies CloudProgressionFeedback,
        };
      }
    )
  );
}

export interface CreateQuestCloudInput {
  id?: string;
  title: string;
  description: string;
  type: QuestType;
  categoryId: string;
  difficulty: Difficulty;
  primaryAttributeCode: AttributeCode;
  secondaryAttributeCode?: AttributeCode | null;
  dueDate?: string | null;
  attachmentMeta?: QuestAttachmentMeta | null;
  checklistItems: Array<{ id?: string; title: string; isRequired: boolean }>;
}

export async function createQuestCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  input: CreateQuestCloudInput
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'quest.create',
        getResultReference: (q) => q.id,
      },
      async () => {
        const now = nowIsoUtc();
        const { settings } = await ensureDefaultsInTx(tx, now);
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

        const quest = await tx.putQuest({
          id: input.id ?? generateUuid(),
          title: input.title.trim(),
          description: input.description.trim(),
          type: input.type,
          categoryId: input.categoryId,
          difficulty: input.difficulty,
          xpReward: getDefaultXpForDifficulty(input.difficulty),
          primaryAttributeCode: input.primaryAttributeCode,
          secondaryAttributeCode:
            input.secondaryAttributeCode &&
            input.secondaryAttributeCode !== input.primaryAttributeCode
              ? input.secondaryAttributeCode
              : null,
          dueDate: input.dueDate && input.dueDate.trim() !== '' ? input.dueDate.trim() : null,
          recurrenceConfig: input.type === 'daily' ? { frequency: 'daily' } : null,
          attachmentMeta:
            input.attachmentMeta && input.attachmentMeta.label.trim()
              ? {
                  label: input.attachmentMeta.label.trim(),
                  referenceNote: input.attachmentMeta.referenceNote.trim(),
                }
              : null,
          status: 'active',
          version: 1,
          createdAt: now,
          updatedAt: now,
        });

        const checklistRecords: QuestChecklistItemRecord[] = input.checklistItems.map(
          (item, idx) => ({
            id: item.id || generateUuid(),
            questId: quest.id,
            title: item.title.trim(),
            sortOrder: idx,
            isRequired: item.isRequired,
            completedAt: null,
          })
        );
        await tx.replaceQuestChecklistItems(quest.id, checklistRecords);

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'quest.created',
            entityType: 'quest',
            entityId: quest.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: currentDayKey,
            timezone,
            data: {
              title: quest.title,
              type: quest.type,
              difficulty: quest.difficulty,
              xpReward: quest.xpReward,
              checklistCount: checklistRecords.length,
            },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        return quest;
      }
    )
  );
}

export async function updateQuestCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  questId: string,
  input: CreateQuestCloudInput & { expectedVersion?: number }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'quest.update',
        getResultReference: (q) => q.id,
      },
      async () => {
        const existing = await tx.getQuest(questId);
        if (!existing) throw new NotFoundError('Quest not found.');

        const now = nowIsoUtc();
        const updated = await tx.putQuest(
          {
            ...existing,
            title: input.title.trim(),
            description: input.description.trim(),
            type: input.type,
            categoryId: input.categoryId,
            difficulty: input.difficulty,
            xpReward: getDefaultXpForDifficulty(input.difficulty),
            primaryAttributeCode: input.primaryAttributeCode,
            secondaryAttributeCode:
              input.secondaryAttributeCode &&
              input.secondaryAttributeCode !== input.primaryAttributeCode
                ? input.secondaryAttributeCode
                : null,
            dueDate: input.dueDate && input.dueDate.trim() !== '' ? input.dueDate.trim() : null,
            recurrenceConfig: input.type === 'daily' ? { frequency: 'daily' } : null,
            attachmentMeta:
              input.attachmentMeta && input.attachmentMeta.label.trim()
                ? {
                    label: input.attachmentMeta.label.trim(),
                    referenceNote: input.attachmentMeta.referenceNote.trim(),
                  }
                : null,
            updatedAt: now,
          },
          input.expectedVersion
        );

        const existingItems = await tx.listQuestChecklistItems(questId);
        const existingById = new Map(existingItems.map((i) => [i.id, i]));
        const nextItems: QuestChecklistItemRecord[] = input.checklistItems.map((item, idx) => {
          const prev = item.id ? existingById.get(item.id) : undefined;
          return {
            id: item.id || generateUuid(),
            questId,
            title: item.title.trim(),
            sortOrder: idx,
            isRequired: item.isRequired,
            completedAt: prev?.completedAt ?? null,
          };
        });
        await tx.replaceQuestChecklistItems(questId, nextItems);

        return updated;
      }
    )
  );
}

export async function changeQuestStatusCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  questId: string,
  nextStatus: QuestStatus,
  expectedVersion?: number
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'quest.status',
        getResultReference: (q) => q.id,
      },
      async () => {
        const existing = await tx.getQuest(questId);
        if (!existing) throw new NotFoundError('Quest not found.');
        if (existing.status === nextStatus) return existing;

        const now = nowIsoUtc();
        const { settings } = await ensureDefaultsInTx(tx, now);
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

        const updated = await tx.putQuest(
          {
            ...existing,
            status: nextStatus,
            updatedAt: now,
          },
          expectedVersion
        );

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'quest.status_changed',
            entityType: 'quest',
            entityId: questId,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: currentDayKey,
            timezone,
            data: {
              title: existing.title,
              fromStatus: existing.status,
              toStatus: nextStatus,
            },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        return updated;
      }
    )
  );
}

export async function toggleQuestChecklistItemCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  params: { questId: string; itemId: string; dayKey?: string }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'quest.checklist_toggle',
        getResultReference: () => `${params.questId}:${params.itemId}`,
      },
      async () => {
        const now = nowIsoUtc();
        const { settings } = await ensureDefaultsInTx(tx, now);
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const activeDayKey = params.dayKey ?? getCurrentAscensionDayKey(timezone, dayBoundaryTime);

        const quest = await tx.getQuest(params.questId);
        if (!quest) throw new NotFoundError('Quest not found.');

        if (quest.type === 'goal') {
          const item = await tx.getQuestChecklistItem(params.itemId);
          if (!item || item.questId !== quest.id) {
            throw new NotFoundError('Checklist item not found.');
          }
          await tx.putQuestChecklistItem({
            ...item,
            completedAt: item.completedAt ? null : now,
          });
        } else {
          const progressId = `${quest.id}:${activeDayKey}`;
          const existing = await tx.getQuestDailyProgress(quest.id, activeDayKey);
          const currentIds = new Set(existing?.checkedItemIds ?? []);
          if (currentIds.has(params.itemId)) {
            currentIds.delete(params.itemId);
          } else {
            currentIds.add(params.itemId);
          }
          await tx.putQuestDailyProgress({
            id: existing?.id ?? `${userId}:${progressId}`,
            questId: quest.id,
            ascensionDayKey: activeDayKey,
            checkedItemIds: Array.from(currentIds),
            updatedAt: now,
          });
        }

        return { ok: true, questId: quest.id, itemId: params.itemId, dayKey: activeDayKey };
      }
    )
  );
}

export async function completeQuestCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  params: {
    questId: string;
    dayKey?: string;
    note?: string;
    occurredAt?: string;
  }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'quest.complete',
        getResultReference: (r) => r.completion.id,
      },
      async () => {
        const recordedAt = nowIsoUtc();
        const { settings } = await ensureDefaultsInTx(tx, recordedAt);
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const occurredAt = params.occurredAt ?? recordedAt;
        const ascensionDayKey =
          params.dayKey ??
          getCurrentAscensionDayKey(timezone, dayBoundaryTime, new Date(occurredAt));

        const quest = await tx.getQuest(params.questId);
        if (!quest) throw new NotFoundError('Quest not found.');

        const [checklistItems, existingCompletions, dailyProgress] = await Promise.all([
          tx.listQuestChecklistItems(quest.id),
          tx.listQuestCompletions({ questId: quest.id }),
          tx.getQuestDailyProgress(quest.id, ascensionDayKey),
        ]);

        const checkedIds =
          quest.type === 'goal'
            ? checklistItems.filter((i) => i.completedAt !== null).map((i) => i.id)
            : (dailyProgress?.checkedItemIds ?? []);

        const validation = validateQuestCompletion(
          quest,
          checklistItems,
          checkedIds,
          existingCompletions,
          ascensionDayKey
        );
        if (!validation.ok) {
          throw new ValidationError(validation.reason || 'Cannot complete quest.');
        }

        const previousTotalXp = computeTotalXpFromLedger(await tx.listXpTransactions());
        const completionId = generateUuid();
        const xpTxId = generateUuid();
        const xpAmount = quest.xpReward;

        const checklistSnapshot = checklistItems.map((item) => ({
          title: item.title,
          isRequired: item.isRequired,
          completed:
            quest.type === 'goal' ? item.completedAt !== null : checkedIds.includes(item.id),
        }));

        const completion: QuestCompletionRecord = {
          id: completionId,
          questId: quest.id,
          questTitleSnapshot: quest.title,
          questTypeSnapshot: quest.type,
          categoryIdSnapshot: quest.categoryId,
          primaryAttributeSnapshot: quest.primaryAttributeCode,
          secondaryAttributeSnapshot: quest.secondaryAttributeCode,
          xpAwardedSnapshot: xpAmount,
          occurredAt,
          exactTimeKnown: true,
          recordedAt,
          ascensionDayKey,
          timezone,
          note: (params.note ?? '').trim(),
          checklistSnapshot,
          status: 'valid',
          reversedByEventId: null,
          xpTransactionId: xpTxId,
        };

        const xpTx: XpTransactionRecord = {
          id: xpTxId,
          amount: xpAmount,
          reason: `Completed ${quest.type} quest: ${quest.title}`,
          sourceType: 'quest_completion',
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
          quest.primaryAttributeCode,
          quest.secondaryAttributeCode
        );
        const attrTxs: AttributeTransactionRecord[] = attrAllocations.map((alloc) => ({
          id: generateUuid(),
          attributeCode: alloc.code,
          amount: alloc.amount,
          reason: `Quest completion: ${quest.title}`,
          sourceType: 'quest_completion',
          sourceId: completionId,
          xpTransactionId: xpTxId,
          occurredAt,
          exactTimeKnown: true,
          recordedAt,
          ascensionDayKey,
          reversalOfTransactionId: null,
          isReversal: false,
        }));

        const eventsToWrite: ActivityEventRecord[] = [
          {
            id: generateUuid(),
            type: 'quest.completed',
            entityType: 'quest_completion',
            entityId: completionId,
            occurredAt,
            exactTimeKnown: true,
            recordedAt,
            ascensionDayKey,
            timezone,
            data: {
              questId: quest.id,
              title: quest.title,
              questType: quest.type,
              xpAwarded: xpAmount,
              attributes: attrAllocations,
              note: completion.note || null,
            },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
          {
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
          },
        ];

        await tx.putQuestCompletion(completion);
        await tx.insertXpTransactions([xpTx]);
        await tx.insertAttributeTransactions(attrTxs);

        if (quest.type === 'goal') {
          await tx.putQuest({
            ...quest,
            status: 'completed',
            updatedAt: recordedAt,
          });
        }

        let totalXpAdded = xpAmount;
        const groupBonusesAwarded: Array<{
          groupId: string;
          groupTitle: string;
          bonusXp: number;
        }> = [];

        const memberships = await tx.listQuestGroupItems({ questId: quest.id });
        if (memberships.length > 0) {
          const [allQuests, allQuestCompletions, allGroupItems, allBonusAwards] = await Promise.all(
            [
              tx.listQuests(),
              tx.listQuestCompletions(),
              tx.listQuestGroupItems(),
              tx.listQuestGroupBonusAwards(),
            ]
          );
          const questsById = new Map(allQuests.map((q) => [q.id, q]));
          const uniqueGroupIds = Array.from(new Set(memberships.map((m) => m.groupId)));

          for (const groupId of uniqueGroupIds) {
            const group = await tx.getQuestGroup(groupId);
            if (!group || group.status !== 'active') continue;

            const progress = computeQuestGroupProgress(
              group,
              allGroupItems,
              questsById,
              allQuestCompletions,
              allBonusAwards,
              ascensionDayKey
            );

            if (progress.isComplete && !progress.bonusAwarded) {
              eventsToWrite.push({
                id: generateUuid(),
                type: 'quest_group.completed',
                entityType: 'quest_group',
                entityId: group.id,
                occurredAt,
                exactTimeKnown: true,
                recordedAt,
                ascensionDayKey,
                timezone,
                data: {
                  groupTitle: group.title,
                  occurrenceKey: progress.occurrenceKey,
                  completedCount: progress.completedCount,
                  totalCount: progress.totalCount,
                },
                schemaVersion: EVENT_SCHEMA_VERSION,
              });

              if (group.bonusXp > 0) {
                const bonusAwardId = generateUuid();
                const bonusXpTxId = generateUuid();

                await tx.putQuestGroupBonusAward({
                  id: bonusAwardId,
                  groupId: group.id,
                  occurrenceKey: progress.occurrenceKey,
                  ascensionDayKey,
                  bonusXp: group.bonusXp,
                  status: 'valid',
                  xpTransactionId: bonusXpTxId,
                  reversedByEventId: null,
                  occurredAt,
                  recordedAt,
                });

                await tx.insertXpTransactions([
                  {
                    id: bonusXpTxId,
                    amount: group.bonusXp,
                    reason: `Quest group bonus: ${group.title} (${progress.occurrenceKey})`,
                    sourceType: 'quest_group_bonus',
                    sourceId: bonusAwardId,
                    occurredAt,
                    exactTimeKnown: true,
                    recordedAt,
                    ascensionDayKey,
                    reversalOfTransactionId: null,
                    isReversal: false,
                  },
                ]);

                totalXpAdded += group.bonusXp;
                groupBonusesAwarded.push({
                  groupId: group.id,
                  groupTitle: group.title,
                  bonusXp: group.bonusXp,
                });

                eventsToWrite.push({
                  id: generateUuid(),
                  type: 'quest_group.bonus_awarded',
                  entityType: 'quest_group_bonus',
                  entityId: bonusAwardId,
                  occurredAt,
                  exactTimeKnown: true,
                  recordedAt,
                  ascensionDayKey,
                  timezone,
                  data: {
                    groupId: group.id,
                    groupTitle: group.title,
                    occurrenceKey: progress.occurrenceKey,
                    bonusXp: group.bonusXp,
                  },
                  schemaVersion: EVENT_SCHEMA_VERSION,
                });
              }
            }
          }
        }

        await tx.insertActivityEvents(eventsToWrite);
        await recomputeDailyRecordInTx(tx, ascensionDayKey, settings, recordedAt);
        await syncAttributesInTx(tx, recordedAt);
        await syncExpandedSystemsInTx(tx, userId, recordedAt, ascensionDayKey, settings);

        const nextTotalXp = previousTotalXp + totalXpAdded;
        const transition = await emitProgressionTransitionsInTx(tx, {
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
          groupBonusesAwarded,
          progression: {
            xpDelta: totalXpAdded,
            leveledUp: transition.leveledUp,
            rankedUp: transition.rankedUp,
            newLevel: transition.nextState.level,
            newRank: transition.nextState.rank,
            previousLevel: transition.previousState.level,
            previousRank: transition.previousState.rank,
            levelDecreased: false,
            rankDecreased: false,
          } satisfies CloudProgressionFeedback,
        };
      }
    )
  );
}

export async function reverseQuestCompletionCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  completionId: string,
  reasonNote?: string
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'quest.completion_reverse',
        getResultReference: () => completionId,
      },
      async () => {
        const now = nowIsoUtc();
        const { settings } = await ensureDefaultsInTx(tx, now);
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime, new Date(now));

        const completion = await tx.getQuestCompletion(completionId);
        if (!completion) throw new NotFoundError('Quest completion record not found.');
        if (completion.status === 'reversed') {
          throw new ValidationError('This completion has already been reversed.');
        }

        const originalXpTx = await tx.getXpTransaction(completion.xpTransactionId);
        if (!originalXpTx) throw new NotFoundError('Original XP transaction missing.');

        const existingReversal = await tx.findXpReversal(originalXpTx.id);
        if (existingReversal) {
          throw new ValidationError('A reversal transaction already exists for this completion.');
        }

        const previousTotalXp = computeTotalXpFromLedger(await tx.listXpTransactions());
        const reversalEventId = generateUuid();
        const reversalXpTxId = generateUuid();
        let totalReversedDelta = -Math.abs(originalXpTx.amount);

        const reversalXpTx: XpTransactionRecord = {
          id: reversalXpTxId,
          amount: totalReversedDelta,
          reason: `Reversal of quest completion: ${completion.questTitleSnapshot}`,
          sourceType: 'reversal',
          sourceId: completion.id,
          occurredAt: now,
          exactTimeKnown: true,
          recordedAt: now,
          ascensionDayKey: completion.ascensionDayKey,
          reversalOfTransactionId: originalXpTx.id,
          isReversal: true,
        };

        const origAttrTxs = await tx.findAttributeTransactionsByXpTxId(originalXpTx.id);
        const reversalAttrTxs: AttributeTransactionRecord[] = origAttrTxs.map((item) => ({
          id: generateUuid(),
          attributeCode: item.attributeCode,
          amount: -Math.abs(item.amount),
          reason: `Reversal: ${item.reason}`,
          sourceType: 'reversal',
          sourceId: completion.id,
          xpTransactionId: reversalXpTxId,
          occurredAt: now,
          exactTimeKnown: true,
          recordedAt: now,
          ascensionDayKey: completion.ascensionDayKey,
          reversalOfTransactionId: item.id,
          isReversal: true,
        }));

        const eventsToWrite: ActivityEventRecord[] = [
          {
            id: reversalEventId,
            type: 'quest.completion_reversed',
            entityType: 'quest_completion',
            entityId: completion.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: currentDayKey,
            timezone,
            data: {
              questId: completion.questId,
              title: completion.questTitleSnapshot,
              correctedDayKey: completion.ascensionDayKey,
              reversedXp: Math.abs(originalXpTx.amount),
              reasonNote: reasonNote?.trim() || 'User corrected completion',
            },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
          {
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
              amount: -Math.abs(originalXpTx.amount),
              reversalOfTransactionId: originalXpTx.id,
              correctedDayKey: completion.ascensionDayKey,
            },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ];

        await tx.putQuestCompletion({
          ...completion,
          status: 'reversed',
          reversedByEventId: reversalEventId,
        });
        await tx.insertXpTransactions([reversalXpTx]);
        await tx.insertAttributeTransactions(reversalAttrTxs);

        const quest = await tx.getQuest(completion.questId);
        if (quest && quest.type === 'goal' && quest.status === 'completed') {
          await tx.putQuest({
            ...quest,
            status: 'active',
            updatedAt: now,
          });
        }

        const affectedDays = new Set<string>([completion.ascensionDayKey]);
        const memberships = await tx.listQuestGroupItems({ questId: completion.questId });
        if (memberships.length > 0) {
          const [allQuests, allGroupItems, allBonusAwards] = await Promise.all([
            tx.listQuests(),
            tx.listQuestGroupItems(),
            tx.listQuestGroupBonusAwards(),
          ]);
          const questsById = new Map(allQuests.map((q) => [q.id, q]));

          for (const membership of memberships) {
            const memberQuests = allGroupItems
              .filter((i) => i.groupId === membership.groupId)
              .map((i) => questsById.get(i.questId))
              .filter((q): q is QuestRecord =>
                Boolean(q && q.status !== 'paused' && q.status !== 'archived')
              );

            const occurrenceKey = getQuestGroupOccurrenceKey(
              memberQuests,
              completion.ascensionDayKey
            );

            const validBonus = allBonusAwards.find(
              (a) =>
                a.groupId === membership.groupId &&
                a.occurrenceKey === occurrenceKey &&
                a.status === 'valid'
            );

            if (validBonus) {
              const bonusRevEventId = generateUuid();
              const bonusRevXpTxId = generateUuid();
              const bonusNegAmount = -Math.abs(validBonus.bonusXp);

              await tx.putQuestGroupBonusAward({
                ...validBonus,
                status: 'reversed',
                reversedByEventId: bonusRevEventId,
              });
              await tx.insertXpTransactions([
                {
                  id: bonusRevXpTxId,
                  amount: bonusNegAmount,
                  reason: `Reversed group bonus after quest reversal (${occurrenceKey})`,
                  sourceType: 'reversal',
                  sourceId: validBonus.id,
                  occurredAt: now,
                  exactTimeKnown: true,
                  recordedAt: now,
                  ascensionDayKey: validBonus.ascensionDayKey,
                  reversalOfTransactionId: validBonus.xpTransactionId,
                  isReversal: true,
                },
              ]);

              totalReversedDelta += bonusNegAmount;
              affectedDays.add(validBonus.ascensionDayKey);

              eventsToWrite.push({
                id: bonusRevEventId,
                type: 'quest_group.bonus_reversed',
                entityType: 'quest_group_bonus',
                entityId: validBonus.id,
                occurredAt: now,
                exactTimeKnown: true,
                recordedAt: now,
                ascensionDayKey: currentDayKey,
                timezone,
                data: {
                  groupId: validBonus.groupId,
                  occurrenceKey: validBonus.occurrenceKey,
                  reversedBonusXp: validBonus.bonusXp,
                },
                schemaVersion: EVENT_SCHEMA_VERSION,
              });
            }
          }
        }

        await tx.insertActivityEvents(eventsToWrite);
        for (const dk of affectedDays) {
          await recomputeDailyRecordInTx(tx, dk, settings, now);
        }
        await syncAttributesInTx(tx, now);
        await syncExpandedSystemsInTx(tx, userId, now, currentDayKey, settings);

        const nextTotalXp = previousTotalXp + totalReversedDelta;
        const transition = await emitProgressionTransitionsInTx(tx, {
          previousTotalXp,
          nextTotalXp,
          ascensionDayKey: currentDayKey,
          timezone,
          occurredAt: now,
          causeType: 'reversal',
          sourceEntityId: completion.id,
        });

        return {
          reversedAmount: Math.abs(totalReversedDelta),
          correctedDayKey: completion.ascensionDayKey,
          progression: {
            xpDelta: totalReversedDelta,
            leveledUp: false,
            rankedUp: false,
            newLevel: transition.nextState.level,
            newRank: transition.nextState.rank,
            previousLevel: transition.previousState.level,
            previousRank: transition.previousState.rank,
            levelDecreased: transition.levelDecreased,
            rankDecreased: transition.rankDecreased,
          } satisfies CloudProgressionFeedback,
        };
      }
    )
  );
}

export interface CreateQuestGroupCloudInput {
  id?: string;
  title: string;
  description: string;
  categoryId: string;
  bonusXp: number;
  questIds: string[];
}

export async function createQuestGroupCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  input: CreateQuestGroupCloudInput
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'quest_group.create',
        getResultReference: (g) => g.id,
      },
      async () => {
        const now = nowIsoUtc();
        const { settings } = await ensureDefaultsInTx(tx, now);
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

        const group = await tx.putQuestGroup({
          id: input.id ?? generateUuid(),
          title: input.title.trim(),
          description: input.description.trim(),
          categoryId: input.categoryId,
          bonusXp: Math.max(0, Math.round(input.bonusXp)),
          status: 'active',
          version: 1,
          createdAt: now,
          updatedAt: now,
        });

        const items: QuestGroupItemRecord[] = input.questIds.map((qId, idx) => ({
          id: generateUuid(),
          groupId: group.id,
          questId: qId,
          sortOrder: idx,
        }));
        await tx.replaceQuestGroupItems(group.id, items);

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'quest_group.created',
            entityType: 'quest_group',
            entityId: group.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: currentDayKey,
            timezone,
            data: {
              title: group.title,
              bonusXp: group.bonusXp,
              questCount: items.length,
            },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        return group;
      }
    )
  );
}

export async function updateQuestGroupCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  groupId: string,
  input: CreateQuestGroupCloudInput & { expectedVersion?: number }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'quest_group.update',
        getResultReference: (g) => g.id,
      },
      async () => {
        const existing = await tx.getQuestGroup(groupId);
        if (!existing) throw new NotFoundError('Quest group not found.');

        const updated = await tx.putQuestGroup(
          {
            ...existing,
            title: input.title.trim(),
            description: input.description.trim(),
            categoryId: input.categoryId,
            bonusXp: Math.max(0, Math.round(input.bonusXp)),
            updatedAt: nowIsoUtc(),
          },
          input.expectedVersion
        );

        const items: QuestGroupItemRecord[] = input.questIds.map((qId, idx) => ({
          id: generateUuid(),
          groupId,
          questId: qId,
          sortOrder: idx,
        }));
        await tx.replaceQuestGroupItems(groupId, items);

        return updated;
      }
    )
  );
}

export async function changeQuestGroupStatusCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  groupId: string,
  status: EntityStatus,
  expectedVersion?: number
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'quest_group.status',
        getResultReference: (g) => g.id,
      },
      async () => {
        const existing = await tx.getQuestGroup(groupId);
        if (!existing) throw new NotFoundError('Quest group not found.');

        return tx.putQuestGroup(
          {
            ...existing,
            status,
            updatedAt: nowIsoUtc(),
          },
          expectedVersion
        );
      }
    )
  );
}

export async function toggleRestDayCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  dayKey: string
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'day.rest_toggle',
        getResultReference: (d) => d.id,
      },
      async () => {
        const now = nowIsoUtc();
        const { settings } = await ensureDefaultsInTx(tx, now);
        const { timezone } = getSafeBoundary(settings);
        const existing = await tx.getDailyRecordByDayKey(dayKey);
        const nextIsRest = !(existing?.isRestDay ?? false);

        const record = await tx.putDailyRecord({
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
        });

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'daily.rest_toggled',
            entityType: 'daily_record',
            entityId: record.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: dayKey,
            timezone,
            data: { dayKey, isRestDay: nextIsRest },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        return record;
      }
    )
  );
}

export async function saveDailyReviewCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  input: {
    dayKey: string;
    completedSummary: string;
    wentWell: string;
    learned: string;
    needsAttention: string;
    tomorrowFocus: string;
    mood: string;
    energy: string;
    expectedVersion?: number;
  }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'day.review_save',
        getResultReference: (r) => r.id,
      },
      async () => {
        const now = nowIsoUtc();
        const { settings } = await ensureDefaultsInTx(tx, now);
        const { timezone } = getSafeBoundary(settings);
        const existingReview = await tx.getDailyReviewByDayKey(input.dayKey);

        const saved = await tx.putDailyReview(
          {
            id: existingReview?.id ?? generateUuid(),
            dayKey: input.dayKey,
            completedSummary: input.completedSummary.trim(),
            wentWell: input.wentWell.trim(),
            learned: input.learned.trim(),
            needsAttention: input.needsAttention.trim(),
            tomorrowFocus: input.tomorrowFocus.trim(),
            mood: input.mood.trim(),
            energy: input.energy.trim(),
            version: existingReview?.version ?? 1,
            createdAt: existingReview?.createdAt ?? now,
            updatedAt: now,
          },
          input.expectedVersion
        );

        const existingDaily = await tx.getDailyRecordByDayKey(input.dayKey);
        const summaryLine =
          saved.wentWell || saved.learned || saved.tomorrowFocus || saved.completedSummary;

        await tx.putDailyRecord({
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
        });

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'daily_review.saved',
            entityType: 'daily_review',
            entityId: saved.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: input.dayKey,
            timezone,
            data: {
              dayKey: input.dayKey,
              mood: saved.mood || null,
              energy: saved.energy || null,
              updatedExisting: Boolean(existingReview),
            },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        return saved;
      }
    )
  );
}

export async function getCloudHistory(
  store: CloudDataStore,
  userId: string,
  filter?: { dayKey?: string; type?: string; entityType?: string; limit?: number }
) {
  const dataset = await store.loadCoreDataset(userId);
  let events = [...dataset.activityEvents];
  if (filter?.dayKey) {
    events = events.filter((e) => e.ascensionDayKey === filter.dayKey);
  }
  if (filter?.type) {
    events = events.filter((e) => e.type === filter.type);
  }
  if (filter?.entityType) {
    events = events.filter((e) => e.entityType === filter.entityType);
  }
  events.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  if (filter?.limit && filter.limit > 0) {
    events = events.slice(0, filter.limit);
  }

  let xpTransactions = [...dataset.xpTransactions];
  if (filter?.dayKey) {
    xpTransactions = xpTransactions.filter((t) => t.ascensionDayKey === filter.dayKey);
  }
  xpTransactions.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

  return {
    activityEvents: events,
    xpTransactions,
    totalXp: computeTotalXpFromLedger(dataset.xpTransactions),
  };
}

export async function exportCloudBundle(
  store: CloudDataStore,
  userId: string
): Promise<AscendExportBundle> {
  const dataset = await store.loadCoreDataset(userId);
  const exportedAt = nowIsoUtc();

  return {
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt,
    appVersion: APP_VERSION,
    payload: {
      profiles: dataset.profile ? [dataset.profile] : [],
      settings: dataset.settings ? [dataset.settings] : [],
      categories: dataset.categories,
      attributes: dataset.attributes,
      habits: dataset.habits,
      habitCompletions: dataset.habitCompletions,
      quests: dataset.quests,
      questChecklistItems: dataset.questChecklistItems,
      questDailyChecklistProgress: dataset.questDailyChecklistProgress,
      questCompletions: dataset.questCompletions,
      questGroups: dataset.questGroups,
      questGroupItems: dataset.questGroupItems,
      questGroupBonusAwards: dataset.questGroupBonusAwards,
      xpTransactions: dataset.xpTransactions,
      attributeTransactions: dataset.attributeTransactions,
      activityEvents: dataset.activityEvents,
      dailyRecords: dataset.dailyRecords,
      dailyReviews: dataset.dailyReviews,
      migrationArchives: dataset.migrationArchives,
    },
  };
}

export interface AdoptLocalResult {
  addedRecords: number;
  skippedExisting: number;
  preservedJourneyStartDate: string | null;
  totalXpAfterAdoption: number;
}

/**
 * Safely merges or initializes the owner's cloud database from a local V1 bundle
 * (`ascend_v1_db` and any archived `ascend_khata_v1` payload), preserving every timestamp,
 * nullable `occurredAt`, XP ledger entry, attribute ledger entry, and daily streak history.
 */
export async function adoptLocalBundleCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  params: {
    bundle: AscendExportBundle;
    sourceLabel?: string;
  }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'migration.adopt_local',
        getResultReference: () => params.sourceLabel ?? 'local-v1',
      },
      async (): Promise<AdoptLocalResult> => {
        const now = nowIsoUtc();
        const p = params.bundle.payload;
        let addedRecords = 0;

        const existingSettings = await tx.getSettings();
        const incomingSettings = p.settings[0];
        const effectiveSettings = existingSettings
          ? existingSettings
          : await tx.upsertSettings(incomingSettings ?? buildDefaultSettings({ updatedAt: now }));

        // If cloud profile hasn't completed onboarding yet and local has settings, adopt local settings too.
        const existingProfile = await tx.getProfile();
        if (incomingSettings && existingProfile && !existingProfile.onboardingCompleted) {
          await tx.upsertProfile(existingProfile); // no-op probe
          await tx.upsertSettings({
            ...effectiveSettings,
            timezone: incomingSettings.timezone,
            dayBoundaryTime: incomingSettings.dayBoundaryTime,
            qualifyingDayRule: incomingSettings.qualifyingDayRule,
            qualifyingMinXp: incomingSettings.qualifyingMinXp,
            theme: incomingSettings.theme,
            soundEnabled: incomingSettings.soundEnabled,
            updatedAt: now,
          });
        }

        const incomingProfile = p.profiles[0];
        let preservedStartDate =
          existingProfile?.journeyStartDate ?? incomingProfile?.journeyStartDate ?? null;

        if (incomingProfile) {
          const earliestStartDate =
            existingProfile?.journeyStartDate &&
            incomingProfile.journeyStartDate &&
            existingProfile.journeyStartDate < incomingProfile.journeyStartDate &&
            existingProfile.onboardingCompleted
              ? existingProfile.journeyStartDate
              : incomingProfile.journeyStartDate;

          const earliestStartAt =
            existingProfile?.journeyStartAt &&
            incomingProfile.journeyStartAt &&
            existingProfile.journeyStartAt < incomingProfile.journeyStartAt &&
            existingProfile.onboardingCompleted
              ? existingProfile.journeyStartAt
              : incomingProfile.journeyStartAt;

          preservedStartDate = earliestStartDate;

          await tx.upsertProfile({
            id: existingProfile?.id ?? incomingProfile.id ?? `${userId}:profile`,
            displayName:
              (existingProfile?.onboardingCompleted && existingProfile.displayName) ||
              incomingProfile.displayName ||
              existingProfile?.displayName ||
              '',
            avatarAccent:
              existingProfile?.avatarAccent ?? incomingProfile.avatarAccent ?? '#38bdf8',
            createdAt: incomingProfile.createdAt,
            journeyStartAt: earliestStartAt,
            journeyStartDate: earliestStartDate,
            timezone: incomingProfile.timezone || effectiveSettings.timezone,
            createdWithAppVersion: incomingProfile.createdWithAppVersion,
            onboardingCompleted: true,
            activityManagementMode: existingProfile?.activityManagementMode ?? 'manual',
            accountabilityMode: existingProfile?.accountabilityMode ?? 'balanced',
            weeklyReviewMode: existingProfile?.weeklyReviewMode ?? 'both',
            focusDomains: existingProfile?.focusDomains ?? [],
            updatedAt: now,
          });
          addedRecords++;
        } else if (
          existingProfile &&
          !existingProfile.onboardingCompleted &&
          (p.habits.length > 0 || p.quests.length > 0)
        ) {
          await tx.upsertProfile({
            ...existingProfile,
            onboardingCompleted: true,
            updatedAt: now,
          });
        }

        addedRecords += await tx.insertCategoriesIfMissing(p.categories);
        if (p.attributes.length > 0 && (await tx.listAttributes()).length === 0) {
          await tx.putAttributes(p.attributes);
          addedRecords += p.attributes.length;
        }
        addedRecords += await tx.insertHabitsIfMissing(p.habits);
        addedRecords += await tx.insertHabitCompletionsIfMissing(p.habitCompletions);
        addedRecords += await tx.insertQuestsIfMissing(p.quests);
        addedRecords += await tx.insertQuestChecklistItemsIfMissing(p.questChecklistItems);
        addedRecords += await tx.insertQuestDailyProgressIfMissing(p.questDailyChecklistProgress);
        addedRecords += await tx.insertQuestCompletionsIfMissing(p.questCompletions);
        addedRecords += await tx.insertQuestGroupsIfMissing(p.questGroups);
        addedRecords += await tx.insertQuestGroupItemsIfMissing(p.questGroupItems);
        addedRecords += await tx.insertQuestGroupBonusAwardsIfMissing(p.questGroupBonusAwards);
        addedRecords += await tx.insertXpTransactions(p.xpTransactions);
        addedRecords += await tx.insertAttributeTransactions(p.attributeTransactions);
        addedRecords += await tx.insertActivityEvents(
          p.activityEvents.map((event) => ({
            ...event,
            type: event.type as ActivityEventRecord['type'],
          }))
        );
        addedRecords += await tx.upsertDailyRecordsMerge(p.dailyRecords);
        addedRecords += await tx.insertDailyReviewsIfMissing(p.dailyReviews);

        for (const archive of p.migrationArchives) {
          await tx.upsertMigrationArchive(archive);
          addedRecords++;
        }

        await ensureDefaultsInTx(tx, now);
        await syncAttributesInTx(tx, now);
        const adoptedSettings = (await tx.getSettings())!;
        const adoptedBoundary = getSafeBoundary(adoptedSettings);
        await syncExpandedSystemsInTx(
          tx,
          userId,
          now,
          getCurrentAscensionDayKey(
            adoptedBoundary.timezone,
            adoptedBoundary.dayBoundaryTime,
            new Date(now)
          ),
          adoptedSettings
        );

        const totalIncomingCount =
          p.categories.length +
          p.habits.length +
          p.habitCompletions.length +
          p.quests.length +
          p.questChecklistItems.length +
          p.questCompletions.length +
          p.questGroups.length +
          p.xpTransactions.length +
          p.attributeTransactions.length +
          p.activityEvents.length +
          p.dailyRecords.length +
          p.dailyReviews.length +
          p.migrationArchives.length;

        const skippedExisting = Math.max(0, totalIncomingCount - addedRecords);
        const finalSettings = await tx.getSettings();
        const { timezone, dayBoundaryTime } = getSafeBoundary(finalSettings);

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'data.migrated',
            entityType: 'database',
            entityId: 'local-v1-adoption',
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: getCurrentAscensionDayKey(timezone, dayBoundaryTime, new Date(now)),
            timezone,
            data: {
              sourceLabel: params.sourceLabel ?? 'local-v1',
              addedRecords,
              skippedExisting,
              habitsAdopted: p.habits.length,
              questsAdopted: p.quests.length,
              preservedJourneyStartDate: preservedStartDate,
            },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        const totalXpAfterAdoption = computeTotalXpFromLedger(await tx.listXpTransactions());

        return {
          addedRecords,
          skippedExisting,
          preservedJourneyStartDate: preservedStartDate,
          totalXpAfterAdoption,
        };
      }
    )
  );
}
