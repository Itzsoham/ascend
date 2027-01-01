import { getCurrentAscensionDayKey } from '@/domain/dates/ascendDates';
import {
  computeAttributePointsAllocation,
  getDefaultXpForDifficulty,
} from '@/domain/progression/progression';
import { EVENT_SCHEMA_VERSION } from '@/domain/progression/progressionConfig';
import {
  computeQuestGroupProgress,
  getQuestGroupOccurrenceKey,
  validateQuestCompletion,
} from '@/domain/rules/questRules';
import type {
  ActivityEventRecord,
  AttributeCode,
  AttributeTransactionRecord,
  Difficulty,
  EntityStatus,
  QuestAttachmentMeta,
  QuestChecklistItemRecord,
  QuestCompletionRecord,
  QuestDailyChecklistProgressRecord,
  QuestGroupBonusAwardRecord,
  QuestGroupItemRecord,
  QuestGroupRecord,
  QuestRecord,
  QuestStatus,
  QuestType,
  XpTransactionRecord,
} from '@/domain/types';
import { generateUuid, nowIsoUtc } from '@/lib/utils';
import type { AscendDatabase } from '../db/schema';
import {
  emitProgressionTransitionEventsInTx,
  getActiveSettings,
  getSafeBoundary,
  getTotalXpInTx,
  recomputeDailyRecordInTx,
  syncAttributesInTx,
  type ProgressionFeedbackPayload,
} from './internalSync';

export interface CreateQuestInput {
  title: string;
  description: string;
  type: QuestType;
  categoryId: string;
  difficulty: Difficulty;
  primaryAttributeCode: AttributeCode;
  secondaryAttributeCode?: AttributeCode | null;
  dueDate?: string | null;
  attachmentMeta?: QuestAttachmentMeta | null;
  checklistItems: Array<{ id?: string; title: string; isRequired: boolean }>;
}

