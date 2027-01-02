import { Prisma, type PrismaClient } from '@prisma/client';
import type {
  AchievementRecord,
  AchievementRarity,
  AchievementUnlockCondition,
  AchievementUnlockRecord,
  AttributeCode,
  DungeonActivityLinkRecord,
  DungeonCheckpointRecord,
  DungeonDifficulty,
  DungeonInstanceRecord,
  DungeonStatus,
  DungeonTemplateRecord,
  MilestoneRecord,
  NotificationEventRecord,
  ReminderEntityType,
  ReminderRecord,
  RewardRecord,
  RewardStatus,
  SkillRecord,
  SkillStageActivityRecord,
  SkillStageActivityType,
  SkillStageCompletionConfig,
  SkillStageProgressRecord,
  SkillStageRecord,
  SkillStageStatus,
  SkillStageUnlockConfig,
  SkillStatus,
  WeeklyReviewMode,
  WeeklyReviewRecord,
} from '@/domain/types';
import { ConflictError, NotFoundError } from '../lib/errors';

export type PrismaDbLike = PrismaClient | Prisma.TransactionClient;

export function mapWeeklyReviewRow(row: Prisma.WeeklyReviewGetPayload<object>): WeeklyReviewRecord {
  return {
    id: row.id,
    weekStartDayKey: row.weekStartDayKey,
    weekEndDayKey: row.weekEndDayKey,
    mode: row.mode as WeeklyReviewMode,
    calculatedSnapshot:
      row.calculatedSnapshot as unknown as WeeklyReviewRecord['calculatedSnapshot'],
    wentWell: row.wentWell,
    progressOverlooked: row.progressOverlooked,
    learned: row.learned,
    difficulties: row.difficulties,
    needsAttention: row.needsAttention,
    nextWeekFocus: row.nextWeekFocus,
    status: row.status as 'draft' | 'completed',
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapSkillRow(row: Prisma.SkillGetPayload<object>): SkillRecord {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    icon: row.icon,
    categoryId: row.categoryId,
    primaryAttributeCode: row.primaryAttributeCode as AttributeCode,
    secondaryAttributeCode: row.secondaryAttributeCode as AttributeCode | null,
    currentLevel: row.currentLevel,
    status: row.status as SkillStatus,
    currentStageId: row.currentStageId,
    notes: row.notes,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapSkillStageRow(row: Prisma.SkillStageGetPayload<object>): SkillStageRecord {
  return {
    id: row.id,
    skillId: row.skillId,
    title: row.title,
    description: row.description,
    sortOrder: row.sortOrder,
    unlockConfig: row.unlockConfig as unknown as SkillStageUnlockConfig,
    completionConfig: row.completionConfig as unknown as SkillStageCompletionConfig,
    milestoneBonusXp: row.milestoneBonusXp,
    status: row.status as SkillStageStatus,
    unlockedAt: row.unlockedAt,
    completedAt: row.completedAt,
    version: row.version,
  };
}

export function mapSkillStageActivityRow(
  row: Prisma.SkillStageActivityGetPayload<object>
): SkillStageActivityRecord {
  return {
    id: row.id,
    stageId: row.stageId,
    activityType: row.activityType as SkillStageActivityType,
    activityId: row.activityId,
    title: row.title,
    isRequired: row.isRequired,
    sortOrder: row.sortOrder,
  };
}

export function mapSkillStageProgressRow(
  row: Prisma.SkillStageProgressGetPayload<object>
): SkillStageProgressRecord {
  return {
    id: row.id,
    stageId: row.stageId,
    progressKey: row.progressKey,
    currentValue: row.currentValue,
    targetValue: row.targetValue,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapDungeonTemplateRow(
  row: Prisma.DungeonTemplateGetPayload<object>
): DungeonTemplateRecord {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    categoryId: row.categoryId,
    difficulty: row.difficulty as DungeonDifficulty,
    durationDays: row.durationDays,
    checkpointTemplate:
      row.checkpointTemplate as unknown as DungeonTemplateRecord['checkpointTemplate'],
    completionConfig: row.completionConfig as unknown as DungeonTemplateRecord['completionConfig'],
    safetyNotes: row.safetyNotes,
    isBuiltIn: row.isBuiltIn,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapDungeonInstanceRow(
  row: Prisma.DungeonInstanceGetPayload<object>
): DungeonInstanceRecord {
  return {
    id: row.id,
    templateId: row.templateId,
    name: row.name,
    description: row.description,
    categoryId: row.categoryId,
    difficulty: row.difficulty as DungeonDifficulty,
    primaryAttributeCode: row.primaryAttributeCode as AttributeCode,
    secondaryAttributeCode: row.secondaryAttributeCode as AttributeCode | null,
    status: row.status as DungeonStatus,
    abandonReason: row.abandonReason,
    startAt: row.startAt,
    targetEndAt: row.targetEndAt,
    completedAt: row.completedAt,
    completionConfigSnapshot:
      row.completionConfigSnapshot as unknown as DungeonInstanceRecord['completionConfigSnapshot'],
    xpReward: row.xpReward,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapDungeonCheckpointRow(
  row: Prisma.DungeonCheckpointGetPayload<object>
): DungeonCheckpointRecord {
  return {
    id: row.id,
    dungeonInstanceId: row.dungeonInstanceId,
    title: row.title,
    description: row.description,
    sortOrder: row.sortOrder,
    completionConfig:
      row.completionConfig as unknown as DungeonCheckpointRecord['completionConfig'],
    status: row.status as 'pending' | 'completed',
    completedAt: row.completedAt,
    version: row.version,
  };
}

export function mapDungeonActivityLinkRow(
  row: Prisma.DungeonActivityLinkGetPayload<object>
): DungeonActivityLinkRecord {
  return {
    id: row.id,
    dungeonInstanceId: row.dungeonInstanceId,
    activityType: row.activityType as 'habit' | 'quest',
    activityId: row.activityId,
    isRequired: row.isRequired,
  };
}

export function mapAchievementRow(row: Prisma.AchievementGetPayload<object>): AchievementRecord {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    icon: row.icon,
    category: row.category,
    rarity: row.rarity as AchievementRarity,
    unlockConfig: row.unlockConfig as unknown as AchievementUnlockCondition,
    xpReward: row.xpReward,
    isBuiltIn: row.isBuiltIn,
  };
}

export function mapAchievementUnlockRow(
  row: Prisma.AchievementUnlockGetPayload<object>
): AchievementUnlockRecord {
  return {
    id: row.id,
    achievementId: row.achievementId,
    unlockedAt: row.unlockedAt,
    progressSnapshot:
      row.progressSnapshot as unknown as AchievementUnlockRecord['progressSnapshot'],
    status: row.status as 'unlocked' | 'revoked',
    revokedAt: row.revokedAt,
  };
}

export function mapMilestoneRow(row: Prisma.MilestoneGetPayload<object>): MilestoneRecord {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    unlockConfig: row.unlockConfig as unknown as AchievementUnlockCondition,
    rewardId: row.rewardId,
    createdAt: row.createdAt.toISOString(),
  };
}

export function mapRewardRow(row: Prisma.RewardGetPayload<object>): RewardRecord {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    icon: row.icon,
    rarity: row.rarity as AchievementRarity,
    estimatedCost: row.estimatedCost,
    status: row.status as RewardStatus,
    linkedMilestoneId: row.linkedMilestoneId,
    unlockedAt: row.unlockedAt,
    redeemedAt: row.redeemedAt,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapReminderRow(row: Prisma.ReminderGetPayload<object>): ReminderRecord {
  return {
    id: row.id,
    entityType: row.entityType as ReminderEntityType,
    entityId: row.entityId,
    title: row.title,
    enabled: row.enabled,
    time: row.time,
    timezone: row.timezone,
    repeatConfig: (row.repeatConfig as unknown as { days?: number[] }) ?? {},
    lastTriggeredAt: row.lastTriggeredAt,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapNotificationEventRow(
  row: Prisma.NotificationEventGetPayload<object>
): NotificationEventRecord {
  return {
    id: row.id,
    reminderId: row.reminderId,
    scheduledAt: row.scheduledAt,
    triggeredAt: row.triggeredAt,
    status: row.status as NotificationEventRecord['status'],
    errorMessage: row.errorMessage,
  };
}

export async function putSkillPrisma(
  db: PrismaDbLike,
  userId: string,
  record: SkillRecord,
  expectedVersion?: number
): Promise<SkillRecord> {
  const existing = await db.skill.findFirst({ where: { id: record.id, userId } });
  if (!existing) {
    const row = await db.skill.create({
      data: {
        id: record.id,
        userId,
        name: record.name,
        description: record.description,
        icon: record.icon,
        categoryId: record.categoryId,
        primaryAttributeCode: record.primaryAttributeCode,
        secondaryAttributeCode: record.secondaryAttributeCode,
        currentLevel: record.currentLevel,
        status: record.status,
        currentStageId: record.currentStageId,
        notes: record.notes,
        version: 1,
      },
    });
    return mapSkillRow(row);
  }

  if (expectedVersion !== undefined) {
    const updated = await db.skill.updateMany({
      where: { id: record.id, userId, version: expectedVersion },
      data: {
        name: record.name,
        description: record.description,
        icon: record.icon,
        categoryId: record.categoryId,
        primaryAttributeCode: record.primaryAttributeCode,
        secondaryAttributeCode: record.secondaryAttributeCode,
        currentLevel: record.currentLevel,
        status: record.status,
        currentStageId: record.currentStageId,
        notes: record.notes,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      const latest = await db.skill.findFirst({ where: { id: record.id, userId } });
      if (!latest) throw new NotFoundError('Skill not found.');
      throw new ConflictError('skill', latest.id, latest.version, mapSkillRow(latest));
    }
    const latest = await db.skill.findUniqueOrThrow({ where: { id: record.id } });
    return mapSkillRow(latest);
  }

  const row = await db.skill.update({
    where: { id: record.id },
    data: {
      name: record.name,
      description: record.description,
      icon: record.icon,
      categoryId: record.categoryId,
      primaryAttributeCode: record.primaryAttributeCode,
      secondaryAttributeCode: record.secondaryAttributeCode,
      currentLevel: record.currentLevel,
      status: record.status,
      currentStageId: record.currentStageId,
      notes: record.notes,
      version: { increment: 1 },
    },
  });
  return mapSkillRow(row);
}

export async function putSkillStagePrisma(
  db: PrismaDbLike,
  userId: string,
  record: SkillStageRecord,
  expectedVersion?: number
): Promise<SkillStageRecord> {
  const existing = await db.skillStage.findFirst({ where: { id: record.id, userId } });
  if (!existing) {
    const row = await db.skillStage.create({
      data: {
        id: record.id,
        userId,
        skillId: record.skillId,
        title: record.title,
        description: record.description,
        sortOrder: record.sortOrder,
        unlockConfig: record.unlockConfig as unknown as Prisma.InputJsonValue,
        completionConfig: record.completionConfig as unknown as Prisma.InputJsonValue,
        milestoneBonusXp: record.milestoneBonusXp,
        status: record.status,
        unlockedAt: record.unlockedAt,
        completedAt: record.completedAt,
        version: 1,
      },
    });
    return mapSkillStageRow(row);
  }

  if (expectedVersion !== undefined) {
    const updated = await db.skillStage.updateMany({
      where: { id: record.id, userId, version: expectedVersion },
      data: {
        title: record.title,
        description: record.description,
        status: record.status,
        unlockedAt: record.unlockedAt,
        completedAt: record.completedAt,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      const latest = await db.skillStage.findFirst({ where: { id: record.id, userId } });
      if (!latest) throw new NotFoundError('Skill stage not found.');
      throw new ConflictError('skill_stage', latest.id, latest.version, mapSkillStageRow(latest));
    }
    const latest = await db.skillStage.findUniqueOrThrow({ where: { id: record.id } });
    return mapSkillStageRow(latest);
  }

  const row = await db.skillStage.update({
    where: { id: record.id },
    data: {
      title: record.title,
      description: record.description,
      status: record.status,
      unlockedAt: record.unlockedAt,
      completedAt: record.completedAt,
      version: { increment: 1 },
    },
  });
  return mapSkillStageRow(row);
}

export async function putDungeonInstancePrisma(
  db: PrismaDbLike,
  userId: string,
  record: DungeonInstanceRecord,
  expectedVersion?: number
): Promise<DungeonInstanceRecord> {
  const existing = await db.dungeonInstance.findFirst({ where: { id: record.id, userId } });
  if (!existing) {
    const row = await db.dungeonInstance.create({
      data: {
        id: record.id,
        userId,
        templateId: record.templateId,
        name: record.name,
        description: record.description,
        categoryId: record.categoryId,
        difficulty: record.difficulty,
        primaryAttributeCode: record.primaryAttributeCode,
        secondaryAttributeCode: record.secondaryAttributeCode,
        status: record.status,
        abandonReason: record.abandonReason,
        startAt: record.startAt,
        targetEndAt: record.targetEndAt,
        completedAt: record.completedAt,
        completionConfigSnapshot:
          record.completionConfigSnapshot as unknown as Prisma.InputJsonValue,
        xpReward: record.xpReward,
        version: 1,
      },
    });
    return mapDungeonInstanceRow(row);
  }

  if (expectedVersion !== undefined) {
    const updated = await db.dungeonInstance.updateMany({
      where: { id: record.id, userId, version: expectedVersion },
      data: {
        status: record.status,
        abandonReason: record.abandonReason,
        completedAt: record.completedAt,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      const latest = await db.dungeonInstance.findFirst({ where: { id: record.id, userId } });
      if (!latest) throw new NotFoundError('Dungeon not found.');
      throw new ConflictError('dungeon', latest.id, latest.version, mapDungeonInstanceRow(latest));
    }
    const latest = await db.dungeonInstance.findUniqueOrThrow({ where: { id: record.id } });
    return mapDungeonInstanceRow(latest);
  }

  const row = await db.dungeonInstance.update({
    where: { id: record.id },
    data: {
      status: record.status,
      abandonReason: record.abandonReason,
      completedAt: record.completedAt,
      version: { increment: 1 },
    },
  });
  return mapDungeonInstanceRow(row);
}

export async function putDungeonCheckpointPrisma(
  db: PrismaDbLike,
  userId: string,
  record: DungeonCheckpointRecord,
  expectedVersion?: number
): Promise<DungeonCheckpointRecord> {
  const existing = await db.dungeonCheckpoint.findFirst({ where: { id: record.id, userId } });
  if (!existing) {
    const row = await db.dungeonCheckpoint.create({
      data: {
        id: record.id,
        userId,
        dungeonInstanceId: record.dungeonInstanceId,
        title: record.title,
        description: record.description,
        sortOrder: record.sortOrder,
        completionConfig: record.completionConfig as unknown as Prisma.InputJsonValue,
        status: record.status,
        completedAt: record.completedAt,
        version: 1,
      },
    });
    return mapDungeonCheckpointRow(row);
  }

  if (expectedVersion !== undefined) {
    const updated = await db.dungeonCheckpoint.updateMany({
      where: { id: record.id, userId, version: expectedVersion },
      data: {
        completionConfig: record.completionConfig as unknown as Prisma.InputJsonValue,
        status: record.status,
        completedAt: record.completedAt,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      const latest = await db.dungeonCheckpoint.findFirst({ where: { id: record.id, userId } });
      if (!latest) throw new NotFoundError('Dungeon checkpoint not found.');
      throw new ConflictError(
        'dungeon_checkpoint',
        latest.id,
        latest.version,
        mapDungeonCheckpointRow(latest)
      );
    }
    const latest = await db.dungeonCheckpoint.findUniqueOrThrow({ where: { id: record.id } });
    return mapDungeonCheckpointRow(latest);
  }

  const row = await db.dungeonCheckpoint.update({
    where: { id: record.id },
    data: {
      completionConfig: record.completionConfig as unknown as Prisma.InputJsonValue,
      status: record.status,
      completedAt: record.completedAt,
      version: { increment: 1 },
    },
  });
  return mapDungeonCheckpointRow(row);
}

export async function putRewardPrisma(
  db: PrismaDbLike,
  userId: string,
  record: RewardRecord,
  expectedVersion?: number
): Promise<RewardRecord> {
  const existing = await db.reward.findFirst({ where: { id: record.id, userId } });
  if (!existing) {
    const row = await db.reward.create({
      data: {
        id: record.id,
        userId,
        name: record.name,
        description: record.description,
        icon: record.icon,
        rarity: record.rarity,
        estimatedCost: record.estimatedCost,
        status: record.status,
        linkedMilestoneId: record.linkedMilestoneId,
        unlockedAt: record.unlockedAt,
        redeemedAt: record.redeemedAt,
        version: 1,
      },
    });
    return mapRewardRow(row);
  }

  if (expectedVersion !== undefined) {
    const updated = await db.reward.updateMany({
      where: { id: record.id, userId, version: expectedVersion },
      data: {
        name: record.name,
        description: record.description,
        icon: record.icon,
        rarity: record.rarity,
        estimatedCost: record.estimatedCost,
        status: record.status,
        linkedMilestoneId: record.linkedMilestoneId,
        unlockedAt: record.unlockedAt,
        redeemedAt: record.redeemedAt,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      const latest = await db.reward.findFirst({ where: { id: record.id, userId } });
      if (!latest) throw new NotFoundError('Reward not found.');
      throw new ConflictError('reward', latest.id, latest.version, mapRewardRow(latest));
    }
    const latest = await db.reward.findUniqueOrThrow({ where: { id: record.id } });
    return mapRewardRow(latest);
  }

  const row = await db.reward.update({
    where: { id: record.id },
    data: {
      name: record.name,
      description: record.description,
      icon: record.icon,
      rarity: record.rarity,
      estimatedCost: record.estimatedCost,
      status: record.status,
      linkedMilestoneId: record.linkedMilestoneId,
      unlockedAt: record.unlockedAt,
      redeemedAt: record.redeemedAt,
      version: { increment: 1 },
    },
  });
  return mapRewardRow(row);
}

export async function putWeeklyReviewPrisma(
  db: PrismaDbLike,
  userId: string,
  record: WeeklyReviewRecord,
  expectedVersion?: number
): Promise<WeeklyReviewRecord> {
  const existing = await db.weeklyReview.findUnique({
    where: { userId_weekStartDayKey: { userId, weekStartDayKey: record.weekStartDayKey } },
  });
  if (!existing) {
    const row = await db.weeklyReview.create({
      data: {
        id: record.id,
        userId,
        weekStartDayKey: record.weekStartDayKey,
        weekEndDayKey: record.weekEndDayKey,
        mode: record.mode,
        calculatedSnapshot: record.calculatedSnapshot as unknown as Prisma.InputJsonValue,
        wentWell: record.wentWell,
        progressOverlooked: record.progressOverlooked,
        learned: record.learned,
        difficulties: record.difficulties,
        needsAttention: record.needsAttention,
        nextWeekFocus: record.nextWeekFocus,
        status: record.status,
        version: 1,
      },
    });
    return mapWeeklyReviewRow(row);
  }

  if (expectedVersion !== undefined) {
    const updated = await db.weeklyReview.updateMany({
      where: { userId, weekStartDayKey: record.weekStartDayKey, version: expectedVersion },
      data: {
        mode: record.mode,
        calculatedSnapshot: record.calculatedSnapshot as unknown as Prisma.InputJsonValue,
        wentWell: record.wentWell,
        progressOverlooked: record.progressOverlooked,
        learned: record.learned,
        difficulties: record.difficulties,
        needsAttention: record.needsAttention,
        nextWeekFocus: record.nextWeekFocus,
        status: record.status,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      const latest = await db.weeklyReview.findUniqueOrThrow({
        where: { userId_weekStartDayKey: { userId, weekStartDayKey: record.weekStartDayKey } },
      });
      throw new ConflictError(
        'weekly_review',
        latest.id,
        latest.version,
        mapWeeklyReviewRow(latest)
      );
    }
    const latest = await db.weeklyReview.findUniqueOrThrow({
      where: { userId_weekStartDayKey: { userId, weekStartDayKey: record.weekStartDayKey } },
    });
    return mapWeeklyReviewRow(latest);
  }

  const row = await db.weeklyReview.update({
    where: { userId_weekStartDayKey: { userId, weekStartDayKey: record.weekStartDayKey } },
    data: {
      mode: record.mode,
      calculatedSnapshot: record.calculatedSnapshot as unknown as Prisma.InputJsonValue,
      wentWell: record.wentWell,
      progressOverlooked: record.progressOverlooked,
      learned: record.learned,
      difficulties: record.difficulties,
      needsAttention: record.needsAttention,
      nextWeekFocus: record.nextWeekFocus,
      status: record.status,
      version: { increment: 1 },
    },
  });
  return mapWeeklyReviewRow(row);
}

export async function putReminderPrisma(
  db: PrismaDbLike,
  userId: string,
  record: ReminderRecord,
  expectedVersion?: number
): Promise<ReminderRecord> {
  const existing = await db.reminder.findFirst({ where: { id: record.id, userId } });
  if (!existing) {
    const row = await db.reminder.create({
      data: {
        id: record.id,
        userId,
        entityType: record.entityType,
        entityId: record.entityId,
        title: record.title,
        enabled: record.enabled,
        time: record.time,
        timezone: record.timezone,
        repeatConfig: record.repeatConfig as unknown as Prisma.InputJsonValue,
        lastTriggeredAt: record.lastTriggeredAt,
        version: 1,
      },
    });
    return mapReminderRow(row);
  }

  if (expectedVersion !== undefined) {
    const updated = await db.reminder.updateMany({
      where: { id: record.id, userId, version: expectedVersion },
      data: {
        title: record.title,
        enabled: record.enabled,
        time: record.time,
        timezone: record.timezone,
        repeatConfig: record.repeatConfig as unknown as Prisma.InputJsonValue,
        lastTriggeredAt: record.lastTriggeredAt,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      const latest = await db.reminder.findFirst({ where: { id: record.id, userId } });
      if (!latest) throw new NotFoundError('Reminder not found.');
      throw new ConflictError('reminder', latest.id, latest.version, mapReminderRow(latest));
    }
    const latest = await db.reminder.findUniqueOrThrow({ where: { id: record.id } });
    return mapReminderRow(latest);
  }

  const row = await db.reminder.update({
    where: { id: record.id },
    data: {
      title: record.title,
      enabled: record.enabled,
      time: record.time,
      timezone: record.timezone,
      repeatConfig: record.repeatConfig as unknown as Prisma.InputJsonValue,
      lastTriggeredAt: record.lastTriggeredAt,
      version: { increment: 1 },
    },
  });
  return mapReminderRow(row);
}
