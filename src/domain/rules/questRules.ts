import { addCalendarDays } from '../dates/ascendDates';
import type {
  QuestChecklistItemRecord,
  QuestCompletionRecord,
  QuestGroupBonusAwardRecord,
  QuestGroupItemRecord,
  QuestGroupRecord,
  QuestRecord,
} from '../types';

export interface QuestValidationResult {
  ok: boolean;
  reason?: string;
}

export interface QuestGroupProgressSummary {
  groupId: string;
  occurrenceKey: string;
  completedCount: number;
  totalCount: number;
  isComplete: boolean;
  bonusAwarded: boolean;
  memberQuests: Array<{
    quest: QuestRecord;
    isCompletedForOccurrence: boolean;
  }>;
}

export function isQuestCompletedForDay(
  quest: QuestRecord,
  validCompletions: readonly QuestCompletionRecord[],
  dayKey: string
): boolean {
  if (quest.type === 'goal') {
    return (
      quest.status === 'completed' ||
      validCompletions.some((c) => c.questId === quest.id && c.status === 'valid')
    );
  }
  return validCompletions.some(
    (c) => c.questId === quest.id && c.ascensionDayKey === dayKey && c.status === 'valid'
  );
}

export function validateQuestCompletion(
  quest: QuestRecord,
  checklistItems: readonly QuestChecklistItemRecord[],
  checkedItemIds: readonly string[],
  validCompletions: readonly QuestCompletionRecord[],
  dayKey: string
): QuestValidationResult {
  if (quest.status !== 'active') {
    return {
      ok: false,
      reason:
        quest.status === 'completed'
          ? 'This goal quest is already completed.'
          : `Cannot complete a ${quest.status} quest.`,
    };
  }

  if (quest.type === 'daily') {
    const alreadyDoneToday = validCompletions.some(
      (c) => c.questId === quest.id && c.ascensionDayKey === dayKey && c.status === 'valid'
    );
    if (alreadyDoneToday) {
      return {
        ok: false,
        reason: 'This daily quest has already been completed for this ASCEND day.',
      };
    }
  } else {
    const alreadyDoneGoal = validCompletions.some(
      (c) => c.questId === quest.id && c.status === 'valid'
    );
    if (alreadyDoneGoal) {
      return {
        ok: false,
        reason: 'This goal quest has already been completed.',
      };
    }
  }

  const questItems = checklistItems.filter((item) => item.questId === quest.id);
  const missingRequired = questItems.filter((item) => {
    if (!item.isRequired) return false;
    if (quest.type === 'goal') {
      return item.completedAt === null && !checkedItemIds.includes(item.id);
    }
    return !checkedItemIds.includes(item.id);
  });

  if (missingRequired.length > 0) {
    return {
      ok: false,
      reason: `Complete all required checklist items first (${missingRequired.length} remaining).`,
    };
  }

  return { ok: true };
}

export function computeDailyQuestStreak(
  quest: QuestRecord,
  completions: readonly QuestCompletionRecord[],
  currentDayKey: string
): { currentStreak: number; bestStreak: number; totalCompletions: number } | null {
  if (quest.type !== 'daily') {
    return null;
  }

  const valid = completions
    .filter((c) => c.questId === quest.id && c.status === 'valid')
    .sort((a, b) => a.ascensionDayKey.localeCompare(b.ascensionDayKey));

  const daySet = new Set(valid.map((c) => c.ascensionDayKey));
  const totalCompletions = valid.length;

  if (totalCompletions === 0) {
    return { currentStreak: 0, bestStreak: 0, totalCompletions: 0 };
  }

  const earliest = valid[0].ascensionDayKey;
  let bestStreak = 0;
  let running = 0;
  let cursor = earliest;

  while (cursor <= currentDayKey) {
    if (daySet.has(cursor)) {
      running++;
      bestStreak = Math.max(bestStreak, running);
    } else if (cursor !== currentDayKey) {
      running = 0;
    }
    cursor = addCalendarDays(cursor, 1);
  }

  let currentStreak = 0;
  let back = currentDayKey;
  while (back >= earliest) {
    if (daySet.has(back)) {
      currentStreak++;
    } else if (back === currentDayKey) {
      // Today is still open
    } else {
      break;
    }
    back = addCalendarDays(back, -1);
  }

  return { currentStreak, bestStreak, totalCompletions };
}

export function getQuestGroupOccurrenceKey(
  memberQuests: readonly QuestRecord[],
  dayKey: string
): string {
  const hasDaily = memberQuests.some((q) => q.type === 'daily');
  return hasDaily ? dayKey : 'goal';
}

export function computeQuestGroupProgress(
  group: QuestGroupRecord,
  groupItems: readonly QuestGroupItemRecord[],
  questsById: ReadonlyMap<string, QuestRecord>,
  validCompletions: readonly QuestCompletionRecord[],
  bonusAwards: readonly QuestGroupBonusAwardRecord[],
  dayKey: string
): QuestGroupProgressSummary {
  const orderedItems = groupItems
    .filter((item) => item.groupId === group.id)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const memberQuests: Array<{
    quest: QuestRecord;
    isCompletedForOccurrence: boolean;
  }> = [];

  const activeOrCompletedQuests: QuestRecord[] = [];
  for (const item of orderedItems) {
    const q = questsById.get(item.questId);
    if (!q || q.status === 'paused' || q.status === 'archived') continue;
    activeOrCompletedQuests.push(q);
  }

  const occurrenceKey = getQuestGroupOccurrenceKey(activeOrCompletedQuests, dayKey);

  let completedCount = 0;
  for (const q of activeOrCompletedQuests) {
    const done = isQuestCompletedForDay(q, validCompletions, dayKey);
    if (done) completedCount++;
    memberQuests.push({ quest: q, isCompletedForOccurrence: done });
  }

  const totalCount = activeOrCompletedQuests.length;
  const isComplete = totalCount > 0 && completedCount === totalCount;
  const bonusAwarded = bonusAwards.some(
    (award) =>
      award.groupId === group.id &&
      award.occurrenceKey === occurrenceKey &&
      award.status === 'valid'
  );

  return {
    groupId: group.id,
    occurrenceKey,
    completedCount,
    totalCount,
    isComplete,
    bonusAwarded,
    memberQuests,
  };
}
