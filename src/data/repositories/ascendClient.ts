import { getDb } from '../db/database';
import {
  deleteReminderCloud,
  patchDungeonStatusCloud,
  patchReminderCloud,
  patchRewardStatusCloud,
  patchSkillStatusCloud,
  postDungeonCheckpointAdvanceCloud,
  postDungeonStartCloud,
  postReminderCreateCloud,
  postReminderEventCloud,
  postRewardCreateCloud,
  postSkillCloud,
  postSkillCustomTaskToggleCloud,
  postSkillStageActivityCloud,
  postSkillStageCompleteCloud,
  putWeeklyReviewCloud,
} from '../cloud/expandedApiClient';
import {
  inspectLegacyKhataStorage,
  migrateLegacyKhataData,
  type LegacyMigrationResult,
  type LegacyStorageInspection,
} from '../db/migrations/legacyKhataMigration';
import {
  buildDefaultAttributes,
  buildDefaultCategories,
  buildDefaultSettings,
  ensureBaseDefaults,
  initializeJourneyProfile,
  type InitializeJourneyInput,
} from '../db/seed';
import { buildExportBundle, triggerJsonDownload } from '../export/exportService';
import {
  applyValidatedImport,
  parseAndValidateImportJson,
  type ImportExecutionResult,
  type ImportMode,
  type ParsedImportResult,
} from '../import/importService';
import {
  changeHabitStatus,
  completeHabit,
  createHabit,
  reverseHabitCompletion,
  updateHabit,
  type CompleteHabitParams,
  type CompleteHabitResult,
  type CreateHabitInput,
  type ReversalResult,
} from './habitRepository';
import {
  changeQuestGroupStatus,
  changeQuestStatus,
  completeQuest,
  createQuest,
  createQuestGroup,
  reverseQuestCompletion,
  toggleQuestChecklistItem,
  updateQuest,
  updateQuestGroup,
  type CompleteQuestParams,
  type CompleteQuestResult,
  type CreateQuestGroupInput,
  type CreateQuestInput,
} from './questRepository';
import {
  createCategory,
  resetAllApplicationData,
  saveDailyReview,
  toggleRestDay,
  updateCategory,
  updateProfileAndSettings,
  type SaveDailyReviewInput,
  type SettingsUpdateOutcome,
  type UpdateProfileSettingsInput,
} from './profileSettingsRepository';
import {
  fetchBootstrapSnapshot,
  getExportBundleCloud,
  patchCategoryCloud,
  patchHabitStatusCloud,
  patchQuestGroupStatusCloud,
  patchQuestStatusCloud,
  postAdoptLocalCloud,
  postCategoryCloud,
  postHabitCloud,
  postHabitCompleteCloud,
  postHabitReverseCloud,
  postQuestChecklistToggleCloud,
  postQuestCloud,
  postQuestCompleteCloud,
  postQuestGroupCloud,
  postQuestReverseCloud,
  postRestToggleCloud,
  putDailyReviewCloud,
  putHabitCloud,
  putProfileSettingsCloud,
  putQuestCloud,
  putQuestGroupCloud,
  type AdoptLocalApiResult,
} from '../cloud/cloudApiClient';
import { getCurrentAscensionDayKey } from '@/domain/dates/ascendDates';
import {
  DEFAULT_DAY_BOUNDARY_TIME,
  DEFAULT_QUALIFYING_MIN_XP,
  DEFAULT_TIMEZONE,
} from '@/domain/progression/progressionConfig';
import {
  computeTotalXpFromLedger,
  deriveAllAttributesProgress,
  deriveLevelProgress,
} from '@/domain/progression/progression';
import { computeOverallStreaks, type OverallStreakSummary } from '@/domain/rules/streakRules';
import type {
  AchievementRecord,
  AchievementUnlockRecord,
  ActivityEventRecord,
  AttributeProgressState,
  AttributeRecord,
  AttributeTransactionRecord,
  CategoryRecord,
  DailyRecord,
  DailyReviewRecord,
  DungeonActivityLinkRecord,
  DungeonCheckpointRecord,
  DungeonInstanceRecord,
  DungeonTemplateRecord,
  EntityStatus,
  HabitCompletionRecord,
  HabitRecord,
  LevelProgressState,
  MigrationArchiveRecord,
  MilestoneRecord,
  NotificationEventRecord,
  ProfileRecord,
  QuestChecklistItemRecord,
  QuestCompletionRecord,
  QuestDailyChecklistProgressRecord,
  QuestGroupBonusAwardRecord,
  QuestGroupItemRecord,
  QuestGroupRecord,
  QuestRecord,
  QuestStatus,
  ReminderRecord,
  RewardRecord,
  SettingsRecord,
  SkillRecord,
  SkillStageActivityRecord,
  SkillStageProgressRecord,
  SkillStageRecord,
  WeeklyReviewRecord,
  XpTransactionRecord,
} from '@/domain/types';
import type { AscendExportBundle } from '@/domain/validation/schemas';