export async function createQuest(
  db: AscendDatabase,
  input: CreateQuestInput
): Promise<QuestRecord> {
  const now = nowIsoUtc();
  const settings = await getActiveSettings(db);
  const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
  const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

  const questId = generateUuid();
  const quest: QuestRecord = {
    id: questId,
    title: input.title.trim(),
    description: input.description.trim(),
    type: input.type,
    categoryId: input.categoryId,
    difficulty: input.difficulty,
    xpReward: getDefaultXpForDifficulty(input.difficulty),
    primaryAttributeCode: input.primaryAttributeCode,
    secondaryAttributeCode:
      input.secondaryAttributeCode && input.secondaryAttributeCode !== input.primaryAttributeCode
        ? input.secondaryAttributeCode
        : null,
    dueDate: input.dueDate && input.dueDate.trim() !== '' ? input.dueDate.trim() : null,
    recurrenceConfig: input.type === 'daily' ? { frequency: 'daily' } : null,
    attachmentMeta:
      input.attachmentMeta && input.attachmentMeta.label.trim()
        ? {
            label: input.attachmentMeta.label.trim(),
            referenceNote: input.attachmentMeta.referenceNote.trim(),
          }
        : null,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const checklistRecords: QuestChecklistItemRecord[] = input.checklistItems.map((item, idx) => ({
    id: item.id || generateUuid(),
    questId,
    title: item.title.trim(),
    sortOrder: idx,
    isRequired: item.isRequired,
    completedAt: null,
  }));

  const event: ActivityEventRecord = {
    id: generateUuid(),
    type: 'quest.created',
    entityType: 'quest',
    entityId: questId,
    occurredAt: now,
    exactTimeKnown: true,
    recordedAt: now,
    ascensionDayKey: currentDayKey,
    timezone,
    data: {
      title: quest.title,
      type: quest.type,
      difficulty: quest.difficulty,
      xpReward: quest.xpReward,
      checklistCount: checklistRecords.length,
    },
    schemaVersion: EVENT_SCHEMA_VERSION,
  };

  await db.transaction('rw', [db.quests, db.questChecklistItems, db.activityEvents], async () => {
    await db.quests.put(quest);
    if (checklistRecords.length > 0) {
      await db.questChecklistItems.bulkPut(checklistRecords);
    }
    await db.activityEvents.put(event);
  });

  return quest;
}

export async function updateQuest(
  db: AscendDatabase,
  questId: string,
  input: CreateQuestInput
): Promise<QuestRecord> {
  const existing = await db.quests.get(questId);
  if (!existing) throw new Error('Quest not found.');

  const now = nowIsoUtc();
  const updated: QuestRecord = {
    ...existing,
    title: input.title.trim(),
    description: input.description.trim(),
    type: input.type,
    categoryId: input.categoryId,
    difficulty: input.difficulty,
    xpReward: getDefaultXpForDifficulty(input.difficulty),
    primaryAttributeCode: input.primaryAttributeCode,
    secondaryAttributeCode:
      input.secondaryAttributeCode && input.secondaryAttributeCode !== input.primaryAttributeCode
        ? input.secondaryAttributeCode
        : null,
    dueDate: input.dueDate && input.dueDate.trim() !== '' ? input.dueDate.trim() : null,
    recurrenceConfig: input.type === 'daily' ? { frequency: 'daily' } : null,
    attachmentMeta:
      input.attachmentMeta && input.attachmentMeta.label.trim()
        ? {
            label: input.attachmentMeta.label.trim(),
            referenceNote: input.attachmentMeta.referenceNote.trim(),
          }
        : null,
    updatedAt: now,
  };

  await db.transaction('rw', [db.quests, db.questChecklistItems], async () => {
    const existingItems = await db.questChecklistItems.where('questId').equals(questId).toArray();
    const existingById = new Map(existingItems.map((i) => [i.id, i]));

    await db.questChecklistItems.where('questId').equals(questId).delete();
    const nextItems: QuestChecklistItemRecord[] = input.checklistItems.map((item, idx) => {
      const prev = item.id ? existingById.get(item.id) : undefined;
      return {
        id: item.id || generateUuid(),
        questId,
        title: item.title.trim(),
        sortOrder: idx,
        isRequired: item.isRequired,
        completedAt: prev?.completedAt ?? null,
      };
    });

    await db.quests.put(updated);
    if (nextItems.length > 0) {
      await db.questChecklistItems.bulkPut(nextItems);
    }
  });

  return updated;
}

export async function changeQuestStatus(
  db: AscendDatabase,
  questId: string,
  nextStatus: QuestStatus
): Promise<QuestRecord> {
  const existing = await db.quests.get(questId);
  if (!existing) throw new Error('Quest not found.');
  if (existing.status === nextStatus) return existing;

  const now = nowIsoUtc();
  const settings = await getActiveSettings(db);
  const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
  const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);

  const updated: QuestRecord = {
    ...existing,
    status: nextStatus,
    updatedAt: now,
  };

  const event: ActivityEventRecord = {
    id: generateUuid(),
    type: 'quest.status_changed',
    entityType: 'quest',
    entityId: questId,
    occurredAt: now,
    exactTimeKnown: true,
    recordedAt: now,
    ascensionDayKey: currentDayKey,
    timezone,
    data: {
      title: existing.title,
      fromStatus: existing.status,
      toStatus: nextStatus,
    },
    schemaVersion: EVENT_SCHEMA_VERSION,
  };

  await db.transaction('rw', [db.quests, db.activityEvents], async () => {
    await db.quests.put(updated);
    await db.activityEvents.put(event);
  });

  return updated;
}

