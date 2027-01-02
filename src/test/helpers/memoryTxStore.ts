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
import type {
  CloudDataStore,
  CloudTxContext,
  CoreUserDataset,
  ProcessedActionRecord,
} from '@/server/db/txContext';
import { ConflictError, NotFoundError } from '@/server/lib/errors';

interface UserMemoryBucket extends CoreUserDataset {
  processedActions: ProcessedActionRecord[];
}

function emptyBucket(): UserMemoryBucket {
  return {
    processedActions: [],
    profile: null,
    settings: null,
    categories: [],
    attributes: [],
    habits: [],
    habitCompletions: [],
    quests: [],
    questChecklistItems: [],
    questDailyChecklistProgress: [],
    questCompletions: [],
    questGroups: [],
    questGroupItems: [],
    questGroupBonusAwards: [],
    xpTransactions: [],
    attributeTransactions: [],
    activityEvents: [],
    dailyRecords: [],
    dailyReviews: [],
    weeklyReviews: [],
    migrationArchives: [],
    skills: [],
    skillStages: [],
    skillStageActivities: [],
    skillStageProgress: [],
    dungeonTemplates: [],
    dungeonInstances: [],
    dungeonCheckpoints: [],
    dungeonActivityLinks: [],
    achievements: [],
    achievementUnlocks: [],
    milestones: [],
    rewards: [],
    reminders: [],
    notificationEvents: [],
  };
}

function cloneBucket(bucket: UserMemoryBucket): UserMemoryBucket {
  return structuredClone(bucket);
}

class MemoryTxContext implements CloudTxContext {
  constructor(
    private readonly bucket: UserMemoryBucket,
    readonly userId: string
  ) {}

  async findProcessedAction(actionId: string): Promise<ProcessedActionRecord | null> {
    return this.bucket.processedActions.find((a) => a.actionId === actionId) ?? null;
  }

  async saveProcessedAction(input: {
    actionId: string;
    operation: string;
    resultReference: string;
    resultPayload: unknown;
  }): Promise<void> {
    this.bucket.processedActions.push({
      actionId: input.actionId,
      operation: input.operation,
      resultReference: input.resultReference,
      resultPayload: structuredClone(input.resultPayload),
      processedAt: new Date().toISOString(),
    });
  }

  async getProfile(): Promise<ProfileRecord | null> {
    return this.bucket.profile ? structuredClone(this.bucket.profile) : null;
  }

  async upsertProfile(record: ProfileRecord, expectedVersion?: number): Promise<ProfileRecord> {
    const existing = this.bucket.profile;
    if (existing && expectedVersion !== undefined && (existing.version ?? 1) !== expectedVersion) {
      throw new ConflictError('profile', existing.id, existing.version ?? 1, existing);
    }
    const nextVersion = existing ? (existing.version ?? 1) + 1 : 1;
    const saved: ProfileRecord = { ...structuredClone(record), version: nextVersion };
    this.bucket.profile = saved;
    return structuredClone(saved);
  }

  async getSettings(): Promise<SettingsRecord | null> {
    return this.bucket.settings ? structuredClone(this.bucket.settings) : null;
  }

  async upsertSettings(record: SettingsRecord, expectedVersion?: number): Promise<SettingsRecord> {
    const existing = this.bucket.settings;
    if (existing && expectedVersion !== undefined && (existing.version ?? 1) !== expectedVersion) {
      throw new ConflictError('settings', existing.id, existing.version ?? 1, existing);
    }
    const nextVersion = existing ? (existing.version ?? 1) + 1 : 1;
    const saved: SettingsRecord = { ...structuredClone(record), version: nextVersion };
    this.bucket.settings = saved;
    return structuredClone(saved);
  }

