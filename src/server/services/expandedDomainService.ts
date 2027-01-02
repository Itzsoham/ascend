import { getCurrentAscensionDayKey } from '@/domain/dates/ascendDates';
import {
  buildBuiltInAchievements,
  buildBuiltInDungeonTemplates,
  buildBuiltInMilestones,
  STARTER_SKILL_TEMPLATES,
} from '@/domain/progression/expandedCatalog';
import {
  computeAttributePointsAllocation,
  computeTotalXpFromLedger,
  deriveLevelProgress,
  getDefaultXpForDifficulty,
} from '@/domain/progression/progression';
import {
  DEFAULT_DAY_BOUNDARY_TIME,
  DEFAULT_TIMEZONE,
  EVENT_SCHEMA_VERSION,
} from '@/domain/progression/progressionConfig';
import { buildAchievementMetrics, isUnlockConditionMet } from '@/domain/rules/expandedRules';
import { computeOverallStreaks } from '@/domain/rules/streakRules';
import type {
  AchievementRarity,
  AttributeCode,
  DungeonActivityLinkRecord,
  DungeonCheckpointRecord,
  DungeonDifficulty,
  DungeonInstanceRecord,
  DungeonStatus,
  RewardRecord,
  RewardStatus,
  SettingsRecord,
  SkillStageActivityRecord,
  SkillStageActivityType,
  SkillStageRecord,
  SkillStatus,
} from '@/domain/types';
import { generateUuid, nowIsoUtc } from '@/lib/utils';
import type { CloudDataStore, CloudTxContext } from '../db/txContext';
import { NotFoundError, ValidationError } from '../lib/errors';
import { executeIdempotent } from '../lib/idempotency';

const DUNGEON_DIFFICULTY_XP: Record<DungeonDifficulty, number> = {
  normal: getDefaultXpForDifficulty('normal') * 3,
  challenging: getDefaultXpForDifficulty('challenging') * 3,
  hard: getDefaultXpForDifficulty('hard') * 3,
  extreme: getDefaultXpForDifficulty('hard') * 4,
};

function getSafeBoundary(settings?: SettingsRecord | null): {
  timezone: string;
  dayBoundaryTime: string;
} {
  return {
    timezone: settings?.timezone ?? DEFAULT_TIMEZONE,
    dayBoundaryTime: settings?.dayBoundaryTime ?? DEFAULT_DAY_BOUNDARY_TIME,
  };
}

export async function ensureExpandedDefaultsInTx(
  tx: CloudTxContext,
  userId: string,
  now: string
): Promise<void> {
  const existingTemplates = await tx.listDungeonTemplates();
  if (existingTemplates.length === 0) {
    await tx.insertDungeonTemplatesIfMissing(
      buildBuiltInDungeonTemplates(now).map((t) => ({
        ...t,
        id: `${userId}:${t.id}`,
      }))
    );
  }

  const existingAchievements = await tx.listAchievements();
  if (existingAchievements.length === 0) {
    await tx.insertAchievementsIfMissing(
      buildBuiltInAchievements().map((a) => ({
        ...a,
        id: `${userId}:${a.id}`,
      }))
    );
  }

  const existingMilestones = await tx.listMilestones();
  if (existingMilestones.length === 0) {
    await tx.insertMilestonesIfMissing(
      buildBuiltInMilestones(now).map((m) => ({
        ...m,
        id: `${userId}:${m.id}`,
      }))
    );
  }
}

/**
 * Evaluates achievements, milestone rewards, and linked skill/dungeon activity progress
 * deterministically from real stored completions and ledger records inside a single transaction.
 */