export async function toggleQuestChecklistItem(
  db: AscendDatabase,
  questId: string,
  itemId: string,
  dayKey?: string
): Promise<void> {
  const settings = await getActiveSettings(db);
  const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
  const activeDayKey = dayKey ?? getCurrentAscensionDayKey(timezone, dayBoundaryTime);
  const now = nowIsoUtc();

  await db.transaction(
    'rw',
    [db.quests, db.questChecklistItems, db.questDailyChecklistProgress],
    async () => {
      const quest = await db.quests.get(questId);
      if (!quest) throw new Error('Quest not found.');

      if (quest.type === 'goal') {
        const item = await db.questChecklistItems.get(itemId);
        if (!item) throw new Error('Checklist item not found.');
        await db.questChecklistItems.put({
          ...item,
          completedAt: item.completedAt ? null : now,
        });
      } else {
        const progressId = `${questId}:${activeDayKey}`;
        const existing = await db.questDailyChecklistProgress.get(progressId);
        const currentIds = new Set(existing?.checkedItemIds ?? []);
        if (currentIds.has(itemId)) {
          currentIds.delete(itemId);
        } else {
          currentIds.add(itemId);
        }
        const record: QuestDailyChecklistProgressRecord = {
          id: progressId,
          questId,
          ascensionDayKey: activeDayKey,
          checkedItemIds: Array.from(currentIds),
          updatedAt: now,
        };
        await db.questDailyChecklistProgress.put(record);
      }
    }
  );
}

export interface CompleteQuestParams {
  questId: string;
  dayKey?: string;
  note?: string;
  occurredAt?: string;
}

export interface CompleteQuestResult {
  completion: QuestCompletionRecord;
  progression: ProgressionFeedbackPayload;
  groupBonusesAwarded: Array<{ groupId: string; groupTitle: string; bonusXp: number }>;
}

