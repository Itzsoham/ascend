import type {
  AchievementRarity,
  AttributeCode,
  DungeonCheckpointRecord,
  DungeonDifficulty,
  DungeonInstanceRecord,
  DungeonStatus,
  NotificationEventRecord,
  ReminderEntityType,
  ReminderRecord,
  RewardRecord,
  RewardStatus,
  SkillRecord,
  SkillStageActivityRecord,
  SkillStageActivityType,
  SkillStageRecord,
  SkillStatus,
  WeeklyReviewMode,
  WeeklyReviewRecord,
} from '@/domain/types';
import { apiRequest } from './cloudApiClient';

export async function postSkillCloud(input: {
  templateKey?: string;
  name?: string;
  description?: string;
  icon?: string;
  categoryId?: string;
  primaryAttributeCode?: AttributeCode;
  secondaryAttributeCode?: AttributeCode | null;
  notes?: string;
  stages?: Array<{
    title: string;
    description: string;
    milestoneBonusXp: number;
    tasks: Array<{ title: string; isRequired: boolean }>;
  }>;
}): Promise<SkillRecord> {
  const res = await apiRequest<{ skill: SkillRecord }>('/api/skills', {
    method: 'POST',
    body: input as unknown as Record<string, unknown>,
  });
  return res.skill;
}

export async function patchSkillStatusCloud(
  skillId: string,
  status: SkillStatus,
  expectedVersion?: number
): Promise<SkillRecord> {
  const res = await apiRequest<{ skill: SkillRecord }>(
    `/api/skills/${encodeURIComponent(skillId)}/status`,
    {
      method: 'PATCH',
      body: { status, expectedVersion },
    }
  );
  return res.skill;
}

export async function postSkillStageActivityCloud(
  stageId: string,
  input: {
    activityType: SkillStageActivityType;
    activityId?: string;
    title: string;
    isRequired: boolean;
  }
): Promise<SkillStageActivityRecord> {
  const res = await apiRequest<{ activity: SkillStageActivityRecord }>(
    `/api/skill-stages/${encodeURIComponent(stageId)}/activities`,
    {
      method: 'POST',
      body: input as unknown as Record<string, unknown>,
    }
  );
  return res.activity;
}

export async function postSkillCustomTaskToggleCloud(
  stageId: string,
  itemId: string
): Promise<{ completed: boolean }> {
  return apiRequest<{ completed: boolean }>(
    `/api/skill-stages/${encodeURIComponent(stageId)}/tasks/${encodeURIComponent(itemId)}/toggle`,
    { method: 'POST', body: {} }
  );
}

export async function postSkillStageCompleteCloud(stageId: string): Promise<{
  skill: SkillRecord;
  completedStage: SkillStageRecord;
  unlockedStage: SkillStageRecord | null;
  bonusXp: number;
}> {
  return apiRequest(`/api/skill-stages/${encodeURIComponent(stageId)}/complete`, {
    method: 'POST',
    body: {},
  });
}

export async function postDungeonStartCloud(input: {
  templateId?: string;
  name?: string;
  description?: string;
  categoryId?: string;
  difficulty?: DungeonDifficulty;
  durationDays?: number;
  primaryAttributeCode?: AttributeCode;
  secondaryAttributeCode?: AttributeCode | null;
  checkpoints?: Array<{ title: string; description: string; requiredCount: number }>;
  linkedActivities?: Array<{ activityType: 'habit' | 'quest'; activityId: string }>;
}): Promise<{ instance: DungeonInstanceRecord; checkpoints: DungeonCheckpointRecord[] }> {
  return apiRequest('/api/dungeons', {
    method: 'POST',
    body: input as unknown as Record<string, unknown>,
  });
}