export async function syncExpandedSystemsInTx(
  tx: CloudTxContext,
  userId: string,
  now: string,
  currentDayKey: string,
  settings: SettingsRecord
): Promise<void> {
  await ensureExpandedDefaultsInTx(tx, userId, now);

  const [
    profile,
    habitCompletions,
    questCompletions,
    xpTransactions,
    dailyRecords,
    skillStages,
    skillStageActivities,
    dungeonInstances,
    dungeonActivityLinks,
    dungeonCheckpoints,
    achievements,
    achievementUnlocks,
    milestones,
    rewards,
  ] = await Promise.all([
    tx.getProfile(),
    tx.listHabitCompletions(),
    tx.listQuestCompletions(),
    tx.listXpTransactions(),
    tx.listDailyRecords(),
    tx.listSkillStages(),
    tx.listSkillStageActivities(),
    tx.listDungeonInstances(),
    tx.listDungeonActivityLinks(),
    tx.listDungeonCheckpoints(),
    tx.listAchievements(),
    tx.listAchievementUnlocks(),
    tx.listMilestones(),
    tx.listRewards(),
  ]);

  const validHabitCompletions = habitCompletions.filter((c) => c.status === 'valid');
  const validQuestCompletions = questCompletions.filter((c) => c.status === 'valid');

  // 1. Update linked SkillStage progress counters from real habit/quest completions
  for (const stage of skillStages) {
    if (stage.status === 'locked') continue;
    const stageLinks = skillStageActivities.filter(
      (a) => a.stageId === stage.id && a.activityType !== 'custom_task'
    );
    const sinceIso = stage.unlockedAt ?? '';

    for (const link of stageLinks) {
      const matchCount =
        link.activityType === 'habit'
          ? validHabitCompletions.filter(
              (c) => c.habitId === link.activityId && (!sinceIso || c.recordedAt >= sinceIso)
            ).length
          : validQuestCompletions.filter(
              (c) => c.questId === link.activityId && (!sinceIso || c.recordedAt >= sinceIso)
            ).length;

      await tx.upsertSkillStageProgress({
        id: `${userId}:ssp:${stage.id}:${link.id}`,
        stageId: stage.id,
        progressKey: `activity:${link.id}`,
        currentValue: Math.min(1, matchCount),
        targetValue: 1,
        updatedAt: now,
      });
    }
  }

  // 2. Update active Dungeon checkpoint counters from linked completions since dungeon startAt
  for (const dungeon of dungeonInstances) {
    if (dungeon.status !== 'active') continue;
    const links = dungeonActivityLinks.filter((l) => l.dungeonInstanceId === dungeon.id);
    if (links.length === 0) continue;

    let linkedCompletionCount = 0;
    for (const link of links) {
      if (link.activityType === 'habit') {
        linkedCompletionCount += validHabitCompletions.filter(
          (c) => c.habitId === link.activityId && c.recordedAt >= dungeon.startAt
        ).length;
      } else {
        linkedCompletionCount += validQuestCompletions.filter(
          (c) => c.questId === link.activityId && c.recordedAt >= dungeon.startAt
        ).length;
      }
    }

    const instanceCheckpoints = dungeonCheckpoints
      .filter((cp) => cp.dungeonInstanceId === dungeon.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    let remainingCount = linkedCompletionCount;
    for (const cp of instanceCheckpoints) {
      const required = Math.max(1, cp.completionConfig.requiredCount || 1);
      const nextCount = Math.min(
        required,
        Math.max(cp.completionConfig.currentCount, remainingCount)
      );
      remainingCount = Math.max(0, remainingCount - required);
      const nextStatus = nextCount >= required ? 'completed' : 'pending';
      if (nextCount !== cp.completionConfig.currentCount || nextStatus !== cp.status) {
        await tx.putDungeonCheckpoint({
          ...cp,
          completionConfig: {
            requiredCount: required,
            currentCount: nextCount,
          },
          status: nextStatus,
          completedAt: nextStatus === 'completed' ? (cp.completedAt ?? now) : null,
        });
      }
    }
  }

  // 3. Evaluate built-in Achievements (unlock newly met + revoke if invalidated by reversal)
  const levelProgress = deriveLevelProgress(computeTotalXpFromLedger(xpTransactions));
  const streaks = computeOverallStreaks(dailyRecords, currentDayKey, profile?.journeyStartDate);

  const metrics = buildAchievementMetrics({
    habitCompletions,
    questCompletions,
    streaks,
    levelProgress,
    skillStages,
    dungeonInstances,
  });

  const unlockByAchId = new Map(achievementUnlocks.map((u) => [u.achievementId, u]));
  const eventsToEmit: Parameters<CloudTxContext['insertActivityEvents']>[0] = [];
  const timezone = settings.timezone || DEFAULT_TIMEZONE;

  for (const ach of achievements) {
    const existingUnlock = unlockByAchId.get(ach.id);
    const met = isUnlockConditionMet(ach.unlockConfig, metrics);
    const currentMetricValue = Math.max(
      0,
      Math.min(
        ach.unlockConfig.threshold,
        buildAchievementMetrics({
          habitCompletions,
          questCompletions,
          streaks,
          levelProgress,
          skillStages,
          dungeonInstances,
        })[
          ach.unlockConfig.metric === 'total_completions'
            ? 'totalCompletions'
            : ach.unlockConfig.metric === 'habit_completions'
              ? 'habitCompletions'
              : ach.unlockConfig.metric === 'quest_completions'
                ? 'questCompletions'
                : ach.unlockConfig.metric === 'longest_streak'
                  ? 'longestStreak'
                  : ach.unlockConfig.metric === 'total_xp'
                    ? 'totalXp'
                    : ach.unlockConfig.metric === 'character_level'
                      ? 'characterLevel'
                      : ach.unlockConfig.metric === 'skill_stages_completed'
                        ? 'skillStagesCompleted'
                        : 'dungeonsCompleted'
        ]
      )
    );

    if (met && (!existingUnlock || existingUnlock.status === 'revoked')) {
      await tx.putAchievementUnlock({
        id: existingUnlock?.id ?? `${userId}:unlock:${ach.id}`,
        achievementId: ach.id,
        unlockedAt: now,
        progressSnapshot: {
          current: currentMetricValue,
          target: ach.unlockConfig.threshold,
        },
        status: 'unlocked',
        revokedAt: null,
      });

      eventsToEmit.push({
        id: generateUuid(),
        type: 'achievement.unlocked',
        entityType: 'achievement',
        entityId: ach.id,
        occurredAt: now,
        exactTimeKnown: true,
        recordedAt: now,
        ascensionDayKey: currentDayKey,
        timezone,
        data: {
          code: ach.code,
          name: ach.name,
          rarity: ach.rarity,
        },
        schemaVersion: EVENT_SCHEMA_VERSION,
      });
    } else if (!met && existingUnlock && existingUnlock.status === 'unlocked') {
      await tx.putAchievementUnlock({
        ...existingUnlock,
        status: 'revoked',
        revokedAt: now,
        progressSnapshot: {
          current: currentMetricValue,
          target: ach.unlockConfig.threshold,
        },
      });

      eventsToEmit.push({
        id: generateUuid(),
        type: 'achievement.revoked',
        entityType: 'achievement',
        entityId: ach.id,
        occurredAt: now,
        exactTimeKnown: true,
        recordedAt: now,
        ascensionDayKey: currentDayKey,
        timezone,
        data: {
          code: ach.code,
          name: ach.name,
          reason: 'Eligibility changed after ledger reversal',
        },
        schemaVersion: EVENT_SCHEMA_VERSION,
      });
    }
  }

  // 4. Unlock planned Rewards whose linked Milestone condition is met
  const milestoneById = new Map(milestones.map((m) => [m.id, m]));
  for (const reward of rewards) {
    if (reward.status === 'planned' && reward.linkedMilestoneId) {
      const milestone = milestoneById.get(reward.linkedMilestoneId);
      if (milestone && isUnlockConditionMet(milestone.unlockConfig, metrics)) {
        await tx.putReward({
          ...reward,
          status: 'unlocked',
          unlockedAt: reward.unlockedAt ?? now,
          updatedAt: now,
        });

        eventsToEmit.push(
          {
            id: generateUuid(),
            type: 'milestone.reached',
            entityType: 'milestone',
            entityId: milestone.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: currentDayKey,
            timezone,
            data: { name: milestone.name, code: milestone.code },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
          {
            id: generateUuid(),
            type: 'reward.unlocked',
            entityType: 'reward',
            entityId: reward.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: currentDayKey,
            timezone,
            data: { name: reward.name, milestoneName: milestone.name },
            schemaVersion: EVENT_SCHEMA_VERSION,
          }
        );
      }
    }
  }

  if (eventsToEmit.length > 0) {
    await tx.insertActivityEvents(eventsToEmit);
  }
}

export async function createSkillCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  input: {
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
  }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      {
        actionId,
        operation: 'skill.create',
        getResultReference: (s) => s.id,
      },
      async () => {
        const now = nowIsoUtc();
        const settings = (await tx.getSettings()) ?? undefined;
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

        const template = input.templateKey
          ? STARTER_SKILL_TEMPLATES.find((t) => t.templateKey === input.templateKey)
          : undefined;
        if (input.templateKey && !template) {
          throw new NotFoundError('Skill template not found.');
        }

        const skillId = generateUuid();
        const stageSpecs =
          template?.stages.map((st, idx) => ({
            title: st.title,
            description: st.description,
            milestoneBonusXp: st.milestoneBonusXp,
            unlockConfig: st.unlockConfig,
            completionConfig: st.completionConfig,
            tasks: st.recommendedTasks,
            sortOrder: idx,
          })) ??
          (input.stages && input.stages.length > 0
            ? input.stages.map((st, idx) => ({
                title: st.title.trim(),
                description: st.description.trim(),
                milestoneBonusXp: Math.max(0, Math.min(100, st.milestoneBonusXp)),
                unlockConfig: idx === 0 ? {} : { requirePreviousStageCompleted: true },
                completionConfig: {
                  minRequiredActivitiesCompleted: Math.max(
                    1,
                    st.tasks.filter((t) => t.isRequired).length || 1
                  ),
                },
                tasks: st.tasks,
                sortOrder: idx,
              }))
            : [
                {
                  title: 'Stage 1 — Baseline',
                  description: 'Complete foundational activities to build momentum.',
                  milestoneBonusXp: 25,
                  unlockConfig: {},
                  completionConfig: { minRequiredActivitiesCompleted: 1 },
                  tasks: [{ title: 'Complete your first foundational practice', isRequired: true }],
                  sortOrder: 0,
                },
              ]);

        const createdStages: SkillStageRecord[] = [];
        for (const spec of stageSpecs) {
          const stageId = generateUuid();
          const isFirst = spec.sortOrder === 0;
          const stage = await tx.putSkillStage({
            id: stageId,
            skillId,
            title: spec.title,
            description: spec.description,
            sortOrder: spec.sortOrder,
            unlockConfig: spec.unlockConfig,
            completionConfig: spec.completionConfig,
            milestoneBonusXp: spec.milestoneBonusXp,
            status: isFirst ? 'active' : 'locked',
            unlockedAt: isFirst ? now : null,
            completedAt: null,
            version: 1,
          });
          createdStages.push(stage);

          for (let idx = 0; idx < spec.tasks.length; idx++) {
            const task = spec.tasks[idx];
            await tx.putSkillStageActivity({
              id: generateUuid(),
              stageId: stage.id,
              activityType: 'custom_task',
              activityId: generateUuid(),
              title: task.title.trim(),
              isRequired: task.isRequired,
              sortOrder: idx,
            });
          }
        }

        const skillName = template?.name ?? input.name?.trim() ?? 'Untitled Skill';
        const skill = await tx.putSkill({
          id: skillId,
          name: skillName,
          description: template?.description ?? input.description?.trim() ?? '',
          icon: template?.icon ?? input.icon ?? 'Sparkles',
          categoryId: template?.categoryId ?? input.categoryId ?? 'cat-learning',
          primaryAttributeCode:
            template?.primaryAttributeCode ?? input.primaryAttributeCode ?? 'INT',
          secondaryAttributeCode:
            template?.secondaryAttributeCode ?? input.secondaryAttributeCode ?? null,
          currentLevel: 1,
          status: 'active',
          currentStageId: createdStages[0]?.id ?? null,
          notes: input.notes?.trim() ?? '',
          version: 1,
          createdAt: now,
          updatedAt: now,
        });

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'skill.created',
            entityType: 'skill',
            entityId: skill.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: currentDayKey,
            timezone,
            data: { name: skill.name, stageCount: createdStages.length },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        return skill;
      }
    )
  );
}

