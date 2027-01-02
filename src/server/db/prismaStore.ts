import { randomUUID } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import type {
  AccountabilityMode,
  AchievementRecord,
  AchievementUnlockRecord,
  ActivityEventRecord,
  ActivityEventType,
  ActivityManagementMode,
  AttributeCode,
  AttributeRecord,
  AttributeTransactionRecord,
  CategoryRecord,
  CompletionStatus,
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
  MigrationArchiveRecord,
  MilestoneRecord,
  NotificationEventRecord,
  ProfileRecord,
  QualifyingDayRule,
  QuestAttachmentMeta,
  QuestChecklistItemRecord,
  QuestCompletionChecklistSnapshot,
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
  XpSourceType,
  XpTransactionRecord,
} from '@/domain/types';
import { getPrismaClient } from './prisma';
import {
  mapAchievementRow,
  mapAchievementUnlockRow,
  mapDungeonActivityLinkRow,
  mapDungeonCheckpointRow,
  mapDungeonInstanceRow,
  mapDungeonTemplateRow,
  mapMilestoneRow,
  mapNotificationEventRow,
  mapReminderRow,
  mapRewardRow,
  mapSkillRow,
  mapSkillStageActivityRow,
  mapSkillStageProgressRow,
  mapSkillStageRow,
  mapWeeklyReviewRow,
  putDungeonCheckpointPrisma,
  putDungeonInstancePrisma,
  putReminderPrisma,
  putRewardPrisma,
  putSkillPrisma,
  putSkillStagePrisma,
  putWeeklyReviewPrisma,
} from './prismaExpandedHelpers';
import type {
  CloudDataStore,
  CloudTxContext,
  CoreUserDataset,
  ProcessedActionRecord,
} from './txContext';
import { ConflictError, NotFoundError } from '../lib/errors';

type DbLike = PrismaClient | Prisma.TransactionClient;

