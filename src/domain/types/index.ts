export type AttributeCode = 'STR' | 'VIT' | 'INT' | 'DIS' | 'CRT' | 'SOC' | 'WIS';

export type Difficulty = 'easy' | 'normal' | 'challenging' | 'hard';

export type RankTier = 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'Monarch';

export type ThemePreference = 'dark' | 'light' | 'system';

export type QualifyingDayRule =
  'at_least_one_completion' | 'at_least_two_completions' | 'minimum_xp';

export type EntityStatus = 'active' | 'paused' | 'archived';

export type HabitTrackingType = 'binary' | 'count' | 'duration' | 'quantity';

export type HabitFrequencyType =
  | 'daily'
  | 'selected_weekdays'
  | 'times_per_week'
  | 'weekly_target'
  | 'monthly_target'
  | 'custom_interval';

export interface HabitFrequencyConfig {
  type: HabitFrequencyType;
  weekdays?: number[]; // 0 (Sun) .. 6 (Sat)
  timesPerWeek?: number;
  weeklyTarget?: number;
  monthlyTarget?: number;
  intervalDays?: number;
}

export type QuestType = 'daily' | 'goal';

export type QuestStatus = 'active' | 'completed' | 'paused' | 'archived';

export type CompletionStatus = 'valid' | 'reversed';

export type ActivityManagementMode = 'manual' | 'hybrid' | 'automatic';

export type AccountabilityMode = 'gentle' | 'balanced' | 'strict';

export type WeeklyReviewMode = 'automatic' | 'manual' | 'both';

export interface ProfileRecord {
  id: string;
  displayName: string;
  avatarAccent?: string;
  createdAt: string; // ISO-8601 UTC
  journeyStartAt: string; // ISO-8601 UTC
  journeyStartDate: string; // YYYY-MM-DD in journey start timezone
  timezone: string; // IANA timezone
  createdWithAppVersion: string;
  onboardingCompleted?: boolean;
  activityManagementMode?: ActivityManagementMode;
  accountabilityMode?: AccountabilityMode;
  weeklyReviewMode?: WeeklyReviewMode;
  focusDomains?: string[];
  version?: number;
  updatedAt: string;
}

export interface SettingsRecord {
  id: string; // 'default'
  timezone: string;
  dayBoundaryTime: string; // HH:MM local time, e.g. '04:00'
  qualifyingDayRule: QualifyingDayRule;
  qualifyingMinXp: number;
  theme: ThemePreference;
  soundEnabled: boolean;
  version?: number;
  updatedAt: string;
}