  async listCategories(): Promise<CategoryRecord[]> {
    return [...this.bucket.categories].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async getCategory(id: string): Promise<CategoryRecord | null> {
    return this.bucket.categories.find((c) => c.id === id) ?? null;
  }

  async putCategory(record: CategoryRecord, expectedVersion?: number): Promise<CategoryRecord> {
    const idx = this.bucket.categories.findIndex((c) => c.id === record.id);
    if (idx === -1) {
      const created = { ...structuredClone(record), version: 1 };
      this.bucket.categories.push(created);
      return structuredClone(created);
    }
    const existing = this.bucket.categories[idx];
    if (expectedVersion !== undefined && (existing.version ?? 1) !== expectedVersion) {
      throw new ConflictError('category', existing.id, existing.version ?? 1, existing);
    }
    const updated = { ...structuredClone(record), version: (existing.version ?? 1) + 1 };
    this.bucket.categories[idx] = updated;
    return structuredClone(updated);
  }

  async insertCategoriesIfMissing(records: CategoryRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.categories.some((c) => c.id === r.id)) {
        this.bucket.categories.push({ ...structuredClone(r), version: r.version ?? 1 });
        added++;
      }
    }
    return added;
  }

  async listAttributes(): Promise<AttributeRecord[]> {
    return structuredClone(this.bucket.attributes);
  }

  async putAttributes(records: AttributeRecord[]): Promise<void> {
    for (const r of records) {
      const idx = this.bucket.attributes.findIndex((a) => a.code === r.code);
      if (idx === -1) {
        this.bucket.attributes.push(structuredClone(r));
      } else {
        this.bucket.attributes[idx] = structuredClone(r);
      }
    }
  }

  async listAttributeTransactions(): Promise<AttributeTransactionRecord[]> {
    return structuredClone(this.bucket.attributeTransactions);
  }

  async findAttributeTransactionsByXpTxId(
    xpTransactionId: string
  ): Promise<AttributeTransactionRecord[]> {
    return structuredClone(
      this.bucket.attributeTransactions.filter((t) => t.xpTransactionId === xpTransactionId)
    );
  }

  async insertAttributeTransactions(records: AttributeTransactionRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.attributeTransactions.some((t) => t.id === r.id)) {
        this.bucket.attributeTransactions.push(structuredClone(r));
        added++;
      }
    }
    return added;
  }

  async listHabits(): Promise<HabitRecord[]> {
    return structuredClone(this.bucket.habits);
  }

  async getHabit(id: string): Promise<HabitRecord | null> {
    const found = this.bucket.habits.find((h) => h.id === id);
    return found ? structuredClone(found) : null;
  }

  async putHabit(record: HabitRecord, expectedVersion?: number): Promise<HabitRecord> {
    const idx = this.bucket.habits.findIndex((h) => h.id === record.id);
    if (idx === -1) {
      const created = { ...structuredClone(record), version: 1 };
      this.bucket.habits.push(created);
      return structuredClone(created);
    }
    const existing = this.bucket.habits[idx];
    if (expectedVersion !== undefined && (existing.version ?? 1) !== expectedVersion) {
      throw new ConflictError('habit', existing.id, existing.version ?? 1, existing);
    }
    const updated = { ...structuredClone(record), version: (existing.version ?? 1) + 1 };
    this.bucket.habits[idx] = updated;
    return structuredClone(updated);
  }

  async insertHabitsIfMissing(records: HabitRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.habits.some((h) => h.id === r.id)) {
        this.bucket.habits.push({ ...structuredClone(r), version: r.version ?? 1 });
        added++;
      }
    }
    return added;
  }

  async listHabitCompletions(filter?: {
    habitId?: string;
    dayKey?: string;
  }): Promise<HabitCompletionRecord[]> {
    return structuredClone(
      this.bucket.habitCompletions.filter((c) => {
        if (filter?.habitId && c.habitId !== filter.habitId) return false;
        if (filter?.dayKey && c.ascensionDayKey !== filter.dayKey) return false;
        return true;
      })
    );
  }

  async getHabitCompletion(id: string): Promise<HabitCompletionRecord | null> {
    const found = this.bucket.habitCompletions.find((c) => c.id === id);
    return found ? structuredClone(found) : null;
  }

  async putHabitCompletion(record: HabitCompletionRecord): Promise<HabitCompletionRecord> {
    const idx = this.bucket.habitCompletions.findIndex((c) => c.id === record.id);
    if (idx === -1) {
      this.bucket.habitCompletions.push(structuredClone(record));
    } else {
      this.bucket.habitCompletions[idx] = structuredClone(record);
    }
    return structuredClone(record);
  }

  async insertHabitCompletionsIfMissing(records: HabitCompletionRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.habitCompletions.some((c) => c.id === r.id)) {
        this.bucket.habitCompletions.push(structuredClone(r));
        added++;
      }
    }
    return added;
  }

  async listQuests(): Promise<QuestRecord[]> {
    return structuredClone(this.bucket.quests);
  }

  async getQuest(id: string): Promise<QuestRecord | null> {
    const found = this.bucket.quests.find((q) => q.id === id);
    return found ? structuredClone(found) : null;
  }

  async putQuest(record: QuestRecord, expectedVersion?: number): Promise<QuestRecord> {
    const idx = this.bucket.quests.findIndex((q) => q.id === record.id);
    if (idx === -1) {
      const created = { ...structuredClone(record), version: 1 };
      this.bucket.quests.push(created);
      return structuredClone(created);
    }
    const existing = this.bucket.quests[idx];
    if (expectedVersion !== undefined && (existing.version ?? 1) !== expectedVersion) {
      throw new ConflictError('quest', existing.id, existing.version ?? 1, existing);
    }
    const updated = { ...structuredClone(record), version: (existing.version ?? 1) + 1 };
    this.bucket.quests[idx] = updated;
    return structuredClone(updated);
  }

  async insertQuestsIfMissing(records: QuestRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.quests.some((q) => q.id === r.id)) {
        this.bucket.quests.push({ ...structuredClone(r), version: r.version ?? 1 });
        added++;
      }
    }
    return added;
  }

  async listQuestChecklistItems(questId?: string): Promise<QuestChecklistItemRecord[]> {
    return structuredClone(
      this.bucket.questChecklistItems
        .filter((i) => !questId || i.questId === questId)
        .sort((a, b) => a.sortOrder - b.sortOrder)
    );
  }

  async getQuestChecklistItem(id: string): Promise<QuestChecklistItemRecord | null> {
    const found = this.bucket.questChecklistItems.find((i) => i.id === id);
    return found ? structuredClone(found) : null;
  }

  async putQuestChecklistItem(record: QuestChecklistItemRecord): Promise<void> {
    const idx = this.bucket.questChecklistItems.findIndex((i) => i.id === record.id);
    if (idx === -1) {
      this.bucket.questChecklistItems.push(structuredClone(record));
    } else {
      this.bucket.questChecklistItems[idx] = structuredClone(record);
    }
  }

  async replaceQuestChecklistItems(
    questId: string,
    items: QuestChecklistItemRecord[]
  ): Promise<void> {
    this.bucket.questChecklistItems = this.bucket.questChecklistItems.filter(
      (i) => i.questId !== questId
    );
    this.bucket.questChecklistItems.push(...structuredClone(items));
  }

  async insertQuestChecklistItemsIfMissing(records: QuestChecklistItemRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.questChecklistItems.some((i) => i.id === r.id)) {
        this.bucket.questChecklistItems.push(structuredClone(r));
        added++;
      }
    }
    return added;
  }

  async getQuestDailyProgress(
    questId: string,
    dayKey: string
  ): Promise<QuestDailyChecklistProgressRecord | null> {
    const found = this.bucket.questDailyChecklistProgress.find(
      (p) => p.questId === questId && p.ascensionDayKey === dayKey
    );
    return found ? structuredClone(found) : null;
  }

  async listQuestDailyProgress(): Promise<QuestDailyChecklistProgressRecord[]> {
    return structuredClone(this.bucket.questDailyChecklistProgress);
  }

  async putQuestDailyProgress(record: QuestDailyChecklistProgressRecord): Promise<void> {
    const idx = this.bucket.questDailyChecklistProgress.findIndex(
      (p) => p.questId === record.questId && p.ascensionDayKey === record.ascensionDayKey
    );
    if (idx === -1) {
      this.bucket.questDailyChecklistProgress.push(structuredClone(record));
    } else {
      this.bucket.questDailyChecklistProgress[idx] = structuredClone(record);
    }
  }

  async insertQuestDailyProgressIfMissing(
    records: QuestDailyChecklistProgressRecord[]
  ): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!(await this.getQuestDailyProgress(r.questId, r.ascensionDayKey))) {
        await this.putQuestDailyProgress(r);
        added++;
      }
    }
    return added;
  }

  async listQuestCompletions(filter?: {
    questId?: string;
    dayKey?: string;
  }): Promise<QuestCompletionRecord[]> {
    return structuredClone(
      this.bucket.questCompletions.filter((c) => {
        if (filter?.questId && c.questId !== filter.questId) return false;
        if (filter?.dayKey && c.ascensionDayKey !== filter.dayKey) return false;
        return true;
      })
    );
  }

  async getQuestCompletion(id: string): Promise<QuestCompletionRecord | null> {
    const found = this.bucket.questCompletions.find((c) => c.id === id);
    return found ? structuredClone(found) : null;
  }

  async putQuestCompletion(record: QuestCompletionRecord): Promise<QuestCompletionRecord> {
    const idx = this.bucket.questCompletions.findIndex((c) => c.id === record.id);
    if (idx === -1) {
      this.bucket.questCompletions.push(structuredClone(record));
    } else {
      this.bucket.questCompletions[idx] = structuredClone(record);
    }
    return structuredClone(record);
  }

  async insertQuestCompletionsIfMissing(records: QuestCompletionRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.questCompletions.some((c) => c.id === r.id)) {
        this.bucket.questCompletions.push(structuredClone(r));
        added++;
      }
    }
    return added;
  }

  async listQuestGroups(): Promise<QuestGroupRecord[]> {
    return structuredClone(this.bucket.questGroups);
  }

  async getQuestGroup(id: string): Promise<QuestGroupRecord | null> {
    const found = this.bucket.questGroups.find((g) => g.id === id);
    return found ? structuredClone(found) : null;
  }

  async putQuestGroup(
    record: QuestGroupRecord,
    expectedVersion?: number
  ): Promise<QuestGroupRecord> {
    const idx = this.bucket.questGroups.findIndex((g) => g.id === record.id);
    if (idx === -1) {
      const created = { ...structuredClone(record), version: 1 };
      this.bucket.questGroups.push(created);
      return structuredClone(created);
    }
    const existing = this.bucket.questGroups[idx];
    if (expectedVersion !== undefined && (existing.version ?? 1) !== expectedVersion) {
      throw new ConflictError('quest_group', existing.id, existing.version ?? 1, existing);
    }
    const updated = { ...structuredClone(record), version: (existing.version ?? 1) + 1 };
    this.bucket.questGroups[idx] = updated;
    return structuredClone(updated);
  }

  async insertQuestGroupsIfMissing(records: QuestGroupRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.questGroups.some((g) => g.id === r.id)) {
        this.bucket.questGroups.push({ ...structuredClone(r), version: r.version ?? 1 });
        added++;
      }
    }
    return added;
  }

  async listQuestGroupItems(filter?: {
    questId?: string;
    groupId?: string;
  }): Promise<QuestGroupItemRecord[]> {
    return structuredClone(
      this.bucket.questGroupItems.filter((i) => {
        if (filter?.questId && i.questId !== filter.questId) return false;
        if (filter?.groupId && i.groupId !== filter.groupId) return false;
        return true;
      })
    );
  }

  async replaceQuestGroupItems(groupId: string, items: QuestGroupItemRecord[]): Promise<void> {
    this.bucket.questGroupItems = this.bucket.questGroupItems.filter((i) => i.groupId !== groupId);
    this.bucket.questGroupItems.push(...structuredClone(items));
  }

  async insertQuestGroupItemsIfMissing(records: QuestGroupItemRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.questGroupItems.some((i) => i.id === r.id)) {
        this.bucket.questGroupItems.push(structuredClone(r));
        added++;
      }
    }
    return added;
  }

  async listQuestGroupBonusAwards(): Promise<QuestGroupBonusAwardRecord[]> {
    return structuredClone(this.bucket.questGroupBonusAwards);
  }

  async putQuestGroupBonusAward(record: QuestGroupBonusAwardRecord): Promise<void> {
    const idx = this.bucket.questGroupBonusAwards.findIndex((a) => a.id === record.id);
    if (idx === -1) {
      this.bucket.questGroupBonusAwards.push(structuredClone(record));
    } else {
      this.bucket.questGroupBonusAwards[idx] = structuredClone(record);
    }
  }

  async insertQuestGroupBonusAwardsIfMissing(
    records: QuestGroupBonusAwardRecord[]
  ): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.questGroupBonusAwards.some((a) => a.id === r.id)) {
        this.bucket.questGroupBonusAwards.push(structuredClone(r));
        added++;
      }
    }
    return added;
  }

  async listXpTransactions(dayKey?: string): Promise<XpTransactionRecord[]> {
    return structuredClone(
      this.bucket.xpTransactions.filter((t) => !dayKey || t.ascensionDayKey === dayKey)
    );
  }

  async getXpTransaction(id: string): Promise<XpTransactionRecord | null> {
    const found = this.bucket.xpTransactions.find((t) => t.id === id);
    return found ? structuredClone(found) : null;
  }

  async findXpReversal(originalTransactionId: string): Promise<XpTransactionRecord | null> {
    const found = this.bucket.xpTransactions.find(
      (t) => t.reversalOfTransactionId === originalTransactionId
    );
    return found ? structuredClone(found) : null;
  }

  async insertXpTransactions(records: XpTransactionRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.xpTransactions.some((t) => t.id === r.id)) {
        this.bucket.xpTransactions.push(structuredClone(r));
        added++;
      }
    }
    return added;
  }

  async listActivityEvents(filter?: {
    dayKey?: string;
    type?: string;
    entityType?: string;
    limit?: number;
  }): Promise<ActivityEventRecord[]> {
    let rows = this.bucket.activityEvents.filter((e) => {
      if (filter?.dayKey && e.ascensionDayKey !== filter.dayKey) return false;
      if (filter?.type && e.type !== filter.type) return false;
      if (filter?.entityType && e.entityType !== filter.entityType) return false;
      return true;
    });
    rows = [...rows].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
    if (filter?.limit) rows = rows.slice(0, filter.limit);
    return structuredClone(rows);
  }

  async insertActivityEvents(records: ActivityEventRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.activityEvents.some((e) => e.id === r.id)) {
        this.bucket.activityEvents.push(structuredClone(r));
        added++;
      }
    }
    return added;
  }

  async listDailyRecords(): Promise<DailyRecord[]> {
    return structuredClone(this.bucket.dailyRecords);
  }

  async getDailyRecordByDayKey(dayKey: string): Promise<DailyRecord | null> {
    const found = this.bucket.dailyRecords.find((d) => d.dayKey === dayKey);
    return found ? structuredClone(found) : null;
  }

  async putDailyRecord(record: DailyRecord): Promise<DailyRecord> {
    const idx = this.bucket.dailyRecords.findIndex((d) => d.dayKey === record.dayKey);
    if (idx === -1) {
      this.bucket.dailyRecords.push(structuredClone(record));
    } else {
      this.bucket.dailyRecords[idx] = structuredClone(record);
    }
    return structuredClone(record);
  }

  async upsertDailyRecordsMerge(records: DailyRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.dailyRecords.some((d) => d.dayKey === r.dayKey)) {
        this.bucket.dailyRecords.push(structuredClone(r));
        added++;
      }
    }
    return added;
  }

  async listDailyReviews(): Promise<DailyReviewRecord[]> {
    return structuredClone(this.bucket.dailyReviews);
  }

  async getDailyReviewByDayKey(dayKey: string): Promise<DailyReviewRecord | null> {
    const found = this.bucket.dailyReviews.find((d) => d.dayKey === dayKey);
    return found ? structuredClone(found) : null;
  }

  async putDailyReview(
    record: DailyReviewRecord,
    expectedVersion?: number
  ): Promise<DailyReviewRecord> {
    const idx = this.bucket.dailyReviews.findIndex((d) => d.dayKey === record.dayKey);
    if (idx === -1) {
      const created = { ...structuredClone(record), version: 1 };
      this.bucket.dailyReviews.push(created);
      return structuredClone(created);
    }
    const existing = this.bucket.dailyReviews[idx];
    if (expectedVersion !== undefined && (existing.version ?? 1) !== expectedVersion) {
      throw new ConflictError('daily_review', existing.id, existing.version ?? 1, existing);
    }
    const updated = { ...structuredClone(record), version: (existing.version ?? 1) + 1 };
    this.bucket.dailyReviews[idx] = updated;
    return structuredClone(updated);
  }

  async insertDailyReviewsIfMissing(records: DailyReviewRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.dailyReviews.some((d) => d.dayKey === r.dayKey)) {
        this.bucket.dailyReviews.push({ ...structuredClone(r), version: r.version ?? 1 });
        added++;
      }
    }
    return added;
  }

  async listMigrationArchives(): Promise<MigrationArchiveRecord[]> {
    return structuredClone(this.bucket.migrationArchives);
  }

  async upsertMigrationArchive(record: MigrationArchiveRecord): Promise<void> {
    const idx = this.bucket.migrationArchives.findIndex((a) => a.sourceKey === record.sourceKey);
    if (idx === -1) {
      this.bucket.migrationArchives.push(structuredClone(record));
    } else {
      this.bucket.migrationArchives[idx] = structuredClone(record);
    }
  }

  async listWeeklyReviews(): Promise<WeeklyReviewRecord[]> {
    return structuredClone(this.bucket.weeklyReviews);
  }

  async getWeeklyReviewByStartKey(weekStartDayKey: string): Promise<WeeklyReviewRecord | null> {
    const found = this.bucket.weeklyReviews.find((w) => w.weekStartDayKey === weekStartDayKey);
    return found ? structuredClone(found) : null;
  }

  async putWeeklyReview(
    record: WeeklyReviewRecord,
    expectedVersion?: number
  ): Promise<WeeklyReviewRecord> {
    const idx = this.bucket.weeklyReviews.findIndex(
      (w) => w.weekStartDayKey === record.weekStartDayKey
    );
    if (idx === -1) {
      const created = { ...structuredClone(record), version: 1 };
      this.bucket.weeklyReviews.push(created);
      return structuredClone(created);
    }
    const existing = this.bucket.weeklyReviews[idx];
    if (expectedVersion !== undefined && (existing.version ?? 1) !== expectedVersion) {
      throw new ConflictError('weekly_review', existing.id, existing.version ?? 1, existing);
    }
    const updated = { ...structuredClone(record), version: (existing.version ?? 1) + 1 };
    this.bucket.weeklyReviews[idx] = updated;
    return structuredClone(updated);
  }

  async listSkills(): Promise<SkillRecord[]> {
    return structuredClone(this.bucket.skills);
  }

  async getSkill(id: string): Promise<SkillRecord | null> {
    const found = this.bucket.skills.find((s) => s.id === id);
    return found ? structuredClone(found) : null;
  }

  async putSkill(record: SkillRecord, expectedVersion?: number): Promise<SkillRecord> {
    const idx = this.bucket.skills.findIndex((s) => s.id === record.id);
    if (idx === -1) {
      const created = { ...structuredClone(record), version: 1 };
      this.bucket.skills.push(created);
      return structuredClone(created);
    }
    const existing = this.bucket.skills[idx];
    if (expectedVersion !== undefined && (existing.version ?? 1) !== expectedVersion) {
      throw new ConflictError('skill', existing.id, existing.version ?? 1, existing);
    }
    const updated = { ...structuredClone(record), version: (existing.version ?? 1) + 1 };
    this.bucket.skills[idx] = updated;
    return structuredClone(updated);
  }

  async listSkillStages(skillId?: string): Promise<SkillStageRecord[]> {
    return structuredClone(
      this.bucket.skillStages
        .filter((s) => !skillId || s.skillId === skillId)
        .sort((a, b) => a.sortOrder - b.sortOrder)
    );
  }

  async getSkillStage(id: string): Promise<SkillStageRecord | null> {
    const found = this.bucket.skillStages.find((s) => s.id === id);
    return found ? structuredClone(found) : null;
  }

  async putSkillStage(
    record: SkillStageRecord,
    expectedVersion?: number
  ): Promise<SkillStageRecord> {
    const idx = this.bucket.skillStages.findIndex((s) => s.id === record.id);
    if (idx === -1) {
      const created = { ...structuredClone(record), version: 1 };
      this.bucket.skillStages.push(created);
      return structuredClone(created);
    }
    const existing = this.bucket.skillStages[idx];
    if (expectedVersion !== undefined && (existing.version ?? 1) !== expectedVersion) {
      throw new ConflictError('skill_stage', existing.id, existing.version ?? 1, existing);
    }
    const updated = { ...structuredClone(record), version: (existing.version ?? 1) + 1 };
    this.bucket.skillStages[idx] = updated;
    return structuredClone(updated);
  }

  async listSkillStageActivities(stageId?: string): Promise<SkillStageActivityRecord[]> {
    return structuredClone(
      this.bucket.skillStageActivities
        .filter((a) => !stageId || a.stageId === stageId)
        .sort((a, b) => a.sortOrder - b.sortOrder)
    );
  }

  async putSkillStageActivity(record: SkillStageActivityRecord): Promise<void> {
    const idx = this.bucket.skillStageActivities.findIndex((a) => a.id === record.id);
    if (idx === -1) {
      this.bucket.skillStageActivities.push(structuredClone(record));
    } else {
      this.bucket.skillStageActivities[idx] = structuredClone(record);
    }
  }

  async deleteSkillStageActivity(id: string): Promise<void> {
    this.bucket.skillStageActivities = this.bucket.skillStageActivities.filter((a) => a.id !== id);
  }

  async listSkillStageProgress(stageId?: string): Promise<SkillStageProgressRecord[]> {
    return structuredClone(
      this.bucket.skillStageProgress.filter((p) => !stageId || p.stageId === stageId)
    );
  }

  async upsertSkillStageProgress(record: SkillStageProgressRecord): Promise<void> {
    const idx = this.bucket.skillStageProgress.findIndex(
      (p) => p.stageId === record.stageId && p.progressKey === record.progressKey
    );
    if (idx === -1) {
      this.bucket.skillStageProgress.push(structuredClone(record));
    } else {
      this.bucket.skillStageProgress[idx] = structuredClone(record);
    }
  }

  async listDungeonTemplates(): Promise<DungeonTemplateRecord[]> {
    return structuredClone(this.bucket.dungeonTemplates);
  }

  async insertDungeonTemplatesIfMissing(records: DungeonTemplateRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.dungeonTemplates.some((t) => t.id === r.id)) {
        this.bucket.dungeonTemplates.push(structuredClone(r));
        added++;
      }
    }
    return added;
  }

  async listDungeonInstances(): Promise<DungeonInstanceRecord[]> {
    return structuredClone(this.bucket.dungeonInstances);
  }

  async getDungeonInstance(id: string): Promise<DungeonInstanceRecord | null> {
    const found = this.bucket.dungeonInstances.find((d) => d.id === id);
    return found ? structuredClone(found) : null;
  }

  async putDungeonInstance(
    record: DungeonInstanceRecord,
    expectedVersion?: number
  ): Promise<DungeonInstanceRecord> {
    const idx = this.bucket.dungeonInstances.findIndex((d) => d.id === record.id);
    if (idx === -1) {
      const created = { ...structuredClone(record), version: 1 };
      this.bucket.dungeonInstances.push(created);
      return structuredClone(created);
    }
    const existing = this.bucket.dungeonInstances[idx];
    if (expectedVersion !== undefined && (existing.version ?? 1) !== expectedVersion) {
      throw new ConflictError('dungeon', existing.id, existing.version ?? 1, existing);
    }
    const updated = { ...structuredClone(record), version: (existing.version ?? 1) + 1 };
    this.bucket.dungeonInstances[idx] = updated;
    return structuredClone(updated);
  }

  async listDungeonCheckpoints(dungeonInstanceId?: string): Promise<DungeonCheckpointRecord[]> {
    return structuredClone(
      this.bucket.dungeonCheckpoints
        .filter((c) => !dungeonInstanceId || c.dungeonInstanceId === dungeonInstanceId)
        .sort((a, b) => a.sortOrder - b.sortOrder)
    );
  }

  async getDungeonCheckpoint(id: string): Promise<DungeonCheckpointRecord | null> {
    const found = this.bucket.dungeonCheckpoints.find((c) => c.id === id);
    return found ? structuredClone(found) : null;
  }

  async putDungeonCheckpoint(
    record: DungeonCheckpointRecord,
    expectedVersion?: number
  ): Promise<DungeonCheckpointRecord> {
    const idx = this.bucket.dungeonCheckpoints.findIndex((c) => c.id === record.id);
    if (idx === -1) {
      const created = { ...structuredClone(record), version: 1 };
      this.bucket.dungeonCheckpoints.push(created);
      return structuredClone(created);
    }
    const existing = this.bucket.dungeonCheckpoints[idx];
    if (expectedVersion !== undefined && (existing.version ?? 1) !== expectedVersion) {
      throw new ConflictError('dungeon_checkpoint', existing.id, existing.version ?? 1, existing);
    }
    const updated = { ...structuredClone(record), version: (existing.version ?? 1) + 1 };
    this.bucket.dungeonCheckpoints[idx] = updated;
    return structuredClone(updated);
  }

  async listDungeonActivityLinks(dungeonInstanceId?: string): Promise<DungeonActivityLinkRecord[]> {
    return structuredClone(
      this.bucket.dungeonActivityLinks.filter(
        (l) => !dungeonInstanceId || l.dungeonInstanceId === dungeonInstanceId
      )
    );
  }

  async putDungeonActivityLink(record: DungeonActivityLinkRecord): Promise<void> {
    const idx = this.bucket.dungeonActivityLinks.findIndex((l) => l.id === record.id);
    if (idx === -1) {
      this.bucket.dungeonActivityLinks.push(structuredClone(record));
    } else {
      this.bucket.dungeonActivityLinks[idx] = structuredClone(record);
    }
  }

  async deleteDungeonActivityLink(id: string): Promise<void> {
    this.bucket.dungeonActivityLinks = this.bucket.dungeonActivityLinks.filter((l) => l.id !== id);
  }

  async listAchievements(): Promise<AchievementRecord[]> {
    return structuredClone(this.bucket.achievements);
  }

  async insertAchievementsIfMissing(records: AchievementRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.achievements.some((a) => a.code === r.code)) {
        this.bucket.achievements.push(structuredClone(r));
        added++;
      }
    }
    return added;
  }

  async listAchievementUnlocks(): Promise<AchievementUnlockRecord[]> {
    return structuredClone(this.bucket.achievementUnlocks);
  }

  async putAchievementUnlock(record: AchievementUnlockRecord): Promise<void> {
    const idx = this.bucket.achievementUnlocks.findIndex((u) => u.id === record.id);
    if (idx === -1) {
      this.bucket.achievementUnlocks.push(structuredClone(record));
    } else {
      this.bucket.achievementUnlocks[idx] = structuredClone(record);
    }
  }

  async listMilestones(): Promise<MilestoneRecord[]> {
    return structuredClone(this.bucket.milestones);
  }

  async insertMilestonesIfMissing(records: MilestoneRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.milestones.some((m) => m.code === r.code)) {
        this.bucket.milestones.push(structuredClone(r));
        added++;
      }
    }
    return added;
  }

  async putMilestone(record: MilestoneRecord): Promise<void> {
    const idx = this.bucket.milestones.findIndex((m) => m.id === record.id);
    if (idx === -1) {
      this.bucket.milestones.push(structuredClone(record));
    } else {
      this.bucket.milestones[idx] = structuredClone(record);
    }
  }

  async listRewards(): Promise<RewardRecord[]> {
    return structuredClone(this.bucket.rewards);
  }

  async getReward(id: string): Promise<RewardRecord | null> {
    const found = this.bucket.rewards.find((r) => r.id === id);
    return found ? structuredClone(found) : null;
  }

  async putReward(record: RewardRecord, expectedVersion?: number): Promise<RewardRecord> {
    const idx = this.bucket.rewards.findIndex((r) => r.id === record.id);
    if (idx === -1) {
      const created = { ...structuredClone(record), version: 1 };
      this.bucket.rewards.push(created);
      return structuredClone(created);
    }
    const existing = this.bucket.rewards[idx];
    if (expectedVersion !== undefined && (existing.version ?? 1) !== expectedVersion) {
      throw new ConflictError('reward', existing.id, existing.version ?? 1, existing);
    }
    const updated = { ...structuredClone(record), version: (existing.version ?? 1) + 1 };
    this.bucket.rewards[idx] = updated;
    return structuredClone(updated);
  }

  async listReminders(): Promise<ReminderRecord[]> {
    return structuredClone(this.bucket.reminders);
  }

  async getReminder(id: string): Promise<ReminderRecord | null> {
    const found = this.bucket.reminders.find((r) => r.id === id);
    return found ? structuredClone(found) : null;
  }

  async putReminder(record: ReminderRecord, expectedVersion?: number): Promise<ReminderRecord> {
    const idx = this.bucket.reminders.findIndex((r) => r.id === record.id);
    if (idx === -1) {
      const created = { ...structuredClone(record), version: 1 };
      this.bucket.reminders.push(created);
      return structuredClone(created);
    }
    const existing = this.bucket.reminders[idx];
    if (expectedVersion !== undefined && (existing.version ?? 1) !== expectedVersion) {
      throw new ConflictError('reminder', existing.id, existing.version ?? 1, existing);
    }
    const updated = { ...structuredClone(record), version: (existing.version ?? 1) + 1 };
    this.bucket.reminders[idx] = updated;
    return structuredClone(updated);
  }

  async deleteReminder(id: string): Promise<void> {
    this.bucket.reminders = this.bucket.reminders.filter((r) => r.id !== id);
  }

  async listNotificationEvents(): Promise<NotificationEventRecord[]> {
    return structuredClone(this.bucket.notificationEvents);
  }

  async insertNotificationEvents(records: NotificationEventRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      if (!this.bucket.notificationEvents.some((n) => n.id === r.id)) {
        this.bucket.notificationEvents.push(structuredClone(r));
        added++;
      }
    }
    return added;
  }
}