function mapProfileRow(row: Prisma.ProfileGetPayload<object>): ProfileRecord {
  return {
    id: row.id,
    displayName: row.displayName,
    avatarAccent: row.avatarAccent,
    journeyStartAt: row.journeyStartAt,
    journeyStartDate: row.journeyStartDate,
    timezone: row.timezone,
    createdWithAppVersion: row.createdWithAppVersion,
    onboardingCompleted: row.onboardingCompleted,
    activityManagementMode: row.activityManagementMode as ActivityManagementMode,
    accountabilityMode: row.accountabilityMode as AccountabilityMode,
    weeklyReviewMode: row.weeklyReviewMode as WeeklyReviewMode,
    focusDomains: Array.isArray(row.focusDomains) ? (row.focusDomains as string[]) : [],
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapSettingsRow(row: Prisma.SettingsGetPayload<object>): SettingsRecord {
  return {
    id: row.id,
    timezone: row.timezone,
    dayBoundaryTime: row.dayBoundaryTime,
    qualifyingDayRule: row.qualifyingDayRule as QualifyingDayRule,
    qualifyingMinXp: row.qualifyingMinXp,
    theme: row.theme as ThemePreference,
    soundEnabled: row.soundEnabled,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapCategoryRow(row: Prisma.CategoryGetPayload<object>): CategoryRecord {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    isDefault: row.isDefault,
    status: row.status as 'active' | 'archived',
    sortOrder: row.sortOrder,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapAttributeRow(row: Prisma.AttributeStateGetPayload<object>): AttributeRecord {
  return {
    id: row.id,
    code: row.code as AttributeCode,
    name: row.name,
    description: row.description,
    currentXp: row.currentXp,
    currentLevel: row.currentLevel,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapHabitRow(row: Prisma.HabitGetPayload<object>): HabitRecord {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    categoryId: row.categoryId,
    trackingType: row.trackingType as HabitTrackingType,
    targetValue: row.targetValue,
    targetUnit: row.targetUnit,
    frequencyConfig: row.frequencyConfig as unknown as HabitFrequencyConfig,
    difficulty: row.difficulty as Difficulty,
    xpReward: row.xpReward,
    primaryAttributeCode: row.primaryAttributeCode as AttributeCode,
    secondaryAttributeCode: row.secondaryAttributeCode as AttributeCode | null,
    status: row.status as EntityStatus,
    startDate: row.startDate,
    endDate: row.endDate,
    legacySource: row.legacySource,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapHabitCompletionRow(
  row: Prisma.HabitCompletionGetPayload<object>
): HabitCompletionRecord {
  return {
    id: row.id,
    habitId: row.habitId,
    habitNameSnapshot: row.habitNameSnapshot,
    categoryIdSnapshot: row.categoryIdSnapshot,
    primaryAttributeSnapshot: row.primaryAttributeSnapshot as AttributeCode,
    secondaryAttributeSnapshot: row.secondaryAttributeSnapshot as AttributeCode | null,
    xpAwardedSnapshot: row.xpAwardedSnapshot,
    occurredAt: row.occurredAt,
    exactTimeKnown: row.exactTimeKnown,
    recordedAt: row.recordedAt,
    ascensionDayKey: row.ascensionDayKey,
    timezone: row.timezone,
    value: row.value,
    unitSnapshot: row.unitSnapshot,
    note: row.note,
    status: row.status as CompletionStatus,
    reversedByEventId: row.reversedByEventId,
    xpTransactionId: row.xpTransactionId,
    legacyMetadata: (row.legacyMetadata as Record<string, unknown> | null) ?? null,
  };
}

function mapQuestRow(row: Prisma.QuestGetPayload<object>): QuestRecord {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    type: row.type as QuestType,
    categoryId: row.categoryId,
    difficulty: row.difficulty as Difficulty,
    xpReward: row.xpReward,
    primaryAttributeCode: row.primaryAttributeCode as AttributeCode,
    secondaryAttributeCode: row.secondaryAttributeCode as AttributeCode | null,
    dueDate: row.dueDate,
    recurrenceConfig: (row.recurrenceConfig as { frequency: 'daily' } | null) ?? null,
    attachmentMeta: (row.attachmentMeta as QuestAttachmentMeta | null) ?? null,
    status: row.status as QuestStatus,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapQuestChecklistItemRow(
  row: Prisma.QuestChecklistItemGetPayload<object>
): QuestChecklistItemRecord {
  return {
    id: row.id,
    questId: row.questId,
    title: row.title,
    sortOrder: row.sortOrder,
    isRequired: row.isRequired,
    completedAt: row.completedAt,
  };
}

function mapQuestDailyProgressRow(
  row: Prisma.QuestDailyChecklistProgressGetPayload<object>
): QuestDailyChecklistProgressRecord {
  return {
    id: row.id,
    questId: row.questId,
    ascensionDayKey: row.ascensionDayKey,
    checkedItemIds: Array.isArray(row.checkedItemIds) ? (row.checkedItemIds as string[]) : [],
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapQuestCompletionRow(
  row: Prisma.QuestCompletionGetPayload<object>
): QuestCompletionRecord {
  return {
    id: row.id,
    questId: row.questId,
    questTitleSnapshot: row.questTitleSnapshot,
    questTypeSnapshot: row.questTypeSnapshot as QuestType,
    categoryIdSnapshot: row.categoryIdSnapshot,
    primaryAttributeSnapshot: row.primaryAttributeSnapshot as AttributeCode,
    secondaryAttributeSnapshot: row.secondaryAttributeSnapshot as AttributeCode | null,
    xpAwardedSnapshot: row.xpAwardedSnapshot,
    occurredAt: row.occurredAt,
    exactTimeKnown: row.exactTimeKnown,
    recordedAt: row.recordedAt,
    ascensionDayKey: row.ascensionDayKey,
    timezone: row.timezone,
    note: row.note,
    checklistSnapshot: Array.isArray(row.checklistSnapshot)
      ? (row.checklistSnapshot as unknown as QuestCompletionChecklistSnapshot[])
      : [],
    status: row.status as CompletionStatus,
    reversedByEventId: row.reversedByEventId,
    xpTransactionId: row.xpTransactionId,
  };
}

function mapQuestGroupRow(row: Prisma.QuestGroupGetPayload<object>): QuestGroupRecord {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    categoryId: row.categoryId,
    bonusXp: row.bonusXp,
    status: row.status as EntityStatus,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapQuestGroupItemRow(row: Prisma.QuestGroupItemGetPayload<object>): QuestGroupItemRecord {
  return {
    id: row.id,
    groupId: row.groupId,
    questId: row.questId,
    sortOrder: row.sortOrder,
  };
}

function mapQuestGroupBonusRow(
  row: Prisma.QuestGroupBonusAwardGetPayload<object>
): QuestGroupBonusAwardRecord {
  return {
    id: row.id,
    groupId: row.groupId,
    occurrenceKey: row.occurrenceKey,
    ascensionDayKey: row.ascensionDayKey,
    bonusXp: row.bonusXp,
    status: row.status as CompletionStatus,
    xpTransactionId: row.xpTransactionId,
    reversedByEventId: row.reversedByEventId,
    occurredAt: row.occurredAt,
    recordedAt: row.recordedAt,
  };
}

function mapXpTransactionRow(row: Prisma.XpTransactionGetPayload<object>): XpTransactionRecord {
  return {
    id: row.id,
    amount: row.amount,
    reason: row.reason,
    sourceType: row.sourceType as XpSourceType,
    sourceId: row.sourceId,
    occurredAt: row.occurredAt,
    exactTimeKnown: row.exactTimeKnown,
    recordedAt: row.recordedAt,
    ascensionDayKey: row.ascensionDayKey,
    reversalOfTransactionId: row.reversalOfTransactionId,
    isReversal: row.isReversal,
  };
}

function mapAttributeTransactionRow(
  row: Prisma.AttributeTransactionGetPayload<object>
): AttributeTransactionRecord {
  return {
    id: row.id,
    attributeCode: row.attributeCode as AttributeCode,
    amount: row.amount,
    reason: row.reason,
    sourceType: row.sourceType as XpSourceType,
    sourceId: row.sourceId,
    xpTransactionId: row.xpTransactionId,
    occurredAt: row.occurredAt,
    exactTimeKnown: row.exactTimeKnown,
    recordedAt: row.recordedAt,
    ascensionDayKey: row.ascensionDayKey,
    reversalOfTransactionId: row.reversalOfTransactionId,
    isReversal: row.isReversal,
  };
}

function mapActivityEventRow(row: Prisma.ActivityEventGetPayload<object>): ActivityEventRecord {
  return {
    id: row.id,
    type: row.type as ActivityEventType,
    entityType: row.entityType ?? undefined,
    entityId: row.entityId ?? undefined,
    occurredAt: row.occurredAt,
    exactTimeKnown: row.exactTimeKnown,
    recordedAt: row.recordedAt,
    ascensionDayKey: row.ascensionDayKey ?? undefined,
    timezone: row.timezone,
    data: (row.data as Record<string, unknown>) ?? {},
    schemaVersion: row.schemaVersion,
  };
}

function mapDailyRecordRow(row: Prisma.DailyRecordGetPayload<object>): DailyRecord {
  return {
    id: row.id,
    dayKey: row.dayKey,
    timezone: row.timezone,
    qualifiesForStreak: row.qualifiesForStreak,
    xpEarned: row.xpEarned,
    completedHabitCount: row.completedHabitCount,
    completedQuestCount: row.completedQuestCount,
    isRestDay: row.isRestDay,
    reflection: row.reflection,
    legacyMetadata: (row.legacyMetadata as Record<string, unknown> | null) ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapDailyReviewRow(row: Prisma.DailyReviewGetPayload<object>): DailyReviewRecord {
  return {
    id: row.id,
    dayKey: row.dayKey,
    completedSummary: row.completedSummary,
    wentWell: row.wentWell,
    learned: row.learned,
    needsAttention: row.needsAttention,
    tomorrowFocus: row.tomorrowFocus,
    mood: row.mood,
    energy: row.energy,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapMigrationArchiveRow(
  row: Prisma.MigrationArchiveGetPayload<object>
): MigrationArchiveRecord {
  return {
    id: row.id,
    sourceKey: row.sourceKey,
    rawPayload: row.rawPayload,
    migratedAt: row.migratedAt,
    schemaVersion: row.schemaVersion,
    summary: row.summary as unknown as MigrationArchiveRecord['summary'],
  };
}

class PrismaTxContextImpl implements CloudTxContext {
  constructor(
    private readonly db: DbLike,
    readonly userId: string
  ) {}

  async findProcessedAction(actionId: string): Promise<ProcessedActionRecord | null> {
    const row = await this.db.processedAction.findUnique({
      where: { userId_actionId: { userId: this.userId, actionId } },
    });
    if (!row) return null;
    return {
      actionId: row.actionId,
      operation: row.operation,
      resultReference: row.resultReference,
      resultPayload: row.resultPayload,
      processedAt: row.processedAt.toISOString(),
    };
  }

  async saveProcessedAction(input: {
    actionId: string;
    operation: string;
    resultReference: string;
    resultPayload: unknown;
  }): Promise<void> {
    await this.db.processedAction.create({
      data: {
        id: randomUUID(),
        userId: this.userId,
        actionId: input.actionId,
        operation: input.operation,
        resultReference: input.resultReference,
        resultPayload:
          input.resultPayload !== undefined
            ? (input.resultPayload as Prisma.InputJsonValue)
            : Prisma.DbNull,
      },
    });
  }

  async getProfile(): Promise<ProfileRecord | null> {
    const row = await this.db.profile.findUnique({ where: { userId: this.userId } });
    return row ? mapProfileRow(row) : null;
  }

  async upsertProfile(record: ProfileRecord, expectedVersion?: number): Promise<ProfileRecord> {
    const existing = await this.db.profile.findUnique({ where: { userId: this.userId } });
    if (existing && expectedVersion !== undefined) {
      const updated = await this.db.profile.updateMany({
        where: { userId: this.userId, version: expectedVersion },
        data: {
          displayName: record.displayName,
          avatarAccent: record.avatarAccent ?? existing.avatarAccent,
          journeyStartAt: record.journeyStartAt,
          journeyStartDate: record.journeyStartDate,
          timezone: record.timezone,
          createdWithAppVersion: record.createdWithAppVersion,
          onboardingCompleted: record.onboardingCompleted ?? existing.onboardingCompleted,
          activityManagementMode: record.activityManagementMode ?? existing.activityManagementMode,
          accountabilityMode: record.accountabilityMode ?? existing.accountabilityMode,
          weeklyReviewMode: record.weeklyReviewMode ?? existing.weeklyReviewMode,
          focusDomains: (record.focusDomains ??
            existing.focusDomains ??
            []) as Prisma.InputJsonValue,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        const latest = await this.db.profile.findUniqueOrThrow({ where: { userId: this.userId } });
        throw new ConflictError('profile', latest.id, latest.version, mapProfileRow(latest));
      }
      const latest = await this.db.profile.findUniqueOrThrow({ where: { userId: this.userId } });
      return mapProfileRow(latest);
    }

    const row = await this.db.profile.upsert({
      where: { userId: this.userId },
      update: {
        displayName: record.displayName,
        avatarAccent: record.avatarAccent ?? '#38bdf8',
        journeyStartAt: record.journeyStartAt,
        journeyStartDate: record.journeyStartDate,
        timezone: record.timezone,
        createdWithAppVersion: record.createdWithAppVersion,
        onboardingCompleted: record.onboardingCompleted ?? true,
        activityManagementMode: record.activityManagementMode ?? 'manual',
        accountabilityMode: record.accountabilityMode ?? 'balanced',
        weeklyReviewMode: record.weeklyReviewMode ?? 'both',
        focusDomains: (record.focusDomains ?? []) as Prisma.InputJsonValue,
        version: { increment: 1 },
      },
      create: {
        id: record.id || `${this.userId}:profile`,
        userId: this.userId,
        displayName: record.displayName,
        avatarAccent: record.avatarAccent ?? '#38bdf8',
        journeyStartAt: record.journeyStartAt,
        journeyStartDate: record.journeyStartDate,
        timezone: record.timezone,
        createdWithAppVersion: record.createdWithAppVersion,
        onboardingCompleted: record.onboardingCompleted ?? true,
        activityManagementMode: record.activityManagementMode ?? 'manual',
        accountabilityMode: record.accountabilityMode ?? 'balanced',
        weeklyReviewMode: record.weeklyReviewMode ?? 'both',
        focusDomains: (record.focusDomains ?? []) as Prisma.InputJsonValue,
        version: 1,
      },
    });
    return mapProfileRow(row);
  }

  async getSettings(): Promise<SettingsRecord | null> {
    const row = await this.db.settings.findUnique({ where: { userId: this.userId } });
    return row ? mapSettingsRow(row) : null;
  }

  async upsertSettings(record: SettingsRecord, expectedVersion?: number): Promise<SettingsRecord> {
    const existing = await this.db.settings.findUnique({ where: { userId: this.userId } });
    if (existing && expectedVersion !== undefined) {
      const updated = await this.db.settings.updateMany({
        where: { userId: this.userId, version: expectedVersion },
        data: {
          timezone: record.timezone,
          dayBoundaryTime: record.dayBoundaryTime,
          qualifyingDayRule: record.qualifyingDayRule,
          qualifyingMinXp: record.qualifyingMinXp,
          theme: record.theme,
          soundEnabled: record.soundEnabled,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        const latest = await this.db.settings.findUniqueOrThrow({ where: { userId: this.userId } });
        throw new ConflictError('settings', latest.id, latest.version, mapSettingsRow(latest));
      }
      const latest = await this.db.settings.findUniqueOrThrow({ where: { userId: this.userId } });
      return mapSettingsRow(latest);
    }

    const row = await this.db.settings.upsert({
      where: { userId: this.userId },
      update: {
        timezone: record.timezone,
        dayBoundaryTime: record.dayBoundaryTime,
        qualifyingDayRule: record.qualifyingDayRule,
        qualifyingMinXp: record.qualifyingMinXp,
        theme: record.theme,
        soundEnabled: record.soundEnabled,
        version: { increment: 1 },
      },
      create: {
        id: `${this.userId}:settings`,
        userId: this.userId,
        timezone: record.timezone,
        dayBoundaryTime: record.dayBoundaryTime,
        qualifyingDayRule: record.qualifyingDayRule,
        qualifyingMinXp: record.qualifyingMinXp,
        theme: record.theme,
        soundEnabled: record.soundEnabled,
        version: 1,
      },
    });
    return mapSettingsRow(row);
  }

  async listCategories(): Promise<CategoryRecord[]> {
    const rows = await this.db.category.findMany({
      where: { userId: this.userId },
      orderBy: { sortOrder: 'asc' },
    });
    return rows.map(mapCategoryRow);
  }

  async getCategory(id: string): Promise<CategoryRecord | null> {
    const row = await this.db.category.findFirst({ where: { id, userId: this.userId } });
    return row ? mapCategoryRow(row) : null;
  }

  async putCategory(record: CategoryRecord, expectedVersion?: number): Promise<CategoryRecord> {
    const existing = await this.db.category.findFirst({
      where: { id: record.id, userId: this.userId },
    });
    if (!existing) {
      const created = await this.db.category.create({
        data: {
          id: record.id,
          userId: this.userId,
          name: record.name,
          color: record.color,
          isDefault: record.isDefault,
          status: record.status,
          sortOrder: record.sortOrder,
          version: 1,
        },
      });
      return mapCategoryRow(created);
    }

    if (expectedVersion !== undefined) {
      const updated = await this.db.category.updateMany({
        where: { id: record.id, userId: this.userId, version: expectedVersion },
        data: {
          name: record.name,
          color: record.color,
          status: record.status,
          sortOrder: record.sortOrder,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        const latest = await this.db.category.findFirst({
          where: { id: record.id, userId: this.userId },
        });
        if (!latest) throw new NotFoundError('Category not found.');
        throw new ConflictError('category', latest.id, latest.version, mapCategoryRow(latest));
      }
      const latest = await this.db.category.findUniqueOrThrow({ where: { id: record.id } });
      return mapCategoryRow(latest);
    }

    const row = await this.db.category.update({
      where: { id: record.id },
      data: {
        name: record.name,
        color: record.color,
        status: record.status,
        sortOrder: record.sortOrder,
        version: { increment: 1 },
      },
    });
    return mapCategoryRow(row);
  }

  async insertCategoriesIfMissing(records: CategoryRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.category.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        name: r.name,
        color: r.color,
        isDefault: r.isDefault,
        status: r.status,
        sortOrder: r.sortOrder,
        version: r.version ?? 1,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async listAttributes(): Promise<AttributeRecord[]> {
    const rows = await this.db.attributeState.findMany({ where: { userId: this.userId } });
    return rows.map(mapAttributeRow);
  }

  async putAttributes(records: AttributeRecord[]): Promise<void> {
    for (const record of records) {
      await this.db.attributeState.upsert({
        where: { userId_code: { userId: this.userId, code: record.code } },
        update: {
          name: record.name,
          description: record.description,
          currentXp: record.currentXp,
          currentLevel: record.currentLevel,
        },
        create: {
          id: record.id.startsWith(`${this.userId}:`) ? record.id : `${this.userId}:${record.id}`,
          userId: this.userId,
          code: record.code,
          name: record.name,
          description: record.description,
          currentXp: record.currentXp,
          currentLevel: record.currentLevel,
        },
      });
    }
  }

  async listAttributeTransactions(): Promise<AttributeTransactionRecord[]> {
    const rows = await this.db.attributeTransaction.findMany({
      where: { userId: this.userId },
      orderBy: { recordedAt: 'asc' },
    });
    return rows.map(mapAttributeTransactionRow);
  }

  async findAttributeTransactionsByXpTxId(
    xpTransactionId: string
  ): Promise<AttributeTransactionRecord[]> {
    const rows = await this.db.attributeTransaction.findMany({
      where: { userId: this.userId, xpTransactionId },
    });
    return rows.map(mapAttributeTransactionRow);
  }

  async insertAttributeTransactions(records: AttributeTransactionRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.attributeTransaction.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        attributeCode: r.attributeCode,
        amount: r.amount,
        reason: r.reason,
        sourceType: r.sourceType,
        sourceId: r.sourceId,
        xpTransactionId: r.xpTransactionId,
        occurredAt: r.occurredAt,
        exactTimeKnown: r.exactTimeKnown,
        recordedAt: r.recordedAt,
        ascensionDayKey: r.ascensionDayKey,
        reversalOfTransactionId: r.reversalOfTransactionId,
        isReversal: r.isReversal,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async listHabits(): Promise<HabitRecord[]> {
    const rows = await this.db.habit.findMany({
      where: { userId: this.userId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(mapHabitRow);
  }

  async getHabit(id: string): Promise<HabitRecord | null> {
    const row = await this.db.habit.findFirst({ where: { id, userId: this.userId } });
    return row ? mapHabitRow(row) : null;
  }

  async putHabit(record: HabitRecord, expectedVersion?: number): Promise<HabitRecord> {
    const existing = await this.db.habit.findFirst({
      where: { id: record.id, userId: this.userId },
    });
    if (!existing) {
      const row = await this.db.habit.create({
        data: {
          id: record.id,
          userId: this.userId,
          name: record.name,
          description: record.description,
          categoryId: record.categoryId,
          trackingType: record.trackingType,
          targetValue: record.targetValue,
          targetUnit: record.targetUnit,
          frequencyConfig: record.frequencyConfig as unknown as Prisma.InputJsonValue,
          difficulty: record.difficulty,
          xpReward: record.xpReward,
          primaryAttributeCode: record.primaryAttributeCode,
          secondaryAttributeCode: record.secondaryAttributeCode,
          status: record.status,
          startDate: record.startDate,
          endDate: record.endDate,
          legacySource: record.legacySource ?? null,
          version: 1,
        },
      });
      return mapHabitRow(row);
    }

    if (expectedVersion !== undefined) {
      const updated = await this.db.habit.updateMany({
        where: { id: record.id, userId: this.userId, version: expectedVersion },
        data: {
          name: record.name,
          description: record.description,
          categoryId: record.categoryId,
          trackingType: record.trackingType,
          targetValue: record.targetValue,
          targetUnit: record.targetUnit,
          frequencyConfig: record.frequencyConfig as unknown as Prisma.InputJsonValue,
          difficulty: record.difficulty,
          xpReward: record.xpReward,
          primaryAttributeCode: record.primaryAttributeCode,
          secondaryAttributeCode: record.secondaryAttributeCode,
          status: record.status,
          startDate: record.startDate,
          endDate: record.endDate,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        const latest = await this.db.habit.findFirst({
          where: { id: record.id, userId: this.userId },
        });
        if (!latest) throw new NotFoundError('Habit not found.');
        throw new ConflictError('habit', latest.id, latest.version, mapHabitRow(latest));
      }
      const latest = await this.db.habit.findUniqueOrThrow({ where: { id: record.id } });
      return mapHabitRow(latest);
    }

    const row = await this.db.habit.update({
      where: { id: record.id },
      data: {
        name: record.name,
        description: record.description,
        categoryId: record.categoryId,
        trackingType: record.trackingType,
        targetValue: record.targetValue,
        targetUnit: record.targetUnit,
        frequencyConfig: record.frequencyConfig as unknown as Prisma.InputJsonValue,
        difficulty: record.difficulty,
        xpReward: record.xpReward,
        primaryAttributeCode: record.primaryAttributeCode,
        secondaryAttributeCode: record.secondaryAttributeCode,
        status: record.status,
        startDate: record.startDate,
        endDate: record.endDate,
        version: { increment: 1 },
      },
    });
    return mapHabitRow(row);
  }

  async insertHabitsIfMissing(records: HabitRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.habit.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        name: r.name,
        description: r.description,
        categoryId: r.categoryId,
        trackingType: r.trackingType,
        targetValue: r.targetValue,
        targetUnit: r.targetUnit,
        frequencyConfig: r.frequencyConfig as unknown as Prisma.InputJsonValue,
        difficulty: r.difficulty,
        xpReward: r.xpReward,
        primaryAttributeCode: r.primaryAttributeCode,
        secondaryAttributeCode: r.secondaryAttributeCode,
        status: r.status,
        startDate: r.startDate,
        endDate: r.endDate,
        legacySource: r.legacySource ?? null,
        version: r.version ?? 1,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async listHabitCompletions(filter?: {
    habitId?: string;
    dayKey?: string;
  }): Promise<HabitCompletionRecord[]> {
    const rows = await this.db.habitCompletion.findMany({
      where: {
        userId: this.userId,
        habitId: filter?.habitId,
        ascensionDayKey: filter?.dayKey,
      },
      orderBy: { recordedAt: 'asc' },
    });
    return rows.map(mapHabitCompletionRow);
  }

  async getHabitCompletion(id: string): Promise<HabitCompletionRecord | null> {
    const row = await this.db.habitCompletion.findFirst({ where: { id, userId: this.userId } });
    return row ? mapHabitCompletionRow(row) : null;
  }

  async putHabitCompletion(record: HabitCompletionRecord): Promise<HabitCompletionRecord> {
    const row = await this.db.habitCompletion.upsert({
      where: { id: record.id },
      update: {
        status: record.status,
        reversedByEventId: record.reversedByEventId,
      },
      create: {
        id: record.id,
        userId: this.userId,
        habitId: record.habitId,
        habitNameSnapshot: record.habitNameSnapshot,
        categoryIdSnapshot: record.categoryIdSnapshot,
        primaryAttributeSnapshot: record.primaryAttributeSnapshot,
        secondaryAttributeSnapshot: record.secondaryAttributeSnapshot,
        xpAwardedSnapshot: record.xpAwardedSnapshot,
        occurredAt: record.occurredAt,
        exactTimeKnown: record.exactTimeKnown,
        recordedAt: record.recordedAt,
        ascensionDayKey: record.ascensionDayKey,
        timezone: record.timezone,
        value: record.value,
        unitSnapshot: record.unitSnapshot,
        note: record.note,
        status: record.status,
        reversedByEventId: record.reversedByEventId,
        xpTransactionId: record.xpTransactionId,
        legacyMetadata: record.legacyMetadata
          ? (record.legacyMetadata as Prisma.InputJsonValue)
          : Prisma.DbNull,
      },
    });
    return mapHabitCompletionRow(row);
  }

  async insertHabitCompletionsIfMissing(records: HabitCompletionRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.habitCompletion.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        habitId: r.habitId,
        habitNameSnapshot: r.habitNameSnapshot,
        categoryIdSnapshot: r.categoryIdSnapshot,
        primaryAttributeSnapshot: r.primaryAttributeSnapshot,
        secondaryAttributeSnapshot: r.secondaryAttributeSnapshot,
        xpAwardedSnapshot: r.xpAwardedSnapshot,
        occurredAt: r.occurredAt,
        exactTimeKnown: r.exactTimeKnown,
        recordedAt: r.recordedAt,
        ascensionDayKey: r.ascensionDayKey,
        timezone: r.timezone,
        value: r.value,
        unitSnapshot: r.unitSnapshot,
        note: r.note,
        status: r.status,
        reversedByEventId: r.reversedByEventId,
        xpTransactionId: r.xpTransactionId,
        legacyMetadata: r.legacyMetadata
          ? (r.legacyMetadata as Prisma.InputJsonValue)
          : Prisma.DbNull,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async listQuests(): Promise<QuestRecord[]> {
    const rows = await this.db.quest.findMany({
      where: { userId: this.userId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(mapQuestRow);
  }

  async getQuest(id: string): Promise<QuestRecord | null> {
    const row = await this.db.quest.findFirst({ where: { id, userId: this.userId } });
    return row ? mapQuestRow(row) : null;
  }

  async putQuest(record: QuestRecord, expectedVersion?: number): Promise<QuestRecord> {
    const existing = await this.db.quest.findFirst({
      where: { id: record.id, userId: this.userId },
    });
    if (!existing) {
      const row = await this.db.quest.create({
        data: {
          id: record.id,
          userId: this.userId,
          title: record.title,
          description: record.description,
          type: record.type,
          categoryId: record.categoryId,
          difficulty: record.difficulty,
          xpReward: record.xpReward,
          primaryAttributeCode: record.primaryAttributeCode,
          secondaryAttributeCode: record.secondaryAttributeCode,
          dueDate: record.dueDate,
          recurrenceConfig: record.recurrenceConfig
            ? (record.recurrenceConfig as Prisma.InputJsonValue)
            : Prisma.DbNull,
          attachmentMeta: record.attachmentMeta
            ? (record.attachmentMeta as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
          status: record.status,
          version: 1,
        },
      });
      return mapQuestRow(row);
    }

    if (expectedVersion !== undefined) {
      const updated = await this.db.quest.updateMany({
        where: { id: record.id, userId: this.userId, version: expectedVersion },
        data: {
          title: record.title,
          description: record.description,
          type: record.type,
          categoryId: record.categoryId,
          difficulty: record.difficulty,
          xpReward: record.xpReward,
          primaryAttributeCode: record.primaryAttributeCode,
          secondaryAttributeCode: record.secondaryAttributeCode,
          dueDate: record.dueDate,
          recurrenceConfig: record.recurrenceConfig
            ? (record.recurrenceConfig as Prisma.InputJsonValue)
            : Prisma.DbNull,
          attachmentMeta: record.attachmentMeta
            ? (record.attachmentMeta as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
          status: record.status,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        const latest = await this.db.quest.findFirst({
          where: { id: record.id, userId: this.userId },
        });
        if (!latest) throw new NotFoundError('Quest not found.');
        throw new ConflictError('quest', latest.id, latest.version, mapQuestRow(latest));
      }
      const latest = await this.db.quest.findUniqueOrThrow({ where: { id: record.id } });
      return mapQuestRow(latest);
    }

    const row = await this.db.quest.update({
      where: { id: record.id },
      data: {
        title: record.title,
        description: record.description,
        type: record.type,
        categoryId: record.categoryId,
        difficulty: record.difficulty,
        xpReward: record.xpReward,
        primaryAttributeCode: record.primaryAttributeCode,
        secondaryAttributeCode: record.secondaryAttributeCode,
        dueDate: record.dueDate,
        recurrenceConfig: record.recurrenceConfig
          ? (record.recurrenceConfig as Prisma.InputJsonValue)
          : Prisma.DbNull,
        attachmentMeta: record.attachmentMeta
          ? (record.attachmentMeta as unknown as Prisma.InputJsonValue)
          : Prisma.DbNull,
        status: record.status,
        version: { increment: 1 },
      },
    });
    return mapQuestRow(row);
  }

  async insertQuestsIfMissing(records: QuestRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.quest.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        title: r.title,
        description: r.description,
        type: r.type,
        categoryId: r.categoryId,
        difficulty: r.difficulty,
        xpReward: r.xpReward,
        primaryAttributeCode: r.primaryAttributeCode,
        secondaryAttributeCode: r.secondaryAttributeCode,
        dueDate: r.dueDate,
        recurrenceConfig: r.recurrenceConfig
          ? (r.recurrenceConfig as Prisma.InputJsonValue)
          : Prisma.DbNull,
        attachmentMeta: r.attachmentMeta
          ? (r.attachmentMeta as unknown as Prisma.InputJsonValue)
          : Prisma.DbNull,
        status: r.status,
        version: r.version ?? 1,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async listQuestChecklistItems(questId?: string): Promise<QuestChecklistItemRecord[]> {
    const rows = await this.db.questChecklistItem.findMany({
      where: { userId: this.userId, questId },
      orderBy: { sortOrder: 'asc' },
    });
    return rows.map(mapQuestChecklistItemRow);
  }

  async getQuestChecklistItem(id: string): Promise<QuestChecklistItemRecord | null> {
    const row = await this.db.questChecklistItem.findFirst({
      where: { id, userId: this.userId },
    });
    return row ? mapQuestChecklistItemRow(row) : null;
  }

  async putQuestChecklistItem(record: QuestChecklistItemRecord): Promise<void> {
    await this.db.questChecklistItem.upsert({
      where: { id: record.id },
      update: {
        title: record.title,
        sortOrder: record.sortOrder,
        isRequired: record.isRequired,
        completedAt: record.completedAt,
      },
      create: {
        id: record.id,
        userId: this.userId,
        questId: record.questId,
        title: record.title,
        sortOrder: record.sortOrder,
        isRequired: record.isRequired,
        completedAt: record.completedAt,
      },
    });
  }

  async replaceQuestChecklistItems(
    questId: string,
    items: QuestChecklistItemRecord[]
  ): Promise<void> {
    await this.db.questChecklistItem.deleteMany({
      where: { userId: this.userId, questId },
    });
    if (items.length > 0) {
      await this.db.questChecklistItem.createMany({
        data: items.map((item) => ({
          id: item.id,
          userId: this.userId,
          questId: item.questId,
          title: item.title,
          sortOrder: item.sortOrder,
          isRequired: item.isRequired,
          completedAt: item.completedAt,
        })),
      });
    }
  }

  async insertQuestChecklistItemsIfMissing(records: QuestChecklistItemRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.questChecklistItem.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        questId: r.questId,
        title: r.title,
        sortOrder: r.sortOrder,
        isRequired: r.isRequired,
        completedAt: r.completedAt,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async getQuestDailyProgress(
    questId: string,
    dayKey: string
  ): Promise<QuestDailyChecklistProgressRecord | null> {
    const row = await this.db.questDailyChecklistProgress.findUnique({
      where: {
        userId_questId_ascensionDayKey: {
          userId: this.userId,
          questId,
          ascensionDayKey: dayKey,
        },
      },
    });
    return row ? mapQuestDailyProgressRow(row) : null;
  }

  async listQuestDailyProgress(): Promise<QuestDailyChecklistProgressRecord[]> {
    const rows = await this.db.questDailyChecklistProgress.findMany({
      where: { userId: this.userId },
    });
    return rows.map(mapQuestDailyProgressRow);
  }

  async putQuestDailyProgress(record: QuestDailyChecklistProgressRecord): Promise<void> {
    await this.db.questDailyChecklistProgress.upsert({
      where: {
        userId_questId_ascensionDayKey: {
          userId: this.userId,
          questId: record.questId,
          ascensionDayKey: record.ascensionDayKey,
        },
      },
      update: {
        checkedItemIds: record.checkedItemIds as Prisma.InputJsonValue,
      },
      create: {
        id: record.id,
        userId: this.userId,
        questId: record.questId,
        ascensionDayKey: record.ascensionDayKey,
        checkedItemIds: record.checkedItemIds as Prisma.InputJsonValue,
      },
    });
  }

  async insertQuestDailyProgressIfMissing(
    records: QuestDailyChecklistProgressRecord[]
  ): Promise<number> {
    let added = 0;
    for (const r of records) {
      const existing = await this.getQuestDailyProgress(r.questId, r.ascensionDayKey);
      if (!existing) {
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
    const rows = await this.db.questCompletion.findMany({
      where: {
        userId: this.userId,
        questId: filter?.questId,
        ascensionDayKey: filter?.dayKey,
      },
      orderBy: { recordedAt: 'asc' },
    });
    return rows.map(mapQuestCompletionRow);
  }

  async getQuestCompletion(id: string): Promise<QuestCompletionRecord | null> {
    const row = await this.db.questCompletion.findFirst({ where: { id, userId: this.userId } });
    return row ? mapQuestCompletionRow(row) : null;
  }

  async putQuestCompletion(record: QuestCompletionRecord): Promise<QuestCompletionRecord> {
    const row = await this.db.questCompletion.upsert({
      where: { id: record.id },
      update: {
        status: record.status,
        reversedByEventId: record.reversedByEventId,
      },
      create: {
        id: record.id,
        userId: this.userId,
        questId: record.questId,
        questTitleSnapshot: record.questTitleSnapshot,
        questTypeSnapshot: record.questTypeSnapshot,
        categoryIdSnapshot: record.categoryIdSnapshot,
        primaryAttributeSnapshot: record.primaryAttributeSnapshot,
        secondaryAttributeSnapshot: record.secondaryAttributeSnapshot,
        xpAwardedSnapshot: record.xpAwardedSnapshot,
        occurredAt: record.occurredAt,
        exactTimeKnown: record.exactTimeKnown,
        recordedAt: record.recordedAt,
        ascensionDayKey: record.ascensionDayKey,
        timezone: record.timezone,
        note: record.note,
        checklistSnapshot: record.checklistSnapshot as unknown as Prisma.InputJsonValue,
        status: record.status,
        reversedByEventId: record.reversedByEventId,
        xpTransactionId: record.xpTransactionId,
      },
    });
    return mapQuestCompletionRow(row);
  }

  async insertQuestCompletionsIfMissing(records: QuestCompletionRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.questCompletion.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        questId: r.questId,
        questTitleSnapshot: r.questTitleSnapshot,
        questTypeSnapshot: r.questTypeSnapshot,
        categoryIdSnapshot: r.categoryIdSnapshot,
        primaryAttributeSnapshot: r.primaryAttributeSnapshot,
        secondaryAttributeSnapshot: r.secondaryAttributeSnapshot,
        xpAwardedSnapshot: r.xpAwardedSnapshot,
        occurredAt: r.occurredAt,
        exactTimeKnown: r.exactTimeKnown,
        recordedAt: r.recordedAt,
        ascensionDayKey: r.ascensionDayKey,
        timezone: r.timezone,
        note: r.note,
        checklistSnapshot: r.checklistSnapshot as unknown as Prisma.InputJsonValue,
        status: r.status,
        reversedByEventId: r.reversedByEventId,
        xpTransactionId: r.xpTransactionId,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async listQuestGroups(): Promise<QuestGroupRecord[]> {
    const rows = await this.db.questGroup.findMany({
      where: { userId: this.userId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(mapQuestGroupRow);
  }

  async getQuestGroup(id: string): Promise<QuestGroupRecord | null> {
    const row = await this.db.questGroup.findFirst({ where: { id, userId: this.userId } });
    return row ? mapQuestGroupRow(row) : null;
  }

  async putQuestGroup(
    record: QuestGroupRecord,
    expectedVersion?: number
  ): Promise<QuestGroupRecord> {
    const existing = await this.db.questGroup.findFirst({
      where: { id: record.id, userId: this.userId },
    });
    if (!existing) {
      const created = await this.db.questGroup.create({
        data: {
          id: record.id,
          userId: this.userId,
          title: record.title,
          description: record.description,
          categoryId: record.categoryId,
          bonusXp: record.bonusXp,
          status: record.status,
          version: 1,
        },
      });
      return mapQuestGroupRow(created);
    }

    if (expectedVersion !== undefined) {
      const updated = await this.db.questGroup.updateMany({
        where: { id: record.id, userId: this.userId, version: expectedVersion },
        data: {
          title: record.title,
          description: record.description,
          categoryId: record.categoryId,
          bonusXp: record.bonusXp,
          status: record.status,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        const latest = await this.db.questGroup.findFirst({
          where: { id: record.id, userId: this.userId },
        });
        if (!latest) throw new NotFoundError('Quest group not found.');
        throw new ConflictError('quest_group', latest.id, latest.version, mapQuestGroupRow(latest));
      }
      const latest = await this.db.questGroup.findUniqueOrThrow({ where: { id: record.id } });
      return mapQuestGroupRow(latest);
    }

    const row = await this.db.questGroup.update({
      where: { id: record.id },
      data: {
        title: record.title,
        description: record.description,
        categoryId: record.categoryId,
        bonusXp: record.bonusXp,
        status: record.status,
        version: { increment: 1 },
      },
    });
    return mapQuestGroupRow(row);
  }

  async insertQuestGroupsIfMissing(records: QuestGroupRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.questGroup.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        title: r.title,
        description: r.description,
        categoryId: r.categoryId,
        bonusXp: r.bonusXp,
        status: r.status,
        version: r.version ?? 1,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async listQuestGroupItems(filter?: {
    questId?: string;
    groupId?: string;
  }): Promise<QuestGroupItemRecord[]> {
    const rows = await this.db.questGroupItem.findMany({
      where: {
        userId: this.userId,
        questId: filter?.questId,
        groupId: filter?.groupId,
      },
      orderBy: { sortOrder: 'asc' },
    });
    return rows.map(mapQuestGroupItemRow);
  }

  async replaceQuestGroupItems(groupId: string, items: QuestGroupItemRecord[]): Promise<void> {
    await this.db.questGroupItem.deleteMany({
      where: { userId: this.userId, groupId },
    });
    if (items.length > 0) {
      await this.db.questGroupItem.createMany({
        data: items.map((item) => ({
          id: item.id,
          userId: this.userId,
          groupId: item.groupId,
          questId: item.questId,
          sortOrder: item.sortOrder,
        })),
      });
    }
  }

  async insertQuestGroupItemsIfMissing(records: QuestGroupItemRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.questGroupItem.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        groupId: r.groupId,
        questId: r.questId,
        sortOrder: r.sortOrder,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async listQuestGroupBonusAwards(): Promise<QuestGroupBonusAwardRecord[]> {
    const rows = await this.db.questGroupBonusAward.findMany({ where: { userId: this.userId } });
    return rows.map(mapQuestGroupBonusRow);
  }

  async putQuestGroupBonusAward(record: QuestGroupBonusAwardRecord): Promise<void> {
    await this.db.questGroupBonusAward.upsert({
      where: { id: record.id },
      update: {
        status: record.status,
        reversedByEventId: record.reversedByEventId,
      },
      create: {
        id: record.id,
        userId: this.userId,
        groupId: record.groupId,
        occurrenceKey: record.occurrenceKey,
        ascensionDayKey: record.ascensionDayKey,
        bonusXp: record.bonusXp,
        status: record.status,
        xpTransactionId: record.xpTransactionId,
        reversedByEventId: record.reversedByEventId,
        occurredAt: record.occurredAt,
        recordedAt: record.recordedAt,
      },
    });
  }

  async insertQuestGroupBonusAwardsIfMissing(
    records: QuestGroupBonusAwardRecord[]
  ): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.questGroupBonusAward.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        groupId: r.groupId,
        occurrenceKey: r.occurrenceKey,
        ascensionDayKey: r.ascensionDayKey,
        bonusXp: r.bonusXp,
        status: r.status,
        xpTransactionId: r.xpTransactionId,
        reversedByEventId: r.reversedByEventId,
        occurredAt: r.occurredAt,
        recordedAt: r.recordedAt,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async listXpTransactions(dayKey?: string): Promise<XpTransactionRecord[]> {
    const rows = await this.db.xpTransaction.findMany({
      where: { userId: this.userId, ascensionDayKey: dayKey },
      orderBy: { recordedAt: 'asc' },
    });
    return rows.map(mapXpTransactionRow);
  }

  async getXpTransaction(id: string): Promise<XpTransactionRecord | null> {
    const row = await this.db.xpTransaction.findFirst({ where: { id, userId: this.userId } });
    return row ? mapXpTransactionRow(row) : null;
  }

  async findXpReversal(originalTransactionId: string): Promise<XpTransactionRecord | null> {
    const row = await this.db.xpTransaction.findFirst({
      where: { userId: this.userId, reversalOfTransactionId: originalTransactionId },
    });
    return row ? mapXpTransactionRow(row) : null;
  }

  async insertXpTransactions(records: XpTransactionRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.xpTransaction.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        amount: r.amount,
        reason: r.reason,
        sourceType: r.sourceType,
        sourceId: r.sourceId,
        occurredAt: r.occurredAt,
        exactTimeKnown: r.exactTimeKnown,
        recordedAt: r.recordedAt,
        ascensionDayKey: r.ascensionDayKey,
        reversalOfTransactionId: r.reversalOfTransactionId,
        isReversal: r.isReversal,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async listActivityEvents(filter?: {
    dayKey?: string;
    type?: string;
    entityType?: string;
    limit?: number;
  }): Promise<ActivityEventRecord[]> {
    const rows = await this.db.activityEvent.findMany({
      where: {
        userId: this.userId,
        ascensionDayKey: filter?.dayKey,
        type: filter?.type,
        entityType: filter?.entityType,
      },
      orderBy: { recordedAt: 'desc' },
      take: filter?.limit,
    });
    return rows.map(mapActivityEventRow);
  }

  async insertActivityEvents(records: ActivityEventRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.activityEvent.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        type: r.type,
        entityType: r.entityType ?? null,
        entityId: r.entityId ?? null,
        occurredAt: r.occurredAt,
        exactTimeKnown: r.exactTimeKnown ?? r.occurredAt !== null,
        recordedAt: r.recordedAt,
        ascensionDayKey: r.ascensionDayKey ?? null,
        timezone: r.timezone,
        data: r.data as Prisma.InputJsonValue,
        schemaVersion: r.schemaVersion,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async listDailyRecords(): Promise<DailyRecord[]> {
    const rows = await this.db.dailyRecord.findMany({
      where: { userId: this.userId },
      orderBy: { dayKey: 'asc' },
    });
    return rows.map(mapDailyRecordRow);
  }

  async getDailyRecordByDayKey(dayKey: string): Promise<DailyRecord | null> {
    const row = await this.db.dailyRecord.findUnique({
      where: { userId_dayKey: { userId: this.userId, dayKey } },
    });
    return row ? mapDailyRecordRow(row) : null;
  }

  async putDailyRecord(record: DailyRecord): Promise<DailyRecord> {
    const row = await this.db.dailyRecord.upsert({
      where: { userId_dayKey: { userId: this.userId, dayKey: record.dayKey } },
      update: {
        timezone: record.timezone,
        qualifiesForStreak: record.qualifiesForStreak,
        xpEarned: record.xpEarned,
        completedHabitCount: record.completedHabitCount,
        completedQuestCount: record.completedQuestCount,
        isRestDay: record.isRestDay,
        reflection: record.reflection,
        legacyMetadata: record.legacyMetadata
          ? (record.legacyMetadata as Prisma.InputJsonValue)
          : Prisma.DbNull,
      },
      create: {
        id: record.id.startsWith(`${this.userId}:`) ? record.id : `${this.userId}:${record.id}`,
        userId: this.userId,
        dayKey: record.dayKey,
        timezone: record.timezone,
        qualifiesForStreak: record.qualifiesForStreak,
        xpEarned: record.xpEarned,
        completedHabitCount: record.completedHabitCount,
        completedQuestCount: record.completedQuestCount,
        isRestDay: record.isRestDay,
        reflection: record.reflection,
        legacyMetadata: record.legacyMetadata
          ? (record.legacyMetadata as Prisma.InputJsonValue)
          : Prisma.DbNull,
      },
    });
    return mapDailyRecordRow(row);
  }

  async upsertDailyRecordsMerge(records: DailyRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      const existing = await this.getDailyRecordByDayKey(r.dayKey);
      if (!existing) {
        await this.putDailyRecord(r);
        added++;
      }
    }
    return added;
  }

  async listDailyReviews(): Promise<DailyReviewRecord[]> {
    const rows = await this.db.dailyReview.findMany({
      where: { userId: this.userId },
      orderBy: { dayKey: 'desc' },
    });
    return rows.map(mapDailyReviewRow);
  }

  async getDailyReviewByDayKey(dayKey: string): Promise<DailyReviewRecord | null> {
    const row = await this.db.dailyReview.findUnique({
      where: { userId_dayKey: { userId: this.userId, dayKey } },
    });
    return row ? mapDailyReviewRow(row) : null;
  }

  async putDailyReview(
    record: DailyReviewRecord,
    expectedVersion?: number
  ): Promise<DailyReviewRecord> {
    const existing = await this.db.dailyReview.findUnique({
      where: { userId_dayKey: { userId: this.userId, dayKey: record.dayKey } },
    });

    if (!existing) {
      const created = await this.db.dailyReview.create({
        data: {
          id: record.id,
          userId: this.userId,
          dayKey: record.dayKey,
          completedSummary: record.completedSummary,
          wentWell: record.wentWell,
          learned: record.learned,
          needsAttention: record.needsAttention,
          tomorrowFocus: record.tomorrowFocus,
          mood: record.mood,
          energy: record.energy,
          version: 1,
        },
      });
      return mapDailyReviewRow(created);
    }

    if (expectedVersion !== undefined) {
      const updated = await this.db.dailyReview.updateMany({
        where: { userId: this.userId, dayKey: record.dayKey, version: expectedVersion },
        data: {
          completedSummary: record.completedSummary,
          wentWell: record.wentWell,
          learned: record.learned,
          needsAttention: record.needsAttention,
          tomorrowFocus: record.tomorrowFocus,
          mood: record.mood,
          energy: record.energy,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        const latest = await this.db.dailyReview.findUniqueOrThrow({
          where: { userId_dayKey: { userId: this.userId, dayKey: record.dayKey } },
        });
        throw new ConflictError(
          'daily_review',
          latest.id,
          latest.version,
          mapDailyReviewRow(latest)
        );
      }
      const latest = await this.db.dailyReview.findUniqueOrThrow({
        where: { userId_dayKey: { userId: this.userId, dayKey: record.dayKey } },
      });
      return mapDailyReviewRow(latest);
    }

    const row = await this.db.dailyReview.update({
      where: { userId_dayKey: { userId: this.userId, dayKey: record.dayKey } },
      data: {
        completedSummary: record.completedSummary,
        wentWell: record.wentWell,
        learned: record.learned,
        needsAttention: record.needsAttention,
        tomorrowFocus: record.tomorrowFocus,
        mood: record.mood,
        energy: record.energy,
        version: { increment: 1 },
      },
    });
    return mapDailyReviewRow(row);
  }

  async insertDailyReviewsIfMissing(records: DailyReviewRecord[]): Promise<number> {
    let added = 0;
    for (const r of records) {
      const existing = await this.getDailyReviewByDayKey(r.dayKey);
      if (!existing) {
        await this.putDailyReview(r);
        added++;
      }
    }
    return added;
  }

  async listMigrationArchives(): Promise<MigrationArchiveRecord[]> {
    const rows = await this.db.migrationArchive.findMany({ where: { userId: this.userId } });
    return rows.map(mapMigrationArchiveRow);
  }

  async upsertMigrationArchive(record: MigrationArchiveRecord): Promise<void> {
    await this.db.migrationArchive.upsert({
      where: { userId_sourceKey: { userId: this.userId, sourceKey: record.sourceKey } },
      update: {
        rawPayload: record.rawPayload,
        migratedAt: record.migratedAt,
        schemaVersion: record.schemaVersion,
        summary: record.summary as unknown as Prisma.InputJsonValue,
      },
      create: {
        id: record.id.startsWith(`${this.userId}:`) ? record.id : `${this.userId}:${record.id}`,
        userId: this.userId,
        sourceKey: record.sourceKey,
        rawPayload: record.rawPayload,
        migratedAt: record.migratedAt,
        schemaVersion: record.schemaVersion,
        summary: record.summary as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async listWeeklyReviews(): Promise<WeeklyReviewRecord[]> {
    const rows = await this.db.weeklyReview.findMany({
      where: { userId: this.userId },
      orderBy: { weekStartDayKey: 'desc' },
    });
    return rows.map(mapWeeklyReviewRow);
  }

  async getWeeklyReviewByStartKey(weekStartDayKey: string): Promise<WeeklyReviewRecord | null> {
    const row = await this.db.weeklyReview.findUnique({
      where: { userId_weekStartDayKey: { userId: this.userId, weekStartDayKey } },
    });
    return row ? mapWeeklyReviewRow(row) : null;
  }

  putWeeklyReview(
    record: WeeklyReviewRecord,
    expectedVersion?: number
  ): Promise<WeeklyReviewRecord> {
    return putWeeklyReviewPrisma(this.db, this.userId, record, expectedVersion);
  }

  async listSkills(): Promise<SkillRecord[]> {
    const rows = await this.db.skill.findMany({
      where: { userId: this.userId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(mapSkillRow);
  }

  async getSkill(id: string): Promise<SkillRecord | null> {
    const row = await this.db.skill.findFirst({ where: { id, userId: this.userId } });
    return row ? mapSkillRow(row) : null;
  }

  putSkill(record: SkillRecord, expectedVersion?: number): Promise<SkillRecord> {
    return putSkillPrisma(this.db, this.userId, record, expectedVersion);
  }

  async listSkillStages(skillId?: string): Promise<SkillStageRecord[]> {
    const rows = await this.db.skillStage.findMany({
      where: { userId: this.userId, skillId },
      orderBy: { sortOrder: 'asc' },
    });
    return rows.map(mapSkillStageRow);
  }

  async getSkillStage(id: string): Promise<SkillStageRecord | null> {
    const row = await this.db.skillStage.findFirst({ where: { id, userId: this.userId } });
    return row ? mapSkillStageRow(row) : null;
  }

  putSkillStage(record: SkillStageRecord, expectedVersion?: number): Promise<SkillStageRecord> {
    return putSkillStagePrisma(this.db, this.userId, record, expectedVersion);
  }

  async listSkillStageActivities(stageId?: string): Promise<SkillStageActivityRecord[]> {
    const rows = await this.db.skillStageActivity.findMany({
      where: { userId: this.userId, stageId },
      orderBy: { sortOrder: 'asc' },
    });
    return rows.map(mapSkillStageActivityRow);
  }

  async putSkillStageActivity(record: SkillStageActivityRecord): Promise<void> {
    await this.db.skillStageActivity.upsert({
      where: { id: record.id },
      update: {
        title: record.title,
        isRequired: record.isRequired,
        sortOrder: record.sortOrder,
      },
      create: {
        id: record.id,
        userId: this.userId,
        stageId: record.stageId,
        activityType: record.activityType,
        activityId: record.activityId,
        title: record.title,
        isRequired: record.isRequired,
        sortOrder: record.sortOrder,
      },
    });
  }

  async deleteSkillStageActivity(id: string): Promise<void> {
    await this.db.skillStageActivity.deleteMany({ where: { id, userId: this.userId } });
  }

  async listSkillStageProgress(stageId?: string): Promise<SkillStageProgressRecord[]> {
    const rows = await this.db.skillStageProgress.findMany({
      where: { userId: this.userId, stageId },
    });
    return rows.map(mapSkillStageProgressRow);
  }

  async upsertSkillStageProgress(record: SkillStageProgressRecord): Promise<void> {
    await this.db.skillStageProgress.upsert({
      where: {
        userId_stageId_progressKey: {
          userId: this.userId,
          stageId: record.stageId,
          progressKey: record.progressKey,
        },
      },
      update: {
        currentValue: record.currentValue,
        targetValue: record.targetValue,
      },
      create: {
        id: record.id.startsWith(`${this.userId}:`) ? record.id : `${this.userId}:${record.id}`,
        userId: this.userId,
        stageId: record.stageId,
        progressKey: record.progressKey,
        currentValue: record.currentValue,
        targetValue: record.targetValue,
      },
    });
  }

  async listDungeonTemplates(): Promise<DungeonTemplateRecord[]> {
    const rows = await this.db.dungeonTemplate.findMany({
      where: { userId: this.userId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(mapDungeonTemplateRow);
  }

  async insertDungeonTemplatesIfMissing(records: DungeonTemplateRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.dungeonTemplate.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        name: r.name,
        description: r.description,
        categoryId: r.categoryId,
        difficulty: r.difficulty,
        durationDays: r.durationDays,
        checkpointTemplate: r.checkpointTemplate as unknown as Prisma.InputJsonValue,
        completionConfig: r.completionConfig as unknown as Prisma.InputJsonValue,
        safetyNotes: r.safetyNotes,
        isBuiltIn: r.isBuiltIn,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async listDungeonInstances(): Promise<DungeonInstanceRecord[]> {
    const rows = await this.db.dungeonInstance.findMany({
      where: { userId: this.userId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(mapDungeonInstanceRow);
  }

  async getDungeonInstance(id: string): Promise<DungeonInstanceRecord | null> {
    const row = await this.db.dungeonInstance.findFirst({ where: { id, userId: this.userId } });
    return row ? mapDungeonInstanceRow(row) : null;
  }

  putDungeonInstance(
    record: DungeonInstanceRecord,
    expectedVersion?: number
  ): Promise<DungeonInstanceRecord> {
    return putDungeonInstancePrisma(this.db, this.userId, record, expectedVersion);
  }

  async listDungeonCheckpoints(dungeonInstanceId?: string): Promise<DungeonCheckpointRecord[]> {
    const rows = await this.db.dungeonCheckpoint.findMany({
      where: { userId: this.userId, dungeonInstanceId },
      orderBy: { sortOrder: 'asc' },
    });
    return rows.map(mapDungeonCheckpointRow);
  }

  async getDungeonCheckpoint(id: string): Promise<DungeonCheckpointRecord | null> {
    const row = await this.db.dungeonCheckpoint.findFirst({ where: { id, userId: this.userId } });
    return row ? mapDungeonCheckpointRow(row) : null;
  }

  putDungeonCheckpoint(
    record: DungeonCheckpointRecord,
    expectedVersion?: number
  ): Promise<DungeonCheckpointRecord> {
    return putDungeonCheckpointPrisma(this.db, this.userId, record, expectedVersion);
  }

  async listDungeonActivityLinks(dungeonInstanceId?: string): Promise<DungeonActivityLinkRecord[]> {
    const rows = await this.db.dungeonActivityLink.findMany({
      where: { userId: this.userId, dungeonInstanceId },
    });
    return rows.map(mapDungeonActivityLinkRow);
  }

  async putDungeonActivityLink(record: DungeonActivityLinkRecord): Promise<void> {
    await this.db.dungeonActivityLink.upsert({
      where: { id: record.id },
      update: { isRequired: record.isRequired },
      create: {
        id: record.id,
        userId: this.userId,
        dungeonInstanceId: record.dungeonInstanceId,
        activityType: record.activityType,
        activityId: record.activityId,
        isRequired: record.isRequired,
      },
    });
  }

  async deleteDungeonActivityLink(id: string): Promise<void> {
    await this.db.dungeonActivityLink.deleteMany({ where: { id, userId: this.userId } });
  }

  async listAchievements(): Promise<AchievementRecord[]> {
    const rows = await this.db.achievement.findMany({ where: { userId: this.userId } });
    return rows.map(mapAchievementRow);
  }

  async insertAchievementsIfMissing(records: AchievementRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.achievement.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        code: r.code,
        name: r.name,
        description: r.description,
        icon: r.icon,
        category: r.category,
        rarity: r.rarity,
        unlockConfig: r.unlockConfig as unknown as Prisma.InputJsonValue,
        xpReward: r.xpReward,
        isBuiltIn: r.isBuiltIn,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async listAchievementUnlocks(): Promise<AchievementUnlockRecord[]> {
    const rows = await this.db.achievementUnlock.findMany({ where: { userId: this.userId } });
    return rows.map(mapAchievementUnlockRow);
  }

  async putAchievementUnlock(record: AchievementUnlockRecord): Promise<void> {
    await this.db.achievementUnlock.upsert({
      where: { id: record.id },
      update: {
        status: record.status,
        revokedAt: record.revokedAt,
        progressSnapshot: record.progressSnapshot as unknown as Prisma.InputJsonValue,
      },
      create: {
        id: record.id,
        userId: this.userId,
        achievementId: record.achievementId,
        unlockedAt: record.unlockedAt,
        progressSnapshot: record.progressSnapshot as unknown as Prisma.InputJsonValue,
        status: record.status,
        revokedAt: record.revokedAt,
      },
    });
  }

  async listMilestones(): Promise<MilestoneRecord[]> {
    const rows = await this.db.milestone.findMany({ where: { userId: this.userId } });
    return rows.map(mapMilestoneRow);
  }

  async insertMilestonesIfMissing(records: MilestoneRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.milestone.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        code: r.code,
        name: r.name,
        description: r.description,
        unlockConfig: r.unlockConfig as unknown as Prisma.InputJsonValue,
        rewardId: r.rewardId,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  async putMilestone(record: MilestoneRecord): Promise<void> {
    await this.db.milestone.upsert({
      where: { id: record.id },
      update: {
        rewardId: record.rewardId,
        name: record.name,
        description: record.description,
      },
      create: {
        id: record.id,
        userId: this.userId,
        code: record.code,
        name: record.name,
        description: record.description,
        unlockConfig: record.unlockConfig as unknown as Prisma.InputJsonValue,
        rewardId: record.rewardId,
      },
    });
  }

  async listRewards(): Promise<RewardRecord[]> {
    const rows = await this.db.reward.findMany({
      where: { userId: this.userId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(mapRewardRow);
  }

  async getReward(id: string): Promise<RewardRecord | null> {
    const row = await this.db.reward.findFirst({ where: { id, userId: this.userId } });
    return row ? mapRewardRow(row) : null;
  }

  putReward(record: RewardRecord, expectedVersion?: number): Promise<RewardRecord> {
    return putRewardPrisma(this.db, this.userId, record, expectedVersion);
  }

  async listReminders(): Promise<ReminderRecord[]> {
    const rows = await this.db.reminder.findMany({
      where: { userId: this.userId },
      orderBy: { time: 'asc' },
    });
    return rows.map(mapReminderRow);
  }

  async getReminder(id: string): Promise<ReminderRecord | null> {
    const row = await this.db.reminder.findFirst({ where: { id, userId: this.userId } });
    return row ? mapReminderRow(row) : null;
  }

  putReminder(record: ReminderRecord, expectedVersion?: number): Promise<ReminderRecord> {
    return putReminderPrisma(this.db, this.userId, record, expectedVersion);
  }

  async deleteReminder(id: string): Promise<void> {
    await this.db.reminder.deleteMany({ where: { id, userId: this.userId } });
  }

  async listNotificationEvents(): Promise<NotificationEventRecord[]> {
    const rows = await this.db.notificationEvent.findMany({
      where: { userId: this.userId },
      orderBy: { scheduledAt: 'desc' },
      take: 100,
    });
    return rows.map(mapNotificationEventRow);
  }

  async insertNotificationEvents(records: NotificationEventRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const res = await this.db.notificationEvent.createMany({
      data: records.map((r) => ({
        id: r.id,
        userId: this.userId,
        reminderId: r.reminderId,
        scheduledAt: r.scheduledAt,
        triggeredAt: r.triggeredAt,
        status: r.status,
        errorMessage: r.errorMessage,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }
}

export class PrismaCloudDataStore implements CloudDataStore {
  constructor(private readonly getClient: () => PrismaClient = getPrismaClient) {}

  async runInTx<T>(userId: string, fn: (tx: CloudTxContext) => Promise<T>): Promise<T> {
    const client = this.getClient();
    return client.$transaction(
      async (prismaTx) => {
        const ctx = new PrismaTxContextImpl(prismaTx, userId);
        return fn(ctx);
      },
      { maxWait: 10_000, timeout: 30_000 }
    );
  }

  async loadCoreDataset(userId: string): Promise<CoreUserDataset> {
    const db = this.getClient();
    const [
      profile,
      settings,
      categories,
      attributes,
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
      weeklyReviews,
      migrationArchives,
      skills,
      skillStages,
      skillStageActivities,
      skillStageProgress,
      dungeonTemplates,
      dungeonInstances,
      dungeonCheckpoints,
      dungeonActivityLinks,
      achievements,
      achievementUnlocks,
      milestones,
      rewards,
      reminders,
      notificationEvents,
    ] = await Promise.all([
      db.profile.findUnique({ where: { userId } }),
      db.settings.findUnique({ where: { userId } }),
      db.category.findMany({ where: { userId }, orderBy: { sortOrder: 'asc' } }),
      db.attributeState.findMany({ where: { userId } }),
      db.habit.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      db.habitCompletion.findMany({ where: { userId }, orderBy: { recordedAt: 'asc' } }),
      db.quest.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      db.questChecklistItem.findMany({ where: { userId }, orderBy: { sortOrder: 'asc' } }),
      db.questDailyChecklistProgress.findMany({ where: { userId } }),
      db.questCompletion.findMany({ where: { userId }, orderBy: { recordedAt: 'asc' } }),
      db.questGroup.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      db.questGroupItem.findMany({ where: { userId }, orderBy: { sortOrder: 'asc' } }),
      db.questGroupBonusAward.findMany({ where: { userId } }),
      db.xpTransaction.findMany({ where: { userId }, orderBy: { recordedAt: 'asc' } }),
      db.attributeTransaction.findMany({ where: { userId }, orderBy: { recordedAt: 'asc' } }),
      db.activityEvent.findMany({ where: { userId }, orderBy: { recordedAt: 'asc' } }),
      db.dailyRecord.findMany({ where: { userId }, orderBy: { dayKey: 'asc' } }),
      db.dailyReview.findMany({ where: { userId }, orderBy: { dayKey: 'desc' } }),
      db.weeklyReview.findMany({ where: { userId }, orderBy: { weekStartDayKey: 'desc' } }),
      db.migrationArchive.findMany({ where: { userId } }),
      db.skill.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      db.skillStage.findMany({ where: { userId }, orderBy: { sortOrder: 'asc' } }),
      db.skillStageActivity.findMany({ where: { userId }, orderBy: { sortOrder: 'asc' } }),
      db.skillStageProgress.findMany({ where: { userId } }),
      db.dungeonTemplate.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      db.dungeonInstance.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
      db.dungeonCheckpoint.findMany({ where: { userId }, orderBy: { sortOrder: 'asc' } }),
      db.dungeonActivityLink.findMany({ where: { userId } }),
      db.achievement.findMany({ where: { userId } }),
      db.achievementUnlock.findMany({ where: { userId } }),
      db.milestone.findMany({ where: { userId } }),
      db.reward.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
      db.reminder.findMany({ where: { userId }, orderBy: { time: 'asc' } }),
      db.notificationEvent.findMany({
        where: { userId },
        orderBy: { scheduledAt: 'desc' },
        take: 100,
      }),
    ]);

    return {
      profile: profile ? mapProfileRow(profile) : null,
      settings: settings ? mapSettingsRow(settings) : null,
      categories: categories.map(mapCategoryRow),
      attributes: attributes.map(mapAttributeRow),
      habits: habits.map(mapHabitRow),
      habitCompletions: habitCompletions.map(mapHabitCompletionRow),
      quests: quests.map(mapQuestRow),
      questChecklistItems: questChecklistItems.map(mapQuestChecklistItemRow),
      questDailyChecklistProgress: questDailyChecklistProgress.map(mapQuestDailyProgressRow),
      questCompletions: questCompletions.map(mapQuestCompletionRow),
      questGroups: questGroups.map(mapQuestGroupRow),
      questGroupItems: questGroupItems.map(mapQuestGroupItemRow),
      questGroupBonusAwards: questGroupBonusAwards.map(mapQuestGroupBonusRow),
      xpTransactions: xpTransactions.map(mapXpTransactionRow),
      attributeTransactions: attributeTransactions.map(mapAttributeTransactionRow),
      activityEvents: activityEvents.map(mapActivityEventRow),
      dailyRecords: dailyRecords.map(mapDailyRecordRow),
      dailyReviews: dailyReviews.map(mapDailyReviewRow),
      weeklyReviews: weeklyReviews.map(mapWeeklyReviewRow),
      migrationArchives: migrationArchives.map(mapMigrationArchiveRow),
      skills: skills.map(mapSkillRow),
      skillStages: skillStages.map(mapSkillStageRow),
      skillStageActivities: skillStageActivities.map(mapSkillStageActivityRow),
      skillStageProgress: skillStageProgress.map(mapSkillStageProgressRow),
      dungeonTemplates: dungeonTemplates.map(mapDungeonTemplateRow),
      dungeonInstances: dungeonInstances.map(mapDungeonInstanceRow),
      dungeonCheckpoints: dungeonCheckpoints.map(mapDungeonCheckpointRow),
      dungeonActivityLinks: dungeonActivityLinks.map(mapDungeonActivityLinkRow),
      achievements: achievements.map(mapAchievementRow),
      achievementUnlocks: achievementUnlocks.map(mapAchievementUnlockRow),
      milestones: milestones.map(mapMilestoneRow),
      rewards: rewards.map(mapRewardRow),
      reminders: reminders.map(mapReminderRow),
      notificationEvents: notificationEvents.map(mapNotificationEventRow),
    };
  }
}