export async function completeQuest(
  db: AscendDatabase,
  params: CompleteQuestParams
): Promise<CompleteQuestResult> {
  const settings = await getActiveSettings(db);
  const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
  const occurredAt = params.occurredAt ?? nowIsoUtc();
  const recordedAt = nowIsoUtc();
  const ascensionDayKey =
    params.dayKey ?? getCurrentAscensionDayKey(timezone, dayBoundaryTime, new Date(occurredAt));

  return db.transaction(
    'rw',
    [
      db.quests,
      db.questChecklistItems,
      db.questDailyChecklistProgress,
      db.questCompletions,
      db.habitCompletions,
      db.questGroups,
      db.questGroupItems,
      db.questGroupBonusAwards,
      db.xpTransactions,
      db.attributeTransactions,
      db.attributes,
      db.activityEvents,
      db.dailyRecords,
    ],
    async () => {
      const quest = await db.quests.get(params.questId);
      if (!quest) throw new Error('Quest not found.');

      const [checklistItems, existingCompletions, dailyProgress] = await Promise.all([
        db.questChecklistItems.where('questId').equals(quest.id).sortBy('sortOrder'),
        db.questCompletions.where('questId').equals(quest.id).toArray(),
        db.questDailyChecklistProgress.get(`${quest.id}:${ascensionDayKey}`),
      ]);

      const checkedIds =
        quest.type === 'goal'
          ? checklistItems.filter((i) => i.completedAt !== null).map((i) => i.id)
          : (dailyProgress?.checkedItemIds ?? []);

      const validation = validateQuestCompletion(
        quest,
        checklistItems,
        checkedIds,
        existingCompletions,
        ascensionDayKey
      );
      if (!validation.ok) {
        throw new Error(validation.reason || 'Cannot complete quest.');
      }

      const previousTotalXp = await getTotalXpInTx(db);
      const completionId = generateUuid();
      const xpTxId = generateUuid();
      const xpAmount = quest.xpReward;

      const checklistSnapshot = checklistItems.map((item) => ({
        title: item.title,
        isRequired: item.isRequired,
        completed: quest.type === 'goal' ? item.completedAt !== null : checkedIds.includes(item.id),
      }));

      const completion: QuestCompletionRecord = {
        id: completionId,
        questId: quest.id,
        questTitleSnapshot: quest.title,
        questTypeSnapshot: quest.type,
        categoryIdSnapshot: quest.categoryId,
        primaryAttributeSnapshot: quest.primaryAttributeCode,
        secondaryAttributeSnapshot: quest.secondaryAttributeCode,
        xpAwardedSnapshot: xpAmount,
        occurredAt,
        exactTimeKnown: true,
        recordedAt,
        ascensionDayKey,
        timezone,
        note: (params.note ?? '').trim(),
        checklistSnapshot,
        status: 'valid',
        reversedByEventId: null,
        xpTransactionId: xpTxId,
      };

      const xpTx: XpTransactionRecord = {
        id: xpTxId,
        amount: xpAmount,
        reason: `Completed ${quest.type} quest: ${quest.title}`,
        sourceType: 'quest_completion',
        sourceId: completionId,
        occurredAt,
        exactTimeKnown: true,
        recordedAt,
        ascensionDayKey,
        reversalOfTransactionId: null,
        isReversal: false,
      };

      const attrAllocations = computeAttributePointsAllocation(
        xpAmount,
        quest.primaryAttributeCode,
        quest.secondaryAttributeCode
      );
      const attrTxs: AttributeTransactionRecord[] = attrAllocations.map((alloc) => ({
        id: generateUuid(),
        attributeCode: alloc.code,
        amount: alloc.amount,
        reason: `Quest completion: ${quest.title}`,
        sourceType: 'quest_completion',
        sourceId: completionId,
        xpTransactionId: xpTxId,
        occurredAt,
        exactTimeKnown: true,
        recordedAt,
        ascensionDayKey,
        reversalOfTransactionId: null,
        isReversal: false,
      }));

      const eventsToWrite: ActivityEventRecord[] = [
        {
          id: generateUuid(),
          type: 'quest.completed',
          entityType: 'quest_completion',
          entityId: completionId,
          occurredAt,
          exactTimeKnown: true,
          recordedAt,
          ascensionDayKey,
          timezone,
          data: {
            questId: quest.id,
            title: quest.title,
            questType: quest.type,
            xpAwarded: xpAmount,
            attributes: attrAllocations,
            note: completion.note || null,
          },
          schemaVersion: EVENT_SCHEMA_VERSION,
        },
        {
          id: generateUuid(),
          type: 'xp.awarded',
          entityType: 'xp_transaction',
          entityId: xpTxId,
          occurredAt,
          exactTimeKnown: true,
          recordedAt,
          ascensionDayKey,
          timezone,
          data: {
            amount: xpAmount,
            reason: xpTx.reason,
            sourceType: xpTx.sourceType,
            sourceId: completionId,
          },
          schemaVersion: EVENT_SCHEMA_VERSION,
        },
      ];

      await db.questCompletions.put(completion);
      await db.xpTransactions.put(xpTx);
      if (attrTxs.length > 0) {
        await db.attributeTransactions.bulkPut(attrTxs);
      }

      if (quest.type === 'goal') {
        await db.quests.put({
          ...quest,
          status: 'completed',
          updatedAt: recordedAt,
        });
      }

      // Check quest groups containing this quest for group completion + one-time bonus
      let totalXpAdded = xpAmount;
      const groupBonusesAwarded: Array<{
        groupId: string;
        groupTitle: string;
        bonusXp: number;
      }> = [];

      const memberships = await db.questGroupItems.where('questId').equals(quest.id).toArray();
      if (memberships.length > 0) {
        const [allQuests, allQuestCompletions, allGroupItems, allBonusAwards] = await Promise.all([
          db.quests.toArray(),
          db.questCompletions.toArray(),
          db.questGroupItems.toArray(),
          db.questGroupBonusAwards.toArray(),
        ]);
        const questsById = new Map(allQuests.map((q) => [q.id, q]));
        const uniqueGroupIds = Array.from(new Set(memberships.map((m) => m.groupId)));

        for (const groupId of uniqueGroupIds) {
          const group = await db.questGroups.get(groupId);
          if (!group || group.status !== 'active') continue;

          const progress = computeQuestGroupProgress(
            group,
            allGroupItems,
            questsById,
            allQuestCompletions,
            allBonusAwards,
            ascensionDayKey
          );

          if (progress.isComplete && !progress.bonusAwarded) {
            eventsToWrite.push({
              id: generateUuid(),
              type: 'quest_group.completed',
              entityType: 'quest_group',
              entityId: group.id,
              occurredAt,
              exactTimeKnown: true,
              recordedAt,
              ascensionDayKey,
              timezone,
              data: {
                groupTitle: group.title,
                occurrenceKey: progress.occurrenceKey,
                completedCount: progress.completedCount,
                totalCount: progress.totalCount,
              },
              schemaVersion: EVENT_SCHEMA_VERSION,
            });

            if (group.bonusXp > 0) {
              const bonusAwardId = generateUuid();
              const bonusXpTxId = generateUuid();

              const bonusAward: QuestGroupBonusAwardRecord = {
                id: bonusAwardId,
                groupId: group.id,
                occurrenceKey: progress.occurrenceKey,
                ascensionDayKey,
                bonusXp: group.bonusXp,
                status: 'valid',
                xpTransactionId: bonusXpTxId,
                reversedByEventId: null,
                occurredAt,
                recordedAt,
              };

              const bonusXpTx: XpTransactionRecord = {
                id: bonusXpTxId,
                amount: group.bonusXp,
                reason: `Quest group bonus: ${group.title} (${progress.occurrenceKey})`,
                sourceType: 'quest_group_bonus',
                sourceId: bonusAwardId,
                occurredAt,
                exactTimeKnown: true,
                recordedAt,
                ascensionDayKey,
                reversalOfTransactionId: null,
                isReversal: false,
              };

              await db.questGroupBonusAwards.put(bonusAward);
              await db.xpTransactions.put(bonusXpTx);
              totalXpAdded += group.bonusXp;
              groupBonusesAwarded.push({
                groupId: group.id,
                groupTitle: group.title,
                bonusXp: group.bonusXp,
              });

              eventsToWrite.push({
                id: generateUuid(),
                type: 'quest_group.bonus_awarded',
                entityType: 'quest_group_bonus',
                entityId: bonusAwardId,
                occurredAt,
                exactTimeKnown: true,
                recordedAt,
                ascensionDayKey,
                timezone,
                data: {
                  groupId: group.id,
                  groupTitle: group.title,
                  occurrenceKey: progress.occurrenceKey,
                  bonusXp: group.bonusXp,
                },
                schemaVersion: EVENT_SCHEMA_VERSION,
              });
            }
          }
        }
      }

      await db.activityEvents.bulkPut(eventsToWrite);
      await recomputeDailyRecordInTx(db, ascensionDayKey, settings, recordedAt);
      await syncAttributesInTx(db, recordedAt);

      const nextTotalXp = previousTotalXp + totalXpAdded;
      const transition = await emitProgressionTransitionEventsInTx(db, {
        previousTotalXp,
        nextTotalXp,
        ascensionDayKey,
        timezone,
        occurredAt: recordedAt,
        causeType: 'award',
        sourceEntityId: completionId,
      });

      return {
        completion,
        groupBonusesAwarded,
        progression: {
          xpDelta: totalXpAdded,
          leveledUp: transition.leveledUp,
          rankedUp: transition.rankedUp,
          newLevel: transition.nextState.level,
          newRank: transition.nextState.rank,
          previousLevel: transition.previousState.level,
          previousRank: transition.previousState.rank,
          levelDecreased: false,
          rankDecreased: false,
        },
      };
    }
  );
}