export async function updateSkillStatusCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  skillId: string,
  status: SkillStatus,
  expectedVersion?: number
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      { actionId, operation: 'skill.status', getResultReference: (s) => s.id },
      async () => {
        const existing = await tx.getSkill(skillId);
        if (!existing) throw new NotFoundError('Skill not found.');
        const now = nowIsoUtc();
        const settings = (await tx.getSettings()) ?? undefined;
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);

        const updated = await tx.putSkill({ ...existing, status, updatedAt: now }, expectedVersion);

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'skill.status_changed',
            entityType: 'skill',
            entityId: skillId,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: getCurrentAscensionDayKey(timezone, dayBoundaryTime),
            timezone,
            data: { name: existing.name, fromStatus: existing.status, toStatus: status },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        return updated;
      }
    )
  );
}

export async function linkSkillStageActivityCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  input: {
    stageId: string;
    activityType: SkillStageActivityType;
    activityId?: string;
    title: string;
    isRequired: boolean;
  }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      { actionId, operation: 'skill_stage.link_activity', getResultReference: (r) => r.id },
      async () => {
        const stage = await tx.getSkillStage(input.stageId);
        if (!stage) throw new NotFoundError('Skill stage not found.');

        const existing = await tx.listSkillStageActivities(stage.id);
        const activity: SkillStageActivityRecord = {
          id: generateUuid(),
          stageId: stage.id,
          activityType: input.activityType,
          activityId: input.activityId || generateUuid(),
          title: input.title.trim(),
          isRequired: input.isRequired,
          sortOrder: existing.length,
        };
        await tx.putSkillStageActivity(activity);
        return activity;
      }
    )
  );
}

export async function toggleSkillCustomTaskCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  stageId: string,
  activityItemId: string
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      { actionId, operation: 'skill_stage.toggle_task', getResultReference: () => activityItemId },
      async () => {
        const stage = await tx.getSkillStage(stageId);
        if (!stage) throw new NotFoundError('Skill stage not found.');
        if (stage.status === 'locked') {
          throw new ValidationError(
            'This stage is still locked. Complete the previous stage first.'
          );
        }

        const now = nowIsoUtc();
        const existingProgress = await tx.listSkillStageProgress(stageId);
        const key = `task:${activityItemId}`;
        const prev = existingProgress.find((p) => p.progressKey === key);
        const nextVal = prev && prev.currentValue >= 1 ? 0 : 1;

        await tx.upsertSkillStageProgress({
          id: prev?.id ?? `${userId}:ssp:${stageId}:${activityItemId}`,
          stageId,
          progressKey: key,
          currentValue: nextVal,
          targetValue: 1,
          updatedAt: now,
        });

        return { completed: nextVal >= 1 };
      }
    )
  );
}

export async function completeSkillStageCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  stageId: string
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      { actionId, operation: 'skill_stage.complete', getResultReference: () => stageId },
      async () => {
        const now = nowIsoUtc();
        const settings = await tx.getSettings();
        if (!settings) throw new ValidationError('Settings missing.');
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

        const stage = await tx.getSkillStage(stageId);
        if (!stage) throw new NotFoundError('Skill stage not found.');
        if (stage.status === 'locked') {
          throw new ValidationError('Stage is locked. Complete prerequisite stages first.');
        }
        if (stage.status === 'completed') {
          throw new ValidationError('This skill stage is already completed.');
        }

        const skill = await tx.getSkill(stage.skillId);
        if (!skill) throw new NotFoundError('Parent skill not found.');

        const [activities, progressRows, habitCompletions, questCompletions] = await Promise.all([
          tx.listSkillStageActivities(stage.id),
          tx.listSkillStageProgress(stage.id),
          tx.listHabitCompletions(),
          tx.listQuestCompletions(),
        ]);

        const requiredItems = activities.filter((a) => a.isRequired);
        for (const reqItem of requiredItems) {
          if (reqItem.activityType === 'custom_task') {
            const p = progressRows.find((r) => r.progressKey === `task:${reqItem.id}`);
            if (!p || p.currentValue < 1) {
              throw new ValidationError(
                `Complete required task "${reqItem.title}" before finishing this stage.`
              );
            }
          } else if (reqItem.activityType === 'habit') {
            const count = habitCompletions.filter(
              (c) =>
                c.habitId === reqItem.activityId &&
                c.status === 'valid' &&
                (!stage.unlockedAt || c.recordedAt >= stage.unlockedAt)
            ).length;
            if (count < 1) {
              throw new ValidationError(
                `Complete linked habit "${reqItem.title}" at least once while this stage is active.`
              );
            }
          } else {
            const count = questCompletions.filter(
              (c) =>
                c.questId === reqItem.activityId &&
                c.status === 'valid' &&
                (!stage.unlockedAt || c.recordedAt >= stage.unlockedAt)
            ).length;
            if (count < 1) {
              throw new ValidationError(
                `Complete linked quest "${reqItem.title}" before finishing this stage.`
              );
            }
          }
        }

        const completedStage = await tx.putSkillStage({
          ...stage,
          status: 'completed',
          completedAt: now,
        });

        const allStages = await tx.listSkillStages(skill.id);
        const nextStage = allStages.find(
          (s) => s.sortOrder > stage.sortOrder && s.status === 'locked'
        );

        let unlockedStage: SkillStageRecord | null = null;
        if (nextStage) {
          unlockedStage = await tx.putSkillStage({
            ...nextStage,
            status: 'active',
            unlockedAt: now,
          });
        }

        const updatedSkill = await tx.putSkill({
          ...skill,
          currentLevel: skill.currentLevel + 1,
          currentStageId: unlockedStage?.id ?? stage.id,
          status: unlockedStage ? 'active' : 'completed',
          updatedAt: now,
        });

        const bonusXp = Math.max(0, stage.milestoneBonusXp);
        if (bonusXp > 0) {
          const xpTxId = generateUuid();
          await tx.insertXpTransactions([
            {
              id: xpTxId,
              amount: bonusXp,
              reason: `Skill stage milestone: ${skill.name} — ${stage.title}`,
              sourceType: 'skill_stage_bonus',
              sourceId: stage.id,
              occurredAt: now,
              exactTimeKnown: true,
              recordedAt: now,
              ascensionDayKey: currentDayKey,
              reversalOfTransactionId: null,
              isReversal: false,
            },
          ]);

          const allocs = computeAttributePointsAllocation(
            bonusXp,
            skill.primaryAttributeCode,
            skill.secondaryAttributeCode
          );
          await tx.insertAttributeTransactions(
            allocs.map((a) => ({
              id: generateUuid(),
              attributeCode: a.code,
              amount: a.amount,
              reason: `Skill stage: ${skill.name}`,
              sourceType: 'skill_stage_bonus',
              sourceId: stage.id,
              xpTransactionId: xpTxId,
              occurredAt: now,
              exactTimeKnown: true,
              recordedAt: now,
              ascensionDayKey: currentDayKey,
              reversalOfTransactionId: null,
              isReversal: false,
            }))
          );
        }

        const events: Parameters<CloudTxContext['insertActivityEvents']>[0] = [
          {
            id: generateUuid(),
            type: 'skill.stage_completed',
            entityType: 'skill_stage',
            entityId: stage.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: currentDayKey,
            timezone,
            data: {
              skillName: skill.name,
              stageTitle: stage.title,
              bonusXp,
            },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ];

        if (unlockedStage) {
          events.push({
            id: generateUuid(),
            type: 'skill.stage_unlocked',
            entityType: 'skill_stage',
            entityId: unlockedStage.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: currentDayKey,
            timezone,
            data: {
              skillName: skill.name,
              stageTitle: unlockedStage.title,
            },
            schemaVersion: EVENT_SCHEMA_VERSION,
          });
        }

        await tx.insertActivityEvents(events);
        await syncExpandedSystemsInTx(tx, userId, now, currentDayKey, settings);

        return {
          skill: updatedSkill,
          completedStage,
          unlockedStage,
          bonusXp,
        };
      }
    )
  );
}