export interface CategoryRecord {
  id: string;
  name: string;
  color: string;
  isDefault: boolean;
  status: 'active' | 'archived';
  sortOrder: number;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AttributeRecord {
  id: string;
  code: AttributeCode;
  name: string;
  description: string;
  currentXp: number;
  currentLevel: number;
  updatedAt: string;
}

export interface HabitRecord {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  trackingType: HabitTrackingType;
  targetValue: number;
  targetUnit: string;
  frequencyConfig: HabitFrequencyConfig;
  difficulty: Difficulty;
  xpReward: number;
  primaryAttributeCode: AttributeCode;
  secondaryAttributeCode: AttributeCode | null;
  status: EntityStatus;
  startDate: string; // YYYY-MM-DD
  endDate: string | null; // YYYY-MM-DD | null
  legacySource?: string | null;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface HabitCompletionRecord {
  id: string;
  habitId: string;
  habitNameSnapshot: string;
  categoryIdSnapshot: string;
  primaryAttributeSnapshot: AttributeCode;
  secondaryAttributeSnapshot: AttributeCode | null;
  xpAwardedSnapshot: number;
  occurredAt: string | null; // null when legacy record only had a date
  exactTimeKnown: boolean;
  recordedAt: string; // ISO-8601 UTC
  ascensionDayKey: string; // YYYY-MM-DD
  timezone: string;
  value: number;
  unitSnapshot: string;
  note: string;
  status: CompletionStatus;
  reversedByEventId: string | null;
  xpTransactionId: string;
  legacyMetadata?: Record<string, unknown> | null;
}

export interface QuestAttachmentMeta {
  label: string;
  referenceNote: string;
}

export interface QuestRecord {
  id: string;
  title: string;
  description: string;
  type: QuestType;
  categoryId: string;
  difficulty: Difficulty;
  xpReward: number;
  primaryAttributeCode: AttributeCode;
  secondaryAttributeCode: AttributeCode | null;
  dueDate: string | null; // YYYY-MM-DD | null
  recurrenceConfig: { frequency: 'daily' } | null;
  attachmentMeta: QuestAttachmentMeta | null;
  status: QuestStatus;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface QuestChecklistItemRecord {
  id: string;
  questId: string;
  title: string;
  sortOrder: number;
  isRequired: boolean;
  completedAt: string | null; // used for goal quests
}

export interface QuestDailyChecklistProgressRecord {
  id: string; // `${questId}:${ascensionDayKey}`
  questId: string;
  ascensionDayKey: string;
  checkedItemIds: string[];
  updatedAt: string;
}

export interface QuestCompletionChecklistSnapshot {
  title: string;
  completed: boolean;
  isRequired: boolean;
}

export interface QuestCompletionRecord {
  id: string;
  questId: string;
  questTitleSnapshot: string;
  questTypeSnapshot: QuestType;
  categoryIdSnapshot: string;
  primaryAttributeSnapshot: AttributeCode;
  secondaryAttributeSnapshot: AttributeCode | null;
  xpAwardedSnapshot: number;
  occurredAt: string;
  exactTimeKnown: boolean;
  recordedAt: string;
  ascensionDayKey: string;
  timezone: string;
  note: string;
  checklistSnapshot: QuestCompletionChecklistSnapshot[];
  status: CompletionStatus;
  reversedByEventId: string | null;
  xpTransactionId: string;
}

export interface QuestGroupRecord {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  bonusXp: number;
  status: EntityStatus;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface QuestGroupItemRecord {
  id: string;
  groupId: string;
  questId: string;
  sortOrder: number;
}

export interface QuestGroupBonusAwardRecord {
  id: string;
  groupId: string;
  occurrenceKey: string;
  ascensionDayKey: string;
  bonusXp: number;
  status: CompletionStatus;
  xpTransactionId: string;
  reversedByEventId: string | null;
  occurredAt: string;
  recordedAt: string;
}

export type XpSourceType =
  | 'habit_completion'
  | 'quest_completion'
  | 'quest_group_bonus'
  | 'skill_stage_bonus'
  | 'dungeon_completion'
  | 'achievement_bonus'
  | 'reversal'
  | 'legacy_migration';

export interface XpTransactionRecord {
  id: string;
  amount: number; // positive award or negative reversal
  reason: string;
  sourceType: XpSourceType;
  sourceId: string;
  occurredAt: string | null;
  exactTimeKnown: boolean;
  recordedAt: string;
  ascensionDayKey: string;
  reversalOfTransactionId: string | null;
  isReversal: boolean;
}

export interface AttributeTransactionRecord {
  id: string;
  attributeCode: AttributeCode;
  amount: number;
  reason: string;
  sourceType: XpSourceType;
  sourceId: string;
  xpTransactionId: string;
  occurredAt: string | null;
  exactTimeKnown: boolean;
  recordedAt: string;
  ascensionDayKey: string;
  reversalOfTransactionId: string | null;
  isReversal: boolean;
}

export type ActivityEventType =
  | 'journey.started'
  | 'habit.created'
  | 'habit.updated'
  | 'habit.status_changed'
  | 'habit.completed'
  | 'habit.completion_reversed'
  | 'quest.created'
  | 'quest.updated'
  | 'quest.status_changed'
  | 'quest.completed'
  | 'quest.completion_reversed'
  | 'quest_group.created'
  | 'quest_group.completed'
  | 'quest_group.bonus_awarded'
  | 'quest_group.bonus_reversed'
  | 'xp.awarded'
  | 'xp.reversed'
  | 'level.up'
  | 'rank.up'
  | 'progression.corrected'
  | 'attribute.updated'
  | 'daily_review.saved'
  | 'daily.rest_toggled'
  | 'settings.updated'
  | 'category.created'
  | 'category.updated'
  | 'data.migrated'
  | 'data.imported'
  | 'data.exported'
  | 'skill.created'
  | 'skill.updated'
  | 'skill.status_changed'
  | 'skill.stage_unlocked'
  | 'skill.stage_completed'
  | 'dungeon.started'
  | 'dungeon.checkpoint_completed'
  | 'dungeon.completed'
  | 'dungeon.status_changed'
  | 'achievement.unlocked'
  | 'achievement.revoked'
  | 'milestone.reached'
  | 'reward.created'
  | 'reward.unlocked'
  | 'reward.redeemed'
  | 'weekly_review.saved'
  | 'reminder.created'
  | 'reminder.updated'
  | 'reminder.triggered';

export interface ActivityEventRecord {
  id: string;
  type: ActivityEventType;
  entityType?: string;
  entityId?: string;
  occurredAt: string | null; // ISO-8601 UTC timestamp, or null for date-only legacy events
  exactTimeKnown?: boolean;
  recordedAt: string; // ISO-8601 UTC timestamp
  ascensionDayKey?: string;
  timezone: string;
  data: Record<string, unknown>;
  schemaVersion: number;
}

export interface DailyRecord {
  id: string;
  dayKey: string; // YYYY-MM-DD
  timezone: string;
  qualifiesForStreak: boolean;
  xpEarned: number;
  completedHabitCount: number;
  completedQuestCount: number;
  isRestDay: boolean;
  reflection: string;
  legacyMetadata?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface DailyReviewRecord {
  id: string;
  dayKey: string;
  completedSummary: string;
  wentWell: string;
  learned: string;
  needsAttention: string;
  tomorrowFocus: string;
  mood: string;
  energy: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface MigrationArchiveRecord {
  id: string;
  sourceKey: string;
  rawPayload: string;
  migratedAt: string;
  schemaVersion: number;
  summary: {
    totalLegacyDays: number;
    migratedHabits: number;
    migratedCompletions: number;
    migratedRestDays: number;
    earliestDate: string | null;
  };
}

export interface LevelProgressState {
  totalXp: number;
  effectiveXp: number; // clamped >= 0 for level calculation
  level: number;
  rank: RankTier;
  isMaxLevel: boolean;
  xpIntoCurrentLevel: number;
  xpRequiredForNextLevel: number | null;
  progressPercent: number;
  currentLevelFloorXp: number;
  nextLevelThresholdXp: number | null;
}

export interface AttributeProgressState {
  code: AttributeCode;
  name: string;
  description: string;
  totalPoints: number;
  level: number;
  pointsIntoLevel: number;
  pointsForNextLevel: number;
  progressPercent: number;
}

export type SkillStatus = 'locked' | 'available' | 'active' | 'completed' | 'paused';
export type SkillStageStatus = 'locked' | 'active' | 'completed';
export type SkillStageActivityType = 'habit' | 'quest' | 'custom_task';

export interface SkillStageUnlockConfig {
  requirePreviousStageCompleted?: boolean;
  minQualifyingDays?: number;
}

export interface SkillStageCompletionConfig {
  minRequiredActivitiesCompleted: number;
  minQualifyingDays?: number;
}

export interface SkillRecord {
  id: string;
  name: string;
  description: string;
  icon: string;
  categoryId: string;
  primaryAttributeCode: AttributeCode;
  secondaryAttributeCode: AttributeCode | null;
  currentLevel: number;
  status: SkillStatus;
  currentStageId: string | null;
  notes: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SkillStageRecord {
  id: string;
  skillId: string;
  title: string;
  description: string;
  sortOrder: number;
  unlockConfig: SkillStageUnlockConfig;
  completionConfig: SkillStageCompletionConfig;
  milestoneBonusXp: number;
  status: SkillStageStatus;
  unlockedAt: string | null;
  completedAt: string | null;
  version?: number;
}

export interface SkillStageActivityRecord {
  id: string;
  stageId: string;
  activityType: SkillStageActivityType;
  activityId: string;
  title: string;
  isRequired: boolean;
  sortOrder: number;
}

export interface SkillStageProgressRecord {
  id: string;
  stageId: string;
  progressKey: string;
  currentValue: number;
  targetValue: number;
  updatedAt: string;
}

export type DungeonDifficulty = 'normal' | 'challenging' | 'hard' | 'extreme';
export type DungeonStatus =
  'available' | 'active' | 'completed' | 'failed' | 'abandoned' | 'paused';

export interface DungeonTemplateRecord {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  difficulty: DungeonDifficulty;
  durationDays: number;
  checkpointTemplate: Array<{
    title: string;
    description: string;
    requiredCount: number;
  }>;
  completionConfig: {
    requireAllCheckpoints: boolean;
  };
  safetyNotes: string;
  isBuiltIn: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DungeonInstanceRecord {
  id: string;
  templateId: string | null;
  name: string;
  description: string;
  categoryId: string;
  difficulty: DungeonDifficulty;
  primaryAttributeCode: AttributeCode;
  secondaryAttributeCode: AttributeCode | null;
  status: DungeonStatus;
  abandonReason: string | null;
  startAt: string;
  targetEndAt: string;
  completedAt: string | null;
  completionConfigSnapshot: {
    requireAllCheckpoints: boolean;
    durationDays: number;
  };
  xpReward: number;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DungeonCheckpointRecord {
  id: string;
  dungeonInstanceId: string;
  title: string;
  description: string;
  sortOrder: number;
  completionConfig: {
    requiredCount: number;
    currentCount: number;
  };
  status: 'pending' | 'completed';
  completedAt: string | null;
  version?: number;
}

export interface DungeonActivityLinkRecord {
  id: string;
  dungeonInstanceId: string;
  activityType: 'habit' | 'quest';
  activityId: string;
  isRequired: boolean;
}

export type AchievementRarity = 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'Champion';

export interface AchievementUnlockCondition {
  metric:
    | 'total_completions'
    | 'habit_completions'
    | 'quest_completions'
    | 'longest_streak'
    | 'total_xp'
    | 'character_level'
    | 'skill_stages_completed'
    | 'dungeons_completed';
  threshold: number;
}

export interface AchievementRecord {
  id: string;
  code: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  rarity: AchievementRarity;
  unlockConfig: AchievementUnlockCondition;
  xpReward: number;
  isBuiltIn: boolean;
}

export interface AchievementUnlockRecord {
  id: string;
  achievementId: string;
  unlockedAt: string;
  progressSnapshot: {
    current: number;
    target: number;
  };
  status: 'unlocked' | 'revoked';
  revokedAt: string | null;
}

export interface MilestoneRecord {
  id: string;
  code: string;
  name: string;
  description: string;
  unlockConfig: AchievementUnlockCondition;
  rewardId: string | null;
  createdAt: string;
}

export type RewardStatus = 'planned' | 'unlocked' | 'redeemed' | 'archived';

export interface RewardRecord {
  id: string;
  name: string;
  description: string;
  icon: string;
  rarity: AchievementRarity;
  estimatedCost: string | null;
  status: RewardStatus;
  linkedMilestoneId: string | null;
  unlockedAt: string | null;
  redeemedAt: string | null;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyReviewRecord {
  id: string;
  weekStartDayKey: string;
  weekEndDayKey: string;
  mode: WeeklyReviewMode;
  calculatedSnapshot: {
    completedHabits: number;
    completedQuests: number;
    activeDays: number;
    qualifyingDays: number;
    xpEarned: number;
    currentStreak: number;
    longestStreak: number;
    byDomain: Array<{ categoryName: string; count: number }>;
    byAttribute: Array<{ code: AttributeCode; points: number }>;
    skillsAdvanced: number;
    dungeonsProgressed: number;
  };
  wentWell: string;
  progressOverlooked: string;
  learned: string;
  difficulties: string;
  needsAttention: string;
  nextWeekFocus: string;
  status: 'draft' | 'completed';
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export type ReminderEntityType =
  'habit' | 'quest' | 'daily_review' | 'weekly_review' | 'streak_summary';

export interface ReminderRecord {
  id: string;
  entityType: ReminderEntityType;
  entityId: string | null;
  title: string;
  enabled: boolean;
  time: string;
  timezone: string;
  repeatConfig: { days?: number[] };
  lastTriggeredAt: string | null;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationEventRecord {
  id: string;
  reminderId: string;
  scheduledAt: string;
  triggeredAt: string | null;
  status: 'triggered' | 'dismissed' | 'failed';
  errorMessage: string | null;
}

export type SyncQueueStatus = 'pending' | 'syncing' | 'failed' | 'conflict';

export interface SyncQueueItemRecord {
  actionId: string;
  operation: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  endpoint: string;
  payload: Record<string, unknown>;
  entityType?: string;
  entityId?: string;
  expectedVersion?: number;
  status: SyncQueueStatus;
  attemptCount: number;
  nextRetryAt: string | null;
  lastError: string | null;
  conflictServerRecord?: Record<string, unknown> | null;
  conflictServerVersion?: number | null;
  createdAt: string;
  updatedAt: string;
}