export async function reverseQuestCompletion(
  db: AscendDatabase,
  completionId: string,
  reasonNote?: string
): Promise<{
  progression: ProgressionFeedbackPayload;
  reversedAmount: number;
  correctedDayKey: string;
}> {
  const settings = await getActiveSettings(db);
  const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
  const now = nowIsoUtc();
  const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime, new Date(now));

  return db.transaction(
    'rw',
    [
      db.quests,
      db.questCompletions,
      db.habitCompletions,
      db.questGroups,
      db.questGroupItems,
      db.questGroupBonusAwards,
      db.xpTransactions,
      db.attributeTransactions,
      db.attributes,
      db.activityEvents,
      db.dailyRecords,
    ],
    async () => {
      const completion = await db.questCompletions.get(completionId);
      if (!completion) throw new Error('Quest completion record not found.');
      if (completion.status === 'reversed') {
        throw new Error('This completion has already been reversed.');
      }

      const originalXpTx = await db.xpTransactions.get(completion.xpTransactionId);
      if (!originalXpTx) throw new Error('Original XP transaction missing.');

      const existingReversal = await db.xpTransactions
        .where('reversalOfTransactionId')
        .equals(originalXpTx.id)
        .first();
      if (existingReversal) {
        throw new Error('A reversal transaction already exists for this completion.');
      }

      const previousTotalXp = await getTotalXpInTx(db);
      const reversalEventId = generateUuid();
      const reversalXpTxId = generateUuid();
      let totalReversedDelta = -Math.abs(originalXpTx.amount);

      const reversalXpTx: XpTransactionRecord = {
        id: reversalXpTxId,
        amount: totalReversedDelta,
        reason: `Reversal of quest completion: ${completion.questTitleSnapshot}`,
        sourceType: 'reversal',
        sourceId: completion.id,
        occurredAt: now,
        exactTimeKnown: true,
        recordedAt: now,
        ascensionDayKey: completion.ascensionDayKey,
        reversalOfTransactionId: originalXpTx.id,
        isReversal: true,
      };

      const origAttrTxs = await db.attributeTransactions
        .where('xpTransactionId')
        .equals(originalXpTx.id)
        .toArray();
      const reversalAttrTxs: AttributeTransactionRecord[] = origAttrTxs.map((tx) => ({
        id: generateUuid(),
        attributeCode: tx.attributeCode,
        amount: -Math.abs(tx.amount),
        reason: `Reversal: ${tx.reason}`,
        sourceType: 'reversal',
        sourceId: completion.id,
        xpTransactionId: reversalXpTxId,
        occurredAt: now,
        exactTimeKnown: true,
        recordedAt: now,
        ascensionDayKey: completion.ascensionDayKey,
        reversalOfTransactionId: tx.id,
        isReversal: true,
      }));

      const eventsToWrite: ActivityEventRecord[] = [
        {
          id: reversalEventId,
          type: 'quest.completion_reversed',
          entityType: 'quest_completion',
          entityId: completion.id,
          occurredAt: now,
          exactTimeKnown: true,
          recordedAt: now,
          ascensionDayKey: currentDayKey,
          timezone,
          data: {
            questId: completion.questId,
            title: completion.questTitleSnapshot,
            correctedDayKey: completion.ascensionDayKey,
            reversedXp: Math.abs(originalXpTx.amount),
            reasonNote: reasonNote?.trim() || 'User corrected completion',
          },
          schemaVersion: EVENT_SCHEMA_VERSION,
        },
        {
          id: generateUuid(),
          type: 'xp.reversed',
          entityType: 'xp_transaction',
          entityId: reversalXpTxId,
          occurredAt: now,
          exactTimeKnown: true,
          recordedAt: now,
          ascensionDayKey: currentDayKey,
          timezone,
          data: {
            amount: -Math.abs(originalXpTx.amount),
            reversalOfTransactionId: originalXpTx.id,
            correctedDayKey: completion.ascensionDayKey,
          },
          schemaVersion: EVENT_SCHEMA_VERSION,
        },
      ];

      await db.questCompletions.put({
        ...completion,
        status: 'reversed',
        reversedByEventId: reversalEventId,
      });
      await db.xpTransactions.put(reversalXpTx);
      if (reversalAttrTxs.length > 0) {
        await db.attributeTransactions.bulkPut(reversalAttrTxs);
      }

      const quest = await db.quests.get(completion.questId);
      if (quest && quest.type === 'goal' && quest.status === 'completed') {
        await db.quests.put({
          ...quest,
          status: 'active',
          updatedAt: now,
        });
      }

      // Check if reversing this quest completion invalidates any group completion bonus for that occurrence
      const affectedDays = new Set<string>([completion.ascensionDayKey]);
      const memberships = await db.questGroupItems
        .where('questId')
        .equals(completion.questId)
        .toArray();
      if (memberships.length > 0) {
        const [allQuests, allGroupItems, allBonusAwards] = await Promise.all([
          db.quests.toArray(),
          db.questGroupItems.toArray(),
          db.questGroupBonusAwards.toArray(),
        ]);
        const questsById = new Map(allQuests.map((q) => [q.id, q]));

        for (const membership of memberships) {
          const groupItems = allGroupItems.filter((i) => i.groupId === membership.groupId);
          const memberQuests = groupItems
            .map((i) => questsById.get(i.questId))
            .filter((q): q is QuestRecord =>
              Boolean(q && q.status !== 'paused' && q.status !== 'archived')
            );
          const occurrenceKey = getQuestGroupOccurrenceKey(
            memberQuests,
            completion.ascensionDayKey
          );

          const validBonus = allBonusAwards.find(
            (a) =>
              a.groupId === membership.groupId &&
              a.occurrenceKey === occurrenceKey &&
              a.status === 'valid'
          );

          if (validBonus) {
            const bonusRevEventId = generateUuid();
            const bonusRevXpTxId = generateUuid();
            const bonusNegAmount = -Math.abs(validBonus.bonusXp);

            await db.questGroupBonusAwards.put({
              ...validBonus,
              status: 'reversed',
              reversedByEventId: bonusRevEventId,
            });
            await db.xpTransactions.put({
              id: bonusRevXpTxId,
              amount: bonusNegAmount,
              reason: `Reversed group bonus after quest reversal (${occurrenceKey})`,
              sourceType: 'reversal',
              sourceId: validBonus.id,
              occurredAt: now,
              exactTimeKnown: true,
              recordedAt: now,
              ascensionDayKey: validBonus.ascensionDayKey,
              reversalOfTransactionId: validBonus.xpTransactionId,
              isReversal: true,
            });

            totalReversedDelta += bonusNegAmount;
            affectedDays.add(validBonus.ascensionDayKey);

            eventsToWrite.push({
              id: bonusRevEventId,
              type: 'quest_group.bonus_reversed',
              entityType: 'quest_group_bonus',
              entityId: validBonus.id,
              occurredAt: now,
              exactTimeKnown: true,
              recordedAt: now,
              ascensionDayKey: currentDayKey,
              timezone,
              data: {
                groupId: validBonus.groupId,
                occurrenceKey: validBonus.occurrenceKey,
                reversedBonusXp: validBonus.bonusXp,
              },
              schemaVersion: EVENT_SCHEMA_VERSION,
            });
          }
        }
      }

      await db.activityEvents.bulkPut(eventsToWrite);
      for (const dk of affectedDays) {
        await recomputeDailyRecordInTx(db, dk, settings, now);
      }
      await syncAttributesInTx(db, now);

      const nextTotalXp = previousTotalXp + totalReversedDelta;
      const transition = await emitProgressionTransitionEventsInTx(db, {
        previousTotalXp,
        nextTotalXp,
        ascensionDayKey: currentDayKey,
        timezone,
        occurredAt: now,
        causeType: 'reversal',
        sourceEntityId: completion.id,
      });

      return {
        reversedAmount: Math.abs(totalReversedDelta),
        correctedDayKey: completion.ascensionDayKey,
        progression: {
          xpDelta: totalReversedDelta,
          leveledUp: false,
          rankedUp: false,
          newLevel: transition.nextState.level,
          newRank: transition.nextState.rank,
          previousLevel: transition.previousState.level,
          previousRank: transition.previousState.rank,
          levelDecreased: transition.levelDecreased,
          rankDecreased: transition.rankDecreased,
        },
      };
    }
  );
}