export async function startDungeonCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  input: {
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
  }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      { actionId, operation: 'dungeon.start', getResultReference: (d) => d.instance.id },
      async () => {
        const now = nowIsoUtc();
        const settings = (await tx.getSettings()) ?? undefined;
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

        await ensureExpandedDefaultsInTx(tx, userId, now);
        const templates = await tx.listDungeonTemplates();
        const tpl = input.templateId
          ? templates.find(
              (t) => t.id === input.templateId || t.id.endsWith(`:${input.templateId}`)
            )
          : undefined;
        if (input.templateId && !tpl) {
          throw new NotFoundError('Dungeon template not found.');
        }

        const difficulty = input.difficulty ?? tpl?.difficulty ?? 'normal';
        const durationDays = Math.max(
          1,
          Math.min(90, input.durationDays ?? tpl?.durationDays ?? 7)
        );
        const targetEndAt = new Date(Date.now() + durationDays * 86_400_000).toISOString();
        const instanceId = generateUuid();

        const instance = await tx.putDungeonInstance({
          id: instanceId,
          templateId: tpl?.id ?? null,
          name: input.name?.trim() || tpl?.name || 'Custom Challenge',
          description: input.description?.trim() ?? tpl?.description ?? '',
          categoryId: input.categoryId ?? tpl?.categoryId ?? 'cat-routine',
          difficulty,
          primaryAttributeCode: input.primaryAttributeCode ?? 'DIS',
          secondaryAttributeCode: input.secondaryAttributeCode ?? null,
          status: 'active',
          abandonReason: null,
          startAt: now,
          targetEndAt,
          completedAt: null,
          completionConfigSnapshot: {
            requireAllCheckpoints: true,
            durationDays,
          },
          xpReward: DUNGEON_DIFFICULTY_XP[difficulty],
          version: 1,
          createdAt: now,
          updatedAt: now,
        });

        const cpSpecs =
          input.checkpoints && input.checkpoints.length > 0
            ? input.checkpoints
            : (tpl?.checkpointTemplate ?? [
                {
                  title: 'Checkpoint 1 — First Milestone',
                  description: 'Complete your initial commitment.',
                  requiredCount: 1,
                },
                {
                  title: 'Checkpoint 2 — Final Completion',
                  description: 'Finish the challenge with clean recovery.',
                  requiredCount: 1,
                },
              ]);

        const checkpoints: DungeonCheckpointRecord[] = [];
        for (let idx = 0; idx < cpSpecs.length; idx++) {
          const spec = cpSpecs[idx];
          const cp = await tx.putDungeonCheckpoint({
            id: generateUuid(),
            dungeonInstanceId: instance.id,
            title: spec.title.trim(),
            description: spec.description.trim(),
            sortOrder: idx,
            completionConfig: {
              requiredCount: Math.max(1, spec.requiredCount),
              currentCount: 0,
            },
            status: 'pending',
            completedAt: null,
            version: 1,
          });
          checkpoints.push(cp);
        }

        for (const link of input.linkedActivities ?? []) {
          const linkRow: DungeonActivityLinkRecord = {
            id: generateUuid(),
            dungeonInstanceId: instance.id,
            activityType: link.activityType,
            activityId: link.activityId,
            isRequired: true,
          };
          await tx.putDungeonActivityLink(linkRow);
        }

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'dungeon.started',
            entityType: 'dungeon',
            entityId: instance.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: currentDayKey,
            timezone,
            data: {
              name: instance.name,
              difficulty: instance.difficulty,
              durationDays,
              xpReward: instance.xpReward,
            },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        return { instance, checkpoints };
      }
    )
  );
}

export async function advanceDungeonCheckpointCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  checkpointId: string
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      { actionId, operation: 'dungeon.checkpoint_advance', getResultReference: () => checkpointId },
      async () => {
        const now = nowIsoUtc();
        const settings = await tx.getSettings();
        if (!settings) throw new ValidationError('Settings missing.');
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

        const cp = await tx.getDungeonCheckpoint(checkpointId);
        if (!cp) throw new NotFoundError('Dungeon checkpoint not found.');

        const instance = await tx.getDungeonInstance(cp.dungeonInstanceId);
        if (!instance) throw new NotFoundError('Dungeon instance not found.');
        if (instance.status !== 'active') {
          throw new ValidationError(
            `Cannot update checkpoint while dungeon is ${instance.status}.`
          );
        }
        if (cp.status === 'completed') {
          return { checkpoint: cp, dungeonCompleted: false, instance };
        }

        const required = Math.max(1, cp.completionConfig.requiredCount);
        const nextCount = Math.min(required, cp.completionConfig.currentCount + 1);
        const cpCompleted = nextCount >= required;

        const updatedCp = await tx.putDungeonCheckpoint({
          ...cp,
          completionConfig: {
            requiredCount: required,
            currentCount: nextCount,
          },
          status: cpCompleted ? 'completed' : 'pending',
          completedAt: cpCompleted ? now : null,
        });

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'dungeon.checkpoint_completed',
            entityType: 'dungeon_checkpoint',
            entityId: cp.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: currentDayKey,
            timezone,
            data: {
              dungeonName: instance.name,
              checkpointTitle: cp.title,
              completed: cpCompleted,
            },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        const allCheckpoints = await tx.listDungeonCheckpoints(instance.id);
        const allDone =
          allCheckpoints.length > 0 && allCheckpoints.every((c) => c.status === 'completed');
        let completedInstance: DungeonInstanceRecord | null = null;

        if (allDone) {
          completedInstance = await tx.putDungeonInstance({
            ...instance,
            status: 'completed',
            completedAt: now,
            updatedAt: now,
          });

          const xpTxId = generateUuid();
          await tx.insertXpTransactions([
            {
              id: xpTxId,
              amount: instance.xpReward,
              reason: `Completed dungeon: ${instance.name}`,
              sourceType: 'dungeon_completion',
              sourceId: instance.id,
              occurredAt: now,
              exactTimeKnown: true,
              recordedAt: now,
              ascensionDayKey: currentDayKey,
              reversalOfTransactionId: null,
              isReversal: false,
            },
          ]);

          const allocs = computeAttributePointsAllocation(
            instance.xpReward,
            instance.primaryAttributeCode,
            instance.secondaryAttributeCode
          );
          await tx.insertAttributeTransactions(
            allocs.map((a) => ({
              id: generateUuid(),
              attributeCode: a.code,
              amount: a.amount,
              reason: `Dungeon completion: ${instance.name}`,
              sourceType: 'dungeon_completion',
              sourceId: instance.id,
              xpTransactionId: xpTxId,
              occurredAt: now,
              exactTimeKnown: true,
              recordedAt: now,
              ascensionDayKey: currentDayKey,
              reversalOfTransactionId: null,
              isReversal: false,
            }))
          );

          await tx.insertActivityEvents([
            {
              id: generateUuid(),
              type: 'dungeon.completed',
              entityType: 'dungeon',
              entityId: instance.id,
              occurredAt: now,
              exactTimeKnown: true,
              recordedAt: now,
              ascensionDayKey: currentDayKey,
              timezone,
              data: {
                name: instance.name,
                xpAwarded: instance.xpReward,
              },
              schemaVersion: EVENT_SCHEMA_VERSION,
            },
            {
              id: generateUuid(),
              type: 'xp.awarded',
              entityType: 'xp_transaction',
              entityId: xpTxId,
              occurredAt: now,
              exactTimeKnown: true,
              recordedAt: now,
              ascensionDayKey: currentDayKey,
              timezone,
              data: {
                amount: instance.xpReward,
                reason: `Completed dungeon: ${instance.name}`,
                sourceType: 'dungeon_completion',
                sourceId: instance.id,
              },
              schemaVersion: EVENT_SCHEMA_VERSION,
            },
          ]);

          await syncExpandedSystemsInTx(tx, userId, now, currentDayKey, settings);
        }

        return {
          checkpoint: updatedCp,
          dungeonCompleted: Boolean(completedInstance),
          instance: completedInstance ?? instance,
        };
      }
    )
  );
}