export class MemoryCloudDataStore implements CloudDataStore {
  private readonly users = new Map<string, UserMemoryBucket>();

  private getOrCreateBucket(userId: string): UserMemoryBucket {
    let bucket = this.users.get(userId);
    if (!bucket) {
      bucket = emptyBucket();
      this.users.set(userId, bucket);
    }
    return bucket;
  }

  async runInTx<T>(userId: string, fn: (tx: CloudTxContext) => Promise<T>): Promise<T> {
    const original = this.getOrCreateBucket(userId);
    const working = cloneBucket(original);
    const tx = new MemoryTxContext(working, userId);
    const result = await fn(tx);
    // Commit mutated snapshot only if transaction callback resolved without error.
    this.users.set(userId, working);
    return result;
  }

  async loadCoreDataset(userId: string): Promise<CoreUserDataset> {
    const bucket = this.getOrCreateBucket(userId);
    return structuredClone({
      profile: bucket.profile,
      settings: bucket.settings,
      categories: bucket.categories,
      attributes: bucket.attributes,
      habits: bucket.habits,
      habitCompletions: bucket.habitCompletions,
      quests: bucket.quests,
      questChecklistItems: bucket.questChecklistItems,
      questDailyChecklistProgress: bucket.questDailyChecklistProgress,
      questCompletions: bucket.questCompletions,
      questGroups: bucket.questGroups,
      questGroupItems: bucket.questGroupItems,
      questGroupBonusAwards: bucket.questGroupBonusAwards,
      xpTransactions: bucket.xpTransactions,
      attributeTransactions: bucket.attributeTransactions,
      activityEvents: bucket.activityEvents,
      dailyRecords: bucket.dailyRecords,
      dailyReviews: bucket.dailyReviews,
      weeklyReviews: bucket.weeklyReviews,
      migrationArchives: bucket.migrationArchives,
      skills: bucket.skills,
      skillStages: bucket.skillStages,
      skillStageActivities: bucket.skillStageActivities,
      skillStageProgress: bucket.skillStageProgress,
      dungeonTemplates: bucket.dungeonTemplates,
      dungeonInstances: bucket.dungeonInstances,
      dungeonCheckpoints: bucket.dungeonCheckpoints,
      dungeonActivityLinks: bucket.dungeonActivityLinks,
      achievements: bucket.achievements,
      achievementUnlocks: bucket.achievementUnlocks,
      milestones: bucket.milestones,
      rewards: bucket.rewards,
      reminders: bucket.reminders,
      notificationEvents: bucket.notificationEvents,
    });
  }
}

export { NotFoundError };