export type { OverallStreakSummary } from '@/domain/rules/streakRules';

export type AscendTransportMode = 'cloud' | 'local';

let transportModeOverride: AscendTransportMode | null = null;

/**
 * Resolves the active persistence transport (`cloud` in real browser sessions, `local` inside
 * Vitest unit/UI tests unless explicitly overridden with `setAscendTransportModeForTesting`).
 */
export function getAscendTransportMode(): AscendTransportMode {
  if (transportModeOverride) {
    return transportModeOverride;
  }
  if (import.meta.env.MODE === 'test') {
    return 'local';
  }
  return 'cloud';
}

export function setAscendTransportModeForTesting(mode: AscendTransportMode | null): void {
  transportModeOverride = mode;
}

export interface AscendSnapshot {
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
  weeklyReviews?: WeeklyReviewRecord[];
  migrationArchives: MigrationArchiveRecord[];
  skills?: SkillRecord[];
  skillStages?: SkillStageRecord[];
  skillStageActivities?: SkillStageActivityRecord[];
  skillStageProgress?: SkillStageProgressRecord[];
  dungeonTemplates?: DungeonTemplateRecord[];
  dungeonInstances?: DungeonInstanceRecord[];
  dungeonCheckpoints?: DungeonCheckpointRecord[];
  dungeonActivityLinks?: DungeonActivityLinkRecord[];
  achievements?: AchievementRecord[];
  achievementUnlocks?: AchievementUnlockRecord[];
  milestones?: MilestoneRecord[];
  rewards?: RewardRecord[];
  reminders?: ReminderRecord[];
  notificationEvents?: NotificationEventRecord[];
  levelProgress: LevelProgressState;
  streaks: OverallStreakSummary;
}

/**
 * Loads a read-only snapshot from the local browser IndexedDB (`ascend_v1_db`).
 * Kept strictly read-only because Dexie `useLiveQuery` forbids write transactions inside queriers.
 */
