import type {
  AchievementRecord,
  AchievementUnlockRecord,
  ActivityEventRecord,
  AttributeRecord,
  AttributeTransactionRecord,
  CategoryRecord,
  DailyRecord,
  DailyReviewRecord,
  DungeonActivityLinkRecord,
  DungeonCheckpointRecord,
  DungeonInstanceRecord,
  DungeonTemplateRecord,
  HabitCompletionRecord,
  HabitRecord,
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

export interface ProcessedActionRecord {
  actionId: string;
  operation: string;
  resultReference: string;
  resultPayload: unknown;
  processedAt: string;
}

export interface CoreUserDataset {
  profile: ProfileRecord | null;
  settings: SettingsRecord | null;
  categories: CategoryRecord[];
  attributes: AttributeRecord[];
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
}

/**
 * Scoped transactional data-access contract implemented both by Prisma (production Postgres)
 * and by in-memory stores inside deterministic API integration tests.
 */
export interface CloudTxContext {
  readonly userId: string;

  findProcessedAction(actionId: string): Promise<ProcessedActionRecord | null>;
  saveProcessedAction(input: {
    actionId: string;
    operation: string;
    resultReference: string;
    resultPayload: unknown;
  }): Promise<void>;

  getProfile(): Promise<ProfileRecord | null>;
  upsertProfile(record: ProfileRecord, expectedVersion?: number): Promise<ProfileRecord>;

  getSettings(): Promise<SettingsRecord | null>;
  upsertSettings(record: SettingsRecord, expectedVersion?: number): Promise<SettingsRecord>;

  listCategories(): Promise<CategoryRecord[]>;
  getCategory(id: string): Promise<CategoryRecord | null>;
  putCategory(record: CategoryRecord, expectedVersion?: number): Promise<CategoryRecord>;
  insertCategoriesIfMissing(records: CategoryRecord[]): Promise<number>;

  listAttributes(): Promise<AttributeRecord[]>;
  putAttributes(records: AttributeRecord[]): Promise<void>;
  listAttributeTransactions(): Promise<AttributeTransactionRecord[]>;
  findAttributeTransactionsByXpTxId(xpTransactionId: string): Promise<AttributeTransactionRecord[]>;
  insertAttributeTransactions(records: AttributeTransactionRecord[]): Promise<number>;

  listHabits(): Promise<HabitRecord[]>;
  getHabit(id: string): Promise<HabitRecord | null>;
  putHabit(record: HabitRecord, expectedVersion?: number): Promise<HabitRecord>;
  insertHabitsIfMissing(records: HabitRecord[]): Promise<number>;

  listHabitCompletions(filter?: {
    habitId?: string;
    dayKey?: string;
  }): Promise<HabitCompletionRecord[]>;
  getHabitCompletion(id: string): Promise<HabitCompletionRecord | null>;
  putHabitCompletion(record: HabitCompletionRecord): Promise<HabitCompletionRecord>;
  insertHabitCompletionsIfMissing(records: HabitCompletionRecord[]): Promise<number>;

  listQuests(): Promise<QuestRecord[]>;
  getQuest(id: string): Promise<QuestRecord | null>;
  putQuest(record: QuestRecord, expectedVersion?: number): Promise<QuestRecord>;
  insertQuestsIfMissing(records: QuestRecord[]): Promise<number>;

  listQuestChecklistItems(questId?: string): Promise<QuestChecklistItemRecord[]>;
  getQuestChecklistItem(id: string): Promise<QuestChecklistItemRecord | null>;
  putQuestChecklistItem(record: QuestChecklistItemRecord): Promise<void>;
  replaceQuestChecklistItems(questId: string, items: QuestChecklistItemRecord[]): Promise<void>;
  insertQuestChecklistItemsIfMissing(records: QuestChecklistItemRecord[]): Promise<number>;

  getQuestDailyProgress(
    questId: string,
    dayKey: string
  ): Promise<QuestDailyChecklistProgressRecord | null>;
  listQuestDailyProgress(): Promise<QuestDailyChecklistProgressRecord[]>;
  putQuestDailyProgress(record: QuestDailyChecklistProgressRecord): Promise<void>;
  insertQuestDailyProgressIfMissing(records: QuestDailyChecklistProgressRecord[]): Promise<number>;

  listQuestCompletions(filter?: {
    questId?: string;
    dayKey?: string;
  }): Promise<QuestCompletionRecord[]>;
  getQuestCompletion(id: string): Promise<QuestCompletionRecord | null>;
  putQuestCompletion(record: QuestCompletionRecord): Promise<QuestCompletionRecord>;
  insertQuestCompletionsIfMissing(records: QuestCompletionRecord[]): Promise<number>;

  listQuestGroups(): Promise<QuestGroupRecord[]>;
  getQuestGroup(id: string): Promise<QuestGroupRecord | null>;
  putQuestGroup(record: QuestGroupRecord, expectedVersion?: number): Promise<QuestGroupRecord>;
  insertQuestGroupsIfMissing(records: QuestGroupRecord[]): Promise<number>;

  listQuestGroupItems(filter?: {
    questId?: string;
    groupId?: string;
  }): Promise<QuestGroupItemRecord[]>;
  replaceQuestGroupItems(groupId: string, items: QuestGroupItemRecord[]): Promise<void>;
  insertQuestGroupItemsIfMissing(records: QuestGroupItemRecord[]): Promise<number>;

  listQuestGroupBonusAwards(): Promise<QuestGroupBonusAwardRecord[]>;
  putQuestGroupBonusAward(record: QuestGroupBonusAwardRecord): Promise<void>;
  insertQuestGroupBonusAwardsIfMissing(records: QuestGroupBonusAwardRecord[]): Promise<number>;

  listXpTransactions(dayKey?: string): Promise<XpTransactionRecord[]>;
  getXpTransaction(id: string): Promise<XpTransactionRecord | null>;
  findXpReversal(originalTransactionId: string): Promise<XpTransactionRecord | null>;
  insertXpTransactions(records: XpTransactionRecord[]): Promise<number>;

  listActivityEvents(filter?: {
    dayKey?: string;
    type?: string;
    entityType?: string;
    limit?: number;
  }): Promise<ActivityEventRecord[]>;
  insertActivityEvents(records: ActivityEventRecord[]): Promise<number>;

  listDailyRecords(): Promise<DailyRecord[]>;
  getDailyRecordByDayKey(dayKey: string): Promise<DailyRecord | null>;
  putDailyRecord(record: DailyRecord): Promise<DailyRecord>;
  upsertDailyRecordsMerge(records: DailyRecord[]): Promise<number>;

  listDailyReviews(): Promise<DailyReviewRecord[]>;
  getDailyReviewByDayKey(dayKey: string): Promise<DailyReviewRecord | null>;
  putDailyReview(record: DailyReviewRecord, expectedVersion?: number): Promise<DailyReviewRecord>;
  insertDailyReviewsIfMissing(records: DailyReviewRecord[]): Promise<number>;

  listWeeklyReviews(): Promise<WeeklyReviewRecord[]>;
  getWeeklyReviewByStartKey(weekStartDayKey: string): Promise<WeeklyReviewRecord | null>;
  putWeeklyReview(
    record: WeeklyReviewRecord,
    expectedVersion?: number
  ): Promise<WeeklyReviewRecord>;

  listMigrationArchives(): Promise<MigrationArchiveRecord[]>;
  upsertMigrationArchive(record: MigrationArchiveRecord): Promise<void>;

  // Expanded Skills
  listSkills(): Promise<SkillRecord[]>;
  getSkill(id: string): Promise<SkillRecord | null>;
  putSkill(record: SkillRecord, expectedVersion?: number): Promise<SkillRecord>;
  listSkillStages(skillId?: string): Promise<SkillStageRecord[]>;
  getSkillStage(id: string): Promise<SkillStageRecord | null>;
  putSkillStage(record: SkillStageRecord, expectedVersion?: number): Promise<SkillStageRecord>;
  listSkillStageActivities(stageId?: string): Promise<SkillStageActivityRecord[]>;
  putSkillStageActivity(record: SkillStageActivityRecord): Promise<void>;
  deleteSkillStageActivity(id: string): Promise<void>;
  listSkillStageProgress(stageId?: string): Promise<SkillStageProgressRecord[]>;
  upsertSkillStageProgress(record: SkillStageProgressRecord): Promise<void>;

  // Expanded Dungeons
  listDungeonTemplates(): Promise<DungeonTemplateRecord[]>;
  insertDungeonTemplatesIfMissing(records: DungeonTemplateRecord[]): Promise<number>;
  listDungeonInstances(): Promise<DungeonInstanceRecord[]>;
  getDungeonInstance(id: string): Promise<DungeonInstanceRecord | null>;
  putDungeonInstance(
    record: DungeonInstanceRecord,
    expectedVersion?: number
  ): Promise<DungeonInstanceRecord>;
  listDungeonCheckpoints(dungeonInstanceId?: string): Promise<DungeonCheckpointRecord[]>;
  getDungeonCheckpoint(id: string): Promise<DungeonCheckpointRecord | null>;
  putDungeonCheckpoint(
    record: DungeonCheckpointRecord,
    expectedVersion?: number
  ): Promise<DungeonCheckpointRecord>;
  listDungeonActivityLinks(dungeonInstanceId?: string): Promise<DungeonActivityLinkRecord[]>;
  putDungeonActivityLink(record: DungeonActivityLinkRecord): Promise<void>;
  deleteDungeonActivityLink(id: string): Promise<void>;

  // Achievements, Milestones & Rewards
  listAchievements(): Promise<AchievementRecord[]>;
  insertAchievementsIfMissing(records: AchievementRecord[]): Promise<number>;
  listAchievementUnlocks(): Promise<AchievementUnlockRecord[]>;
  putAchievementUnlock(record: AchievementUnlockRecord): Promise<void>;
  listMilestones(): Promise<MilestoneRecord[]>;
  insertMilestonesIfMissing(records: MilestoneRecord[]): Promise<number>;
  putMilestone(record: MilestoneRecord): Promise<void>;
  listRewards(): Promise<RewardRecord[]>;
  getReward(id: string): Promise<RewardRecord | null>;
  putReward(record: RewardRecord, expectedVersion?: number): Promise<RewardRecord>;

  // Reminders & Notifications
  listReminders(): Promise<ReminderRecord[]>;
  getReminder(id: string): Promise<ReminderRecord | null>;
  putReminder(record: ReminderRecord, expectedVersion?: number): Promise<ReminderRecord>;
  deleteReminder(id: string): Promise<void>;
  listNotificationEvents(): Promise<NotificationEventRecord[]>;
  insertNotificationEvents(records: NotificationEventRecord[]): Promise<number>;
}

export interface CloudDataStore {
  runInTx<T>(userId: string, fn: (tx: CloudTxContext) => Promise<T>): Promise<T>;
  loadCoreDataset(userId: string): Promise<CoreUserDataset>;
}
