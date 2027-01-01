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

export interface ProfileRecord {
  id: string;
  displayName: string;
  createdAt: string; // ISO-8601 UTC
  journeyStartAt: string; // ISO-8601 UTC
  journeyStartDate: string; // YYYY-MM-DD in journey start timezone
  timezone: string; // IANA timezone
  createdWithAppVersion: string;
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
  updatedAt: string;
}

export interface CategoryRecord {
  id: string;
  name: string;
  color: string;
  isDefault: boolean;
  status: 'active' | 'archived';
  sortOrder: number;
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
  'habit_completion' | 'quest_completion' | 'quest_group_bonus' | 'reversal' | 'legacy_migration';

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
  | 'data.exported';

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