export async function loadLocalAscendSnapshot(): Promise<AscendSnapshot> {
  const db = getDb();

  const [
    profiles,
    settingsRow,
    categoriesRows,
    attributesRows,
    habits,
    habitCompletions,
    quests,
    questChecklistItems,
    questDailyChecklistProgress,
    questCompletions,
    questGroups,
    questGroupItems,
    questGroupBonusAwards,
    xpTransactions,
    attributeTransactions,
    activityEvents,
    dailyRecords,
    dailyReviews,
    migrationArchives,
  ] = await Promise.all([
    db.profiles.toArray(),
    db.settings.get('default'),
    db.categories.orderBy('sortOrder').toArray(),
    db.attributes.toArray(),
    db.habits.toArray(),
    db.habitCompletions.toArray(),
    db.quests.toArray(),
    db.questChecklistItems.toArray(),
    db.questDailyChecklistProgress.toArray(),
    db.questCompletions.toArray(),
    db.questGroups.toArray(),
    db.questGroupItems.toArray(),
    db.questGroupBonusAwards.toArray(),
    db.xpTransactions.toArray(),
    db.attributeTransactions.toArray(),
    db.activityEvents.toArray(),
    db.dailyRecords.toArray(),
    db.dailyReviews.toArray(),
    db.migrationArchives.toArray(),
  ]);

  const fallbackNow = new Date().toISOString();
  const profile = profiles[0] ?? null;
  const settings: SettingsRecord =
    settingsRow ??
    buildDefaultSettings({
      timezone: DEFAULT_TIMEZONE,
      dayBoundaryTime: DEFAULT_DAY_BOUNDARY_TIME,
      updatedAt: fallbackNow,
    });
  const categories =
    categoriesRows.length > 0 ? categoriesRows : buildDefaultCategories(fallbackNow);
  const attributes =
    attributesRows.length > 0 ? attributesRows : buildDefaultAttributes(fallbackNow);

  const currentDayKey = getCurrentAscensionDayKey(settings.timezone, settings.dayBoundaryTime);
  const totalXp = computeTotalXpFromLedger(xpTransactions);
  const levelProgress = deriveLevelProgress(totalXp);
  const attributeProgress = deriveAllAttributesProgress(attributeTransactions);
  const streaks = computeOverallStreaks(dailyRecords, currentDayKey, profile?.journeyStartDate);

  return {
    initialized: Boolean(profile),
    profile,
    settings,
    currentDayKey,
    categories,
    attributes,
    attributeProgress,
    habits,
    habitCompletions,
    quests,
    questChecklistItems,
    questDailyChecklistProgress,
    questCompletions,
    questGroups,
    questGroupItems,
    questGroupBonusAwards,
    xpTransactions,
    attributeTransactions,
    activityEvents,
    dailyRecords,
    dailyReviews,
    migrationArchives,
    levelProgress,
    streaks,
  };
}

export async function loadAscendSnapshot(): Promise<AscendSnapshot> {
  if (getAscendTransportMode() === 'cloud') {
    return fetchBootstrapSnapshot();
  }
  return loadLocalAscendSnapshot();
}