export async function changeDungeonStatusCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  instanceId: string,
  status: DungeonStatus,
  abandonReason?: string,
  expectedVersion?: number
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      { actionId, operation: 'dungeon.status', getResultReference: () => instanceId },
      async () => {
        const existing = await tx.getDungeonInstance(instanceId);
        if (!existing) throw new NotFoundError('Dungeon instance not found.');
        const now = nowIsoUtc();
        const settings = (await tx.getSettings()) ?? undefined;
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);

        const updated = await tx.putDungeonInstance(
          {
            ...existing,
            status,
            abandonReason: abandonReason?.trim() || existing.abandonReason,
            updatedAt: now,
          },
          expectedVersion
        );

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'dungeon.status_changed',
            entityType: 'dungeon',
            entityId: instanceId,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: getCurrentAscensionDayKey(timezone, dayBoundaryTime),
            timezone,
            data: {
              name: existing.name,
              fromStatus: existing.status,
              toStatus: status,
              reason: abandonReason?.trim() || null,
            },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        return updated;
      }
    )
  );
}

export async function createRewardCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  input: {
    name: string;
    description: string;
    icon?: string;
    rarity: AchievementRarity;
    estimatedCost?: string | null;
    linkedMilestoneId?: string | null;
  }
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      { actionId, operation: 'reward.create', getResultReference: (r) => r.id },
      async () => {
        const now = nowIsoUtc();
        const settings = await tx.getSettings();
        if (!settings) throw new ValidationError('Settings missing.');
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
        const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

        const reward = await tx.putReward({
          id: generateUuid(),
          name: input.name.trim(),
          description: input.description.trim(),
          icon: input.icon ?? 'Gift',
          rarity: input.rarity,
          estimatedCost: input.estimatedCost?.trim() || null,
          status: input.linkedMilestoneId ? 'planned' : 'unlocked',
          linkedMilestoneId: input.linkedMilestoneId || null,
          unlockedAt: input.linkedMilestoneId ? null : now,
          redeemedAt: null,
          version: 1,
          createdAt: now,
          updatedAt: now,
        });

        await tx.insertActivityEvents([
          {
            id: generateUuid(),
            type: 'reward.created',
            entityType: 'reward',
            entityId: reward.id,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: currentDayKey,
            timezone,
            data: { name: reward.name, rarity: reward.rarity },
            schemaVersion: EVENT_SCHEMA_VERSION,
          },
        ]);

        await syncExpandedSystemsInTx(tx, userId, now, currentDayKey, settings);
        return (await tx.getReward(reward.id)) ?? reward;
      }
    )
  );
}