export async function postDungeonCheckpointAdvanceCloud(checkpointId: string): Promise<{
  checkpoint: DungeonCheckpointRecord;
  dungeonCompleted: boolean;
  instance: DungeonInstanceRecord;
}> {
  return apiRequest(`/api/dungeon-checkpoints/${encodeURIComponent(checkpointId)}/advance`, {
    method: 'POST',
    body: {},
  });
}

export async function patchDungeonStatusCloud(
  instanceId: string,
  status: DungeonStatus,
  abandonReason?: string,
  expectedVersion?: number
): Promise<DungeonInstanceRecord> {
  const res = await apiRequest<{ dungeon: DungeonInstanceRecord }>(
    `/api/dungeons/${encodeURIComponent(instanceId)}/status`,
    {
      method: 'PATCH',
      body: { status, abandonReason, expectedVersion },
    }
  );
  return res.dungeon;
}

export async function postRewardCreateCloud(input: {
  name: string;
  description: string;
  icon?: string;
  rarity: AchievementRarity;
  estimatedCost?: string | null;
  linkedMilestoneId?: string | null;
}): Promise<RewardRecord> {
  const res = await apiRequest<{ reward: RewardRecord }>('/api/rewards', {
    method: 'POST',
    body: input as unknown as Record<string, unknown>,
  });
  return res.reward;
}

export async function patchRewardStatusCloud(
  rewardId: string,
  status: RewardStatus,
  expectedVersion?: number
): Promise<RewardRecord> {
  const res = await apiRequest<{ reward: RewardRecord }>(
    `/api/rewards/${encodeURIComponent(rewardId)}/status`,
    {
      method: 'PATCH',
      body: { status, expectedVersion },
    }
  );
  return res.reward;
}

export async function putWeeklyReviewCloud(input: {
  weekStartDayKey: string;
  mode?: WeeklyReviewMode;
  wentWell: string;
  progressOverlooked: string;
  learned: string;
  difficulties: string;
  needsAttention: string;
  nextWeekFocus: string;
  status?: 'draft' | 'completed';
  expectedVersion?: number;
}): Promise<WeeklyReviewRecord> {
  const res = await apiRequest<{ weeklyReview: WeeklyReviewRecord }>('/api/weekly-reviews', {
    method: 'PUT',
    body: input as unknown as Record<string, unknown>,
  });
  return res.weeklyReview;
}

export async function postReminderCreateCloud(input: {
  entityType: ReminderEntityType;
  entityId?: string | null;
  title: string;
  enabled: boolean;
  time: string;
  timezone?: string;
  repeatConfig?: { days?: number[] };
}): Promise<ReminderRecord> {
  const res = await apiRequest<{ reminder: ReminderRecord }>('/api/reminders', {
    method: 'POST',
    body: input as unknown as Record<string, unknown>,
  });
  return res.reminder;
}

export async function patchReminderCloud(
  reminderId: string,
  patch: {
    title?: string;
    enabled?: boolean;
    time?: string;
    timezone?: string;
    repeatConfig?: { days?: number[] };
    expectedVersion?: number;
  }
): Promise<ReminderRecord> {
  const res = await apiRequest<{ reminder: ReminderRecord }>(
    `/api/reminders/${encodeURIComponent(reminderId)}`,
    {
      method: 'PATCH',
      body: patch as unknown as Record<string, unknown>,
    }
  );
  return res.reminder;
}

export async function deleteReminderCloud(reminderId: string): Promise<void> {
  await apiRequest(`/api/reminders/${encodeURIComponent(reminderId)}`, {
    method: 'DELETE',
  });
}

export async function postReminderEventCloud(
  reminderId: string,
  input: {
    status: NotificationEventRecord['status'];
    scheduledAt?: string;
    errorMessage?: string | null;
  }
): Promise<NotificationEventRecord> {
  const res = await apiRequest<{ event: NotificationEventRecord }>(
    `/api/reminders/${encodeURIComponent(reminderId)}/events`,
    {
      method: 'POST',
      body: input as unknown as Record<string, unknown>,
    }
  );
  return res.event;
}
