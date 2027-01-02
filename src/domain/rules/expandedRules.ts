import type {
  AchievementRecord,
  AchievementUnlockCondition,
  AchievementUnlockRecord,
  DungeonInstanceRecord,
  HabitCompletionRecord,
  LevelProgressState,
  MilestoneRecord,
  QuestCompletionRecord,
  SkillStageRecord,
} from '../types';
import type { OverallStreakSummary } from './streakRules';

export interface AchievementEvaluationMetrics {
  totalCompletions: number;
  habitCompletions: number;
  questCompletions: number;
  longestStreak: number;
  totalXp: number;
  characterLevel: number;
  skillStagesCompleted: number;
  dungeonsCompleted: number;
}

export function buildAchievementMetrics(params: {
  habitCompletions: readonly HabitCompletionRecord[];
  questCompletions: readonly QuestCompletionRecord[];
  streaks: OverallStreakSummary;
  levelProgress: LevelProgressState;
  skillStages: readonly SkillStageRecord[];
  dungeonInstances: readonly DungeonInstanceRecord[];
}): AchievementEvaluationMetrics {
  const validHabits = params.habitCompletions.filter((c) => c.status === 'valid').length;
  const validQuests = params.questCompletions.filter((c) => c.status === 'valid').length;
  const completedStages = params.skillStages.filter((s) => s.status === 'completed').length;
  const completedDungeons = params.dungeonInstances.filter((d) => d.status === 'completed').length;

  return {
    totalCompletions: validHabits + validQuests,
    habitCompletions: validHabits,
    questCompletions: validQuests,
    longestStreak: params.streaks.longestStreak,
    totalXp: params.levelProgress.totalXp,
    characterLevel: params.levelProgress.level,
    skillStagesCompleted: completedStages,
    dungeonsCompleted: completedDungeons,
  };
}

export function readAchievementMetricValue(
  condition: AchievementUnlockCondition,
  metrics: AchievementEvaluationMetrics
): number {
  switch (condition.metric) {
    case 'total_completions':
      return metrics.totalCompletions;
    case 'habit_completions':
      return metrics.habitCompletions;
    case 'quest_completions':
      return metrics.questCompletions;
    case 'longest_streak':
      return metrics.longestStreak;
    case 'total_xp':
      return metrics.totalXp;
    case 'character_level':
      return metrics.characterLevel;
    case 'skill_stages_completed':
      return metrics.skillStagesCompleted;
    case 'dungeons_completed':
      return metrics.dungeonsCompleted;
  }
}

export function isUnlockConditionMet(
  condition: AchievementUnlockCondition,
  metrics: AchievementEvaluationMetrics
): boolean {
  return readAchievementMetricValue(condition, metrics) >= condition.threshold;
}

export function computeAchievementProgressList(
  achievements: readonly AchievementRecord[],
  unlocks: readonly AchievementUnlockRecord[],
  metrics: AchievementEvaluationMetrics
) {
  const validUnlockByAchId = new Map<string, AchievementUnlockRecord>();
  for (const u of unlocks) {
    if (u.status === 'unlocked') {
      validUnlockByAchId.set(u.achievementId, u);
    }
  }

  return achievements.map((ach) => {
    const unlock = validUnlockByAchId.get(ach.id) ?? null;
    const current = Math.min(
      ach.unlockConfig.threshold,
      Math.max(0, readAchievementMetricValue(ach.unlockConfig, metrics))
    );
    const target = Math.max(1, ach.unlockConfig.threshold);
    const percent = unlock ? 100 : Math.min(100, Math.round((current / target) * 100));

    return {
      achievement: ach,
      unlock,
      unlocked: Boolean(unlock),
      current,
      target,
      percent,
    };
  });
}

export function findMilestoneEligibility(
  milestones: readonly MilestoneRecord[],
  metrics: AchievementEvaluationMetrics
): Set<string> {
  const metIds = new Set<string>();
  for (const ms of milestones) {
    if (isUnlockConditionMet(ms.unlockConfig, metrics)) {
      metIds.add(ms.id);
    }
  }
  return metIds;
}

export const FOCUS_DOMAIN_PRESETS = [
  'Physical health',
  'Career and intellectual growth',
  'Communication and confidence',
  'Social life and relationships',
  'Financial growth',
  'Mental and emotional wellbeing',
  'Experiences and exploration',
  'Lifestyle and personal discipline',
] as const;

export const AVATAR_ACCENT_PRESETS = [
  { label: 'Arcane Cyan', value: '#38bdf8' },
  { label: 'Emerald Pulse', value: '#34d399' },
  { label: 'Amethyst', value: '#a78bfa' },
  { label: 'Amber Ember', value: '#fbbf24' },
  { label: 'Rose Signal', value: '#f472b6' },
] as const;