export async function updateRewardStatusCloud(
  store: CloudDataStore,
  userId: string,
  actionId: string | undefined,
  rewardId: string,
  status: RewardStatus,
  expectedVersion?: number
) {
  return store.runInTx(userId, async (tx) =>
    executeIdempotent(
      tx,
      { actionId, operation: 'reward.status', getResultReference: () => rewardId },
      async () => {
        const existing = await tx.getReward(rewardId);
        if (!existing) throw new NotFoundError('Reward not found.');
        const now = nowIsoUtc();
        const settings = (await tx.getSettings()) ?? undefined;
        const { timezone, dayBoundaryTime } = getSafeBoundary(settings);

        const nextUnlockedAt =
          status === 'unlocked' || status === 'redeemed'
            ? (existing.unlockedAt ?? now)
            : existing.unlockedAt;
        const nextRedeemedAt =
          status === 'redeemed' ? (existing.redeemedAt ?? now) : existing.redeemedAt;

        const updated: RewardRecord = await tx.putReward(
          {
            ...existing,
            status,
            unlockedAt: nextUnlockedAt,
            redeemedAt: nextRedeemedAt,
            updatedAt: now,
          },
          expectedVersion
        );

        if (status === 'redeemed') {
          await tx.insertActivityEvents([
            {
              id: generateUuid(),
              type: 'reward.redeemed',
              entityType: 'reward',
              entityId: rewardId,
              occurredAt: now,
              exactTimeKnown: true,
              recordedAt: now,
              ascensionDayKey: getCurrentAscensionDayKey(timezone, dayBoundaryTime),
              timezone,
              data: { name: existing.name },
              schemaVersion: EVENT_SCHEMA_VERSION,
            },
          ]);
        }

        return updated;
      }
    )
  );
}
