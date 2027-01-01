import { getDb } from '../db/database';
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
import { getCurrentAscensionDayKey } from '@/domain/dates/ascendDates';
import {
  DEFAULT_DAY_BOUNDARY_TIME,
  DEFAULT_TIMEZONE,
} from '@/domain/progression/progressionConfig';
import {
  computeTotalXpFromLedger,
  deriveAllAttributesProgress,
  deriveLevelProgress,
} from '@/domain/progression/progression';
import { computeOverallStreaks, type OverallStreakSummary } from '@/domain/rules/streakRules';
import type {
  ActivityEventRecord,
  AttributeProgressState,
  AttributeRecord,
  AttributeTransactionRecord,
  CategoryRecord,
  DailyRecord,
  DailyReviewRecord,
  EntityStatus,
  HabitCompletionRecord,
  HabitRecord,
  LevelProgressState,
  MigrationArchiveRecord,
  ProfileRecord,
  QuestChecklistItemRecord,
  QuestCompletionRecord,
  QuestDailyChecklistProgressRecord,
  QuestGroupBonusAwardRecord,
  QuestGroupItemRecord,
  QuestGroupRecord,
  QuestRecord,
  QuestStatus,
  SettingsRecord,
  XpTransactionRecord,
} from '@/domain/types';
import type { AscendExportBundle } from '@/domain/validation/schemas';

export type { OverallStreakSummary } from '@/domain/rules/streakRules';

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
  migrationArchives: MigrationArchiveRecord[];
  levelProgress: LevelProgressState;
  streaks: OverallStreakSummary;
}

/**
 * Loads a complete read-only snapshot of all ASCEND stores for reactive UI rendering.
 * Kept strictly read-only because Dexie `useLiveQuery` forbids write transactions inside queriers.
 */
export async function loadAscendSnapshot(): Promise<AscendSnapshot> {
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

export const ascendClient = {
  ensureDefaults: (): Promise<void> => ensureBaseDefaults(getDb()),

  inspectLegacyStorage: (): Promise<LegacyStorageInspection> => inspectLegacyKhataStorage(getDb()),

  migrateLegacyStorage: (timezone?: string): Promise<LegacyMigrationResult> =>
    migrateLegacyKhataData(getDb(), undefined, timezone),

  initializeJourney: (input: InitializeJourneyInput) => initializeJourneyProfile(getDb(), input),

  createHabit: (input: CreateHabitInput): Promise<HabitRecord> => createHabit(getDb(), input),

  updateHabit: (habitId: string, input: CreateHabitInput): Promise<HabitRecord> =>
    updateHabit(getDb(), habitId, input),

  changeHabitStatus: (habitId: string, status: EntityStatus): Promise<HabitRecord> =>
    changeHabitStatus(getDb(), habitId, status),

  completeHabit: (params: CompleteHabitParams): Promise<CompleteHabitResult> =>
    completeHabit(getDb(), params),

  reverseHabitCompletion: (completionId: string, reasonNote?: string): Promise<ReversalResult> =>
    reverseHabitCompletion(getDb(), completionId, reasonNote),

  createQuest: (input: CreateQuestInput): Promise<QuestRecord> => createQuest(getDb(), input),

  updateQuest: (questId: string, input: CreateQuestInput): Promise<QuestRecord> =>
    updateQuest(getDb(), questId, input),

  changeQuestStatus: (questId: string, status: QuestStatus): Promise<QuestRecord> =>
    changeQuestStatus(getDb(), questId, status),

  toggleChecklistItem: (questId: string, itemId: string, dayKey?: string): Promise<void> =>
    toggleQuestChecklistItem(getDb(), questId, itemId, dayKey),

  completeQuest: (params: CompleteQuestParams): Promise<CompleteQuestResult> =>
    completeQuest(getDb(), params),

  reverseQuestCompletion: (completionId: string, reasonNote?: string): Promise<ReversalResult> =>
    reverseQuestCompletion(getDb(), completionId, reasonNote),

  createQuestGroup: (input: CreateQuestGroupInput): Promise<QuestGroupRecord> =>
    createQuestGroup(getDb(), input),

  updateQuestGroup: (groupId: string, input: CreateQuestGroupInput): Promise<QuestGroupRecord> =>
    updateQuestGroup(getDb(), groupId, input),

  changeQuestGroupStatus: (groupId: string, status: EntityStatus): Promise<void> =>
    changeQuestGroupStatus(getDb(), groupId, status),

  updateSettings: (input: UpdateProfileSettingsInput): Promise<SettingsUpdateOutcome> =>
    updateProfileAndSettings(getDb(), input),

  createCategory: (input: { name: string; color: string }): Promise<CategoryRecord> =>
    createCategory(getDb(), input),

  updateCategory: (
    categoryId: string,
    patch: { name?: string; color?: string; status?: 'active' | 'archived' }
  ): Promise<CategoryRecord> => updateCategory(getDb(), categoryId, patch),

  toggleRestDay: (dayKey: string): Promise<DailyRecord> => toggleRestDay(getDb(), dayKey),

  saveDailyReview: (input: SaveDailyReviewInput): Promise<DailyReviewRecord> =>
    saveDailyReview(getDb(), input),

  exportDatabaseJson: async (): Promise<{ bundle: AscendExportBundle; filename: string }> => {
    const bundle = await buildExportBundle(getDb(), true);
    const snapshotDay = getCurrentAscensionDayKey();
    return {
      bundle,
      filename: `ascend-v1-backup-${snapshotDay}.json`,
    };
  },

  downloadJsonBackup: (filename: string, payload: unknown): void => {
    triggerJsonDownload(filename, payload);
  },

  parseImportJson: (rawText: string): ParsedImportResult => parseAndValidateImportJson(rawText),

  applyImport: (bundle: AscendExportBundle, mode: ImportMode): Promise<ImportExecutionResult> =>
    applyValidatedImport(getDb(), bundle, mode),

  resetAllData: (): Promise<void> => resetAllApplicationData(getDb()),
};
