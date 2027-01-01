import Dexie, { type Table } from 'dexie';

import type {
  ActivityEventRecord,
  AttributeRecord,
  AttributeTransactionRecord,
  CategoryRecord,
  DailyRecord,
  DailyReviewRecord,
  HabitCompletionRecord,
  HabitRecord,
  MigrationArchiveRecord,
  ProfileRecord,
  QuestChecklistItemRecord,
  QuestCompletionRecord,
  QuestDailyChecklistProgressRecord,
  QuestGroupBonusAwardRecord,
  QuestGroupItemRecord,
  QuestGroupRecord,
  QuestRecord,
  SettingsRecord,
  XpTransactionRecord,
} from '@/domain/types';

export const ASCEND_DB_NAME = 'ascend_v1_db';

export class AscendDatabase extends Dexie {
  profiles!: Table<ProfileRecord, string>;
  settings!: Table<SettingsRecord, string>;
  categories!: Table<CategoryRecord, string>;
  attributes!: Table<AttributeRecord, string>;
  habits!: Table<HabitRecord, string>;
  habitCompletions!: Table<HabitCompletionRecord, string>;
  quests!: Table<QuestRecord, string>;
  questChecklistItems!: Table<QuestChecklistItemRecord, string>;
  questDailyChecklistProgress!: Table<QuestDailyChecklistProgressRecord, string>;
  questCompletions!: Table<QuestCompletionRecord, string>;
  questGroups!: Table<QuestGroupRecord, string>;
  questGroupItems!: Table<QuestGroupItemRecord, string>;
  questGroupBonusAwards!: Table<QuestGroupBonusAwardRecord, string>;
  xpTransactions!: Table<XpTransactionRecord, string>;
  attributeTransactions!: Table<AttributeTransactionRecord, string>;
  activityEvents!: Table<ActivityEventRecord, string>;
  dailyRecords!: Table<DailyRecord, string>;
  dailyReviews!: Table<DailyReviewRecord, string>;
  migrationArchives!: Table<MigrationArchiveRecord, string>;

  constructor(dbName: string = ASCEND_DB_NAME) {
    super(dbName);

    // Version 1: core V1 schema
    this.version(1).stores({
      profiles: 'id, updatedAt',
      settings: 'id, updatedAt',
      categories: 'id, status, sortOrder, isDefault',
      attributes: 'id, &code',
      habits: 'id, categoryId, status, primaryAttributeCode, startDate, updatedAt',
      habitCompletions:
        'id, habitId, ascensionDayKey, status, occurredAt, recordedAt, xpTransactionId, [habitId+ascensionDayKey]',
      quests: 'id, type, categoryId, status, dueDate, primaryAttributeCode, updatedAt',
      questChecklistItems: 'id, questId, sortOrder',
      questCompletions:
        'id, questId, ascensionDayKey, status, occurredAt, recordedAt, xpTransactionId, [questId+ascensionDayKey]',
      questGroups: 'id, categoryId, status, updatedAt',
      questGroupItems: 'id, groupId, questId, sortOrder',
      xpTransactions:
        'id, sourceType, sourceId, occurredAt, recordedAt, ascensionDayKey, reversalOfTransactionId, isReversal',
      activityEvents: 'id, type, entityType, entityId, occurredAt, recordedAt, ascensionDayKey',
      dailyRecords: 'id, &dayKey, qualifiesForStreak, isRestDay, updatedAt',
      dailyReviews: 'id, &dayKey, updatedAt',
    });

    // Version 2: adds daily quest checklist progress, quest group bonus tracking,
    // attribute ledger transactions, and migration archive storage while preserving all v1 rows.
    this.version(2)
      .stores({
        profiles: 'id, updatedAt',
        settings: 'id, updatedAt',
        categories: 'id, status, sortOrder, isDefault',
        attributes: 'id, &code',
        habits: 'id, categoryId, status, primaryAttributeCode, startDate, updatedAt',
        habitCompletions:
          'id, habitId, ascensionDayKey, status, occurredAt, recordedAt, xpTransactionId, [habitId+ascensionDayKey]',
        quests: 'id, type, categoryId, status, dueDate, primaryAttributeCode, updatedAt',
        questChecklistItems: 'id, questId, sortOrder',
        questDailyChecklistProgress: 'id, questId, ascensionDayKey, [questId+ascensionDayKey]',
        questCompletions:
          'id, questId, ascensionDayKey, status, occurredAt, recordedAt, xpTransactionId, [questId+ascensionDayKey]',
        questGroups: 'id, categoryId, status, updatedAt',
        questGroupItems: 'id, groupId, questId, sortOrder',
        questGroupBonusAwards:
          'id, groupId, occurrenceKey, status, ascensionDayKey, xpTransactionId, [groupId+occurrenceKey]',
        xpTransactions:
          'id, sourceType, sourceId, occurredAt, recordedAt, ascensionDayKey, reversalOfTransactionId, isReversal',
        attributeTransactions:
          'id, attributeCode, xpTransactionId, sourceType, sourceId, ascensionDayKey, reversalOfTransactionId, isReversal',
        activityEvents: 'id, type, entityType, entityId, occurredAt, recordedAt, ascensionDayKey',
        dailyRecords: 'id, &dayKey, qualifiesForStreak, isRestDay, updatedAt',
        dailyReviews: 'id, &dayKey, updatedAt',
        migrationArchives: 'id, sourceKey, migratedAt',
      })
      .upgrade(async (tx) => {
        const now = new Date().toISOString();
        await tx
          .table('settings')
          .toCollection()
          .modify((s: Partial<SettingsRecord>) => {
            if (typeof s.qualifyingMinXp !== 'number') {
              s.qualifyingMinXp = 20;
            }
            if (!s.updatedAt) {
              s.updatedAt = now;
            }
          });
        await tx
          .table('dailyRecords')
          .toCollection()
          .modify((d: Partial<DailyRecord>) => {
            if (typeof d.isRestDay !== 'boolean') {
              d.isRestDay = false;
            }
          });
      });
  }
}

export function createAscendDatabase(dbName: string = ASCEND_DB_NAME): AscendDatabase {
  return new AscendDatabase(dbName);
}
