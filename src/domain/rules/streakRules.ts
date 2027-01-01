import { addCalendarDays } from '../dates/ascendDates';
import type { DailyRecord, QualifyingDayRule, SettingsRecord } from '../types';

export interface DailyActivityMetrics {
  xpEarned: number;
  completedHabitCount: number;
  completedQuestCount: number;
}

export interface OverallStreakSummary {
  currentStreak: number;
  longestStreak: number;
  totalQualifyingDays: number;
  todayQualifies: boolean;
}

export function evaluateQualifyingDay(
  metrics: DailyActivityMetrics,
  rule: QualifyingDayRule,
  minXp: number
): boolean {
  const totalCompletions = metrics.completedHabitCount + metrics.completedQuestCount;
  switch (rule) {
    case 'at_least_one_completion':
      return totalCompletions >= 1;
    case 'at_least_two_completions':
      return totalCompletions >= 2;
    case 'minimum_xp':
      return totalCompletions >= 1 && metrics.xpEarned >= Math.max(1, minXp);
    default:
      return totalCompletions >= 1;
  }
}

export function doesDailyRecordQualify(
  record: Pick<DailyRecord, 'xpEarned' | 'completedHabitCount' | 'completedQuestCount'>,
  settings: Pick<SettingsRecord, 'qualifyingDayRule' | 'qualifyingMinXp'>
): boolean {
  return evaluateQualifyingDay(
    {
      xpEarned: record.xpEarned,
      completedHabitCount: record.completedHabitCount,
      completedQuestCount: record.completedQuestCount,
    },
    settings.qualifyingDayRule,
    settings.qualifyingMinXp
  );
}

/**
 * Computes overall current streak, longest streak, and total qualifying days
 * from persisted DailyRecord rows.
 *
 * Rules:
 * - Only stored DailyRecord rows with `qualifiesForStreak === true` advance streaks.
 * - Planned rest days (`isRestDay === true`) bridge an active streak without breaking it
 *   and without fabricating an activity count.
 * - Never counts an empty app open as qualifying activity.
 */
export function computeOverallStreaks(
  dailyRecords: readonly DailyRecord[],
  currentDayKey: string,
  journeyStartDate?: string
): OverallStreakSummary {
  const byDay = new Map<string, DailyRecord>();
  for (const rec of dailyRecords) {
    byDay.set(rec.dayKey, rec);
  }

  let totalQualifyingDays = 0;
  for (const rec of dailyRecords) {
    if (rec.qualifiesForStreak) totalQualifyingDays++;
  }

  const todayRec = byDay.get(currentDayKey);
  const todayQualifies = Boolean(todayRec?.qualifiesForStreak);

  // Current streak: walk backwards from currentDayKey.
  // If today hasn't qualified yet, it doesn't break yesterday's active streak.
  let currentStreak = 0;
  const allRecordKeys = dailyRecords.map((r) => r.dayKey).sort();
  const earliestKey =
    allRecordKeys.length > 0
      ? journeyStartDate && journeyStartDate < allRecordKeys[0]
        ? journeyStartDate
        : allRecordKeys[0]
      : (journeyStartDate ?? currentDayKey);

  if (earliestKey <= currentDayKey) {
    let cursor = currentDayKey;
    while (cursor >= earliestKey) {
      const rec = byDay.get(cursor);
      if (rec?.qualifiesForStreak) {
        currentStreak++;
      } else if (cursor === currentDayKey) {
        // Today is still open unless already skipped; continue checking yesterday
      } else if (rec?.isRestDay) {
        // Planned rest day bridges an active streak without inflating qualifying count
      } else {
        break;
      }
      cursor = addCalendarDays(cursor, -1);
    }
  }

  // Longest streak across the full stored timeline
  let longestStreak = 0;
  let running = 0;
  const latestKey =
    allRecordKeys.length > 0 && allRecordKeys[allRecordKeys.length - 1] > currentDayKey
      ? allRecordKeys[allRecordKeys.length - 1]
      : currentDayKey;

  let scan = earliestKey;
  while (scan <= latestKey) {
    const rec = byDay.get(scan);
    if (rec?.qualifiesForStreak) {
      running++;
      longestStreak = Math.max(longestStreak, running);
    } else if (rec?.isRestDay) {
      // Planned rest day preserves running streak without incrementing it
    } else if (scan !== currentDayKey) {
      running = 0;
    }
    scan = addCalendarDays(scan, 1);
  }

  return {
    currentStreak,
    longestStreak,
    totalQualifyingDays,
    todayQualifies,
  };
}