export interface CreateQuestGroupInput {
  title: string;
  description: string;
  categoryId: string;
  bonusXp: number;
  questIds: string[];
}

export async function createQuestGroup(
  db: AscendDatabase,
  input: CreateQuestGroupInput
): Promise<QuestGroupRecord> {
  const now = nowIsoUtc();
  const settings = await getActiveSettings(db);
  const { timezone, dayBoundaryTime } = getSafeBoundary(settings);
  const currentDayKey = getCurrentAscensionDayKey(timezone, dayBoundaryTime);
  const groupId = generateUuid();

  const group: QuestGroupRecord = {
    id: groupId,
    title: input.title.trim(),
    description: input.description.trim(),
    categoryId: input.categoryId,
    bonusXp: Math.max(0, Math.round(input.bonusXp)),
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const items: QuestGroupItemRecord[] = input.questIds.map((qId, idx) => ({
    id: generateUuid(),
    groupId,
    questId: qId,
    sortOrder: idx,
  }));

  const event: ActivityEventRecord = {
    id: generateUuid(),
    type: 'quest_group.created',
    entityType: 'quest_group',
    entityId: groupId,
    occurredAt: now,
    exactTimeKnown: true,
    recordedAt: now,
    ascensionDayKey: currentDayKey,
    timezone,
    data: {
      title: group.title,
      bonusXp: group.bonusXp,
      questCount: items.length,
    },
    schemaVersion: EVENT_SCHEMA_VERSION,
  };

  await db.transaction('rw', [db.questGroups, db.questGroupItems, db.activityEvents], async () => {
    await db.questGroups.put(group);
    if (items.length > 0) {
      await db.questGroupItems.bulkPut(items);
    }
    await db.activityEvents.put(event);
  });

  return group;
}

export async function updateQuestGroup(
  db: AscendDatabase,
  groupId: string,
  input: CreateQuestGroupInput
): Promise<QuestGroupRecord> {
  const existing = await db.questGroups.get(groupId);
  if (!existing) throw new Error('Quest group not found.');

  const now = nowIsoUtc();
  const updated: QuestGroupRecord = {
    ...existing,
    title: input.title.trim(),
    description: input.description.trim(),
    categoryId: input.categoryId,
    bonusXp: Math.max(0, Math.round(input.bonusXp)),
    updatedAt: now,
  };

  const items: QuestGroupItemRecord[] = input.questIds.map((qId, idx) => ({
    id: generateUuid(),
    groupId,
    questId: qId,
    sortOrder: idx,
  }));

  await db.transaction('rw', [db.questGroups, db.questGroupItems], async () => {
    await db.questGroups.put(updated);
    await db.questGroupItems.where('groupId').equals(groupId).delete();
    if (items.length > 0) {
      await db.questGroupItems.bulkPut(items);
    }
  });

  return updated;
}

export async function changeQuestGroupStatus(
  db: AscendDatabase,
  groupId: string,
  status: EntityStatus
): Promise<void> {
  const existing = await db.questGroups.get(groupId);
  if (!existing) throw new Error('Quest group not found.');
  await db.questGroups.put({
    ...existing,
    status,
    updatedAt: nowIsoUtc(),
  });
}