export const ascendClient = {
  ensureDefaults: (): Promise<void> => ensureBaseDefaults(getDb()),

  inspectLegacyStorage: (): Promise<LegacyStorageInspection> => inspectLegacyKhataStorage(getDb()),

  migrateLegacyStorage: (timezone?: string): Promise<LegacyMigrationResult> =>
    migrateLegacyKhataData(getDb(), undefined, timezone),

  initializeJourney: async (input: InitializeJourneyInput) => {
    if (getAscendTransportMode() === 'cloud') {
      const outcome = await putProfileSettingsCloud({
        displayName: input.displayName,
        avatarAccent: input.avatarAccent,
        timezone: input.timezone,
        dayBoundaryTime: input.dayBoundaryTime,
        qualifyingDayRule: 'at_least_one_completion',
        qualifyingMinXp: DEFAULT_QUALIFYING_MIN_XP,
        theme: input.theme,
        soundEnabled: false,
        onboardingCompleted: true,
        activityManagementMode: input.activityManagementMode,
        accountabilityMode: input.accountabilityMode,
        weeklyReviewMode: input.weeklyReviewMode,
        focusDomains: input.focusDomains,
        preservedJourneyStartDate: input.preservedJourneyStartDate ?? null,
      });
      return {
        profile: undefined,
        settings: outcome.settings,
      };
    }
    return initializeJourneyProfile(getDb(), input);
  },

  createHabit: (input: CreateHabitInput): Promise<HabitRecord> =>
    getAscendTransportMode() === 'cloud' ? postHabitCloud(input) : createHabit(getDb(), input),

  updateHabit: (habitId: string, input: CreateHabitInput): Promise<HabitRecord> =>
    getAscendTransportMode() === 'cloud'
      ? putHabitCloud(habitId, input)
      : updateHabit(getDb(), habitId, input),

  changeHabitStatus: (habitId: string, status: EntityStatus): Promise<HabitRecord> =>
    getAscendTransportMode() === 'cloud'
      ? patchHabitStatusCloud(habitId, status)
      : changeHabitStatus(getDb(), habitId, status),

  completeHabit: (params: CompleteHabitParams): Promise<CompleteHabitResult> =>
    getAscendTransportMode() === 'cloud'
      ? postHabitCompleteCloud(params)
      : completeHabit(getDb(), params),

  reverseHabitCompletion: (completionId: string, reasonNote?: string): Promise<ReversalResult> =>
    getAscendTransportMode() === 'cloud'
      ? postHabitReverseCloud(completionId, reasonNote)
      : reverseHabitCompletion(getDb(), completionId, reasonNote),

  createQuest: (input: CreateQuestInput): Promise<QuestRecord> =>
    getAscendTransportMode() === 'cloud' ? postQuestCloud(input) : createQuest(getDb(), input),

  updateQuest: (questId: string, input: CreateQuestInput): Promise<QuestRecord> =>
    getAscendTransportMode() === 'cloud'
      ? putQuestCloud(questId, input)
      : updateQuest(getDb(), questId, input),

  changeQuestStatus: (questId: string, status: QuestStatus): Promise<QuestRecord> =>
    getAscendTransportMode() === 'cloud'
      ? patchQuestStatusCloud(questId, status)
      : changeQuestStatus(getDb(), questId, status),

  toggleChecklistItem: (questId: string, itemId: string, dayKey?: string): Promise<void> =>
    getAscendTransportMode() === 'cloud'
      ? postQuestChecklistToggleCloud(questId, itemId, dayKey)
      : toggleQuestChecklistItem(getDb(), questId, itemId, dayKey),

  completeQuest: (params: CompleteQuestParams): Promise<CompleteQuestResult> =>
    getAscendTransportMode() === 'cloud'
      ? postQuestCompleteCloud(params)
      : completeQuest(getDb(), params),

  reverseQuestCompletion: (completionId: string, reasonNote?: string): Promise<ReversalResult> =>
    getAscendTransportMode() === 'cloud'
      ? postQuestReverseCloud(completionId, reasonNote)
      : reverseQuestCompletion(getDb(), completionId, reasonNote),

  createQuestGroup: (input: CreateQuestGroupInput): Promise<QuestGroupRecord> =>
    getAscendTransportMode() === 'cloud'
      ? postQuestGroupCloud(input)
      : createQuestGroup(getDb(), input),

  updateQuestGroup: (groupId: string, input: CreateQuestGroupInput): Promise<QuestGroupRecord> =>
    getAscendTransportMode() === 'cloud'
      ? putQuestGroupCloud(groupId, input)
      : updateQuestGroup(getDb(), groupId, input),

  changeQuestGroupStatus: (groupId: string, status: EntityStatus): Promise<void> =>
    getAscendTransportMode() === 'cloud'
      ? patchQuestGroupStatusCloud(groupId, status)
      : changeQuestGroupStatus(getDb(), groupId, status),

  updateSettings: (input: UpdateProfileSettingsInput): Promise<SettingsUpdateOutcome> =>
    getAscendTransportMode() === 'cloud'
      ? putProfileSettingsCloud(input)
      : updateProfileAndSettings(getDb(), input),

  createCategory: (input: { name: string; color: string }): Promise<CategoryRecord> =>
    getAscendTransportMode() === 'cloud'
      ? postCategoryCloud(input)
      : createCategory(getDb(), input),

  updateCategory: (
    categoryId: string,
    patch: { name?: string; color?: string; status?: 'active' | 'archived' }
  ): Promise<CategoryRecord> =>
    getAscendTransportMode() === 'cloud'
      ? patchCategoryCloud(categoryId, patch)
      : updateCategory(getDb(), categoryId, patch),

  toggleRestDay: (dayKey: string): Promise<DailyRecord> =>
    getAscendTransportMode() === 'cloud'
      ? postRestToggleCloud(dayKey)
      : toggleRestDay(getDb(), dayKey),

  saveDailyReview: (input: SaveDailyReviewInput): Promise<DailyReviewRecord> =>
    getAscendTransportMode() === 'cloud'
      ? putDailyReviewCloud(input)
      : saveDailyReview(getDb(), input),

  exportDatabaseJson: async (): Promise<{ bundle: AscendExportBundle; filename: string }> => {
    const bundle =
      getAscendTransportMode() === 'cloud'
        ? await getExportBundleCloud()
        : await buildExportBundle(getDb(), true);
    const snapshotDay = getCurrentAscensionDayKey();
    return {
      bundle,
      filename: `ascend-${getAscendTransportMode() === 'cloud' ? 'cloud' : 'v1'}-backup-${snapshotDay}.json`,
    };
  },

  exportLocalIndexedDbBackup: async (): Promise<{
    bundle: AscendExportBundle;
    filename: string;
  }> => {
    const bundle = await buildExportBundle(getDb(), false);
    const snapshotDay = getCurrentAscensionDayKey();
    return {
      bundle,
      filename: `ascend-v1-local-backup-${snapshotDay}.json`,
    };
  },

  downloadJsonBackup: (filename: string, payload: unknown): void => {
    triggerJsonDownload(filename, payload);
  },

  parseImportJson: (rawText: string): ParsedImportResult => parseAndValidateImportJson(rawText),

  applyImport: async (
    bundle: AscendExportBundle,
    mode: ImportMode
  ): Promise<ImportExecutionResult> => {
    if (getAscendTransportMode() === 'cloud') {
      if (mode === 'replace') {
        throw new Error(
          'Cloud mode supports safe non-destructive merge imports only so existing synced history is protected.'
        );
      }
      const res = await postAdoptLocalCloud(bundle, 'json-backup-merge');
      return {
        addedRecords: res.addedRecords,
        skippedExisting: res.skippedExisting,
      };
    }
    return applyValidatedImport(getDb(), bundle, mode);
  },

  adoptLocalBundle: (
    bundle: AscendExportBundle,
    sourceLabel = 'local-browser-v1'
  ): Promise<AdoptLocalApiResult> => postAdoptLocalCloud(bundle, sourceLabel),

  resetAllData: async (): Promise<void> => {
    if (getAscendTransportMode() === 'cloud') {
      throw new Error(
        'Cloud history reset cannot be triggered directly from the client UI. Export a backup first or manage the Postgres database via server CLI.'
      );
    }
    return resetAllApplicationData(getDb());
  },

  // Expanded Cloud Complete Personal Edition APIs
  createSkill: postSkillCloud,
  updateSkillStatus: patchSkillStatusCloud,
  linkSkillStageActivity: postSkillStageActivityCloud,
  toggleSkillCustomTask: postSkillCustomTaskToggleCloud,
  completeSkillStage: postSkillStageCompleteCloud,

  startDungeon: postDungeonStartCloud,
  advanceDungeonCheckpoint: postDungeonCheckpointAdvanceCloud,
  changeDungeonStatus: patchDungeonStatusCloud,

  createReward: postRewardCreateCloud,
  updateRewardStatus: patchRewardStatusCloud,

  saveWeeklyReview: putWeeklyReviewCloud,

  createReminder: postReminderCreateCloud,
  updateReminder: patchReminderCloud,
  deleteReminder: deleteReminderCloud,
  recordReminderEvent: postReminderEventCloud,
};
