import {
  addCalendarDays,
  diffCalendarDays,
  getCalendarWeekday,
  getMonthKey,
  getWeekKeyMonStart,
} from '../dates/ascendDates';
import type { HabitCompletionRecord, HabitRecord } from '../types';

export interface HabitCompletionValidationResult {
  ok: boolean;
  reason?: string;
  normalizedValue: number;
}

export interface HabitStreakSummary {
  currentStreak: number;
  bestStreak: number;
  totalCompletions: number;
  periodCompletedCount: number;
  periodTargetCount: number;
  unitLabel: 'days' | 'weeks' | 'months' | 'cycles';
}

export function isHabitWithinDateRange(habit: HabitRecord, dayKey: string): boolean {
  if (dayKey < habit.startDate) return false;
  if (habit.endDate && dayKey > habit.endDate) return false;
  return true;
}

export function isHabitScheduledOnDay(habit: HabitRecord, dayKey: string): boolean {
  if (!isHabitWithinDateRange(habit, dayKey)) return false;
  const freq = habit.frequencyConfig;

  switch (freq.type) {
    case 'daily':
      return true;
    case 'selected_weekdays': {
      const days = freq.weekdays ?? [];
      return days.includes(getCalendarWeekday(dayKey));
    }
    case 'custom_interval': {
      const interval = Math.max(1, freq.intervalDays ?? 2);
      const diff = diffCalendarDays(dayKey, habit.startDate);
      return diff >= 0 && diff % interval === 0;
    }
    case 'times_per_week':
    case 'weekly_target':
    case 'monthly_target':
      return true;
    default:
      return true;
  }
}

export function getHabitPeriodKey(habit: HabitRecord, dayKey: string): string {
  const freq = habit.frequencyConfig;
  switch (freq.type) {
    case 'times_per_week':
    case 'weekly_target':
      return getWeekKeyMonStart(dayKey);
    case 'monthly_target':
      return getMonthKey(dayKey);
    case 'custom_interval': {
      const interval = Math.max(1, freq.intervalDays ?? 2);
      const diff = Math.max(0, diffCalendarDays(dayKey, habit.startDate));
      return `cycle-${Math.floor(diff / interval)}`;
    }
    default:
      return dayKey;
  }
}

export function getHabitPeriodTarget(habit: HabitRecord): number {
  const freq = habit.frequencyConfig;
  switch (freq.type) {
    case 'times_per_week':
      return Math.max(1, Math.min(7, freq.timesPerWeek ?? 3));
    case 'weekly_target':
      return Math.max(1, freq.weeklyTarget ?? 1);
    case 'monthly_target':
      return Math.max(1, freq.monthlyTarget ?? 1);
    default:
      return 1;
  }
}

export function validateHabitCompletion(
  habit: HabitRecord,
  completions: readonly HabitCompletionRecord[],
  dayKey: string,
  submittedValue?: number
): HabitCompletionValidationResult {
  if (habit.status !== 'active') {
    return {
      ok: false,
      reason: `Cannot complete a ${habit.status} habit. Activate it first.`,
      normalizedValue: 0,
    };
  }

  if (!isHabitWithinDateRange(habit, dayKey)) {
    return {
      ok: false,
      reason: `Date ${dayKey} is outside this habit's active schedule range.`,
      normalizedValue: 0,
    };
  }

  const validForHabit = completions.filter((c) => c.habitId === habit.id && c.status === 'valid');

  // Prevent duplicate completion on the same logical ASCEND day
  if (validForHabit.some((c) => c.ascensionDayKey === dayKey)) {
    return {
      ok: false,
      reason: 'This habit is already completed for this ASCEND day.',
      normalizedValue: 0,
    };
  }

  const freq = habit.frequencyConfig;

  if (freq.type === 'selected_weekdays') {
    const weekdays = freq.weekdays ?? [];
    if (!weekdays.includes(getCalendarWeekday(dayKey))) {
      return {
        ok: false,
        reason: 'This habit is not scheduled on this weekday.',
        normalizedValue: 0,
      };
    }
  }

  if (freq.type === 'custom_interval') {
    const periodKey = getHabitPeriodKey(habit, dayKey);
    const alreadyInCycle = validForHabit.some(
      (c) => getHabitPeriodKey(habit, c.ascensionDayKey) === periodKey
    );
    if (alreadyInCycle) {
      return {
        ok: false,
        reason: `Already completed during the current ${freq.intervalDays ?? 2}-day interval.`,
        normalizedValue: 0,
      };
    }
  }

  if (
    freq.type === 'times_per_week' ||
    freq.type === 'weekly_target' ||
    freq.type === 'monthly_target'
  ) {
    const periodKey = getHabitPeriodKey(habit, dayKey);
    const periodTarget = getHabitPeriodTarget(habit);
    const countInPeriod = validForHabit.filter(
      (c) => getHabitPeriodKey(habit, c.ascensionDayKey) === periodKey
    ).length;

    if (countInPeriod >= periodTarget) {
      const label = freq.type === 'monthly_target' ? 'monthly' : 'weekly';
      return {
        ok: false,
        reason: `The ${label} target (${periodTarget}/${periodTarget}) is already met for this period.`,
        normalizedValue: 0,
      };
    }
  }

  if (habit.trackingType === 'binary') {
    return { ok: true, normalizedValue: 1 };
  }

  const numericValue =
    submittedValue === undefined || submittedValue === null ? habit.targetValue : submittedValue;

  if (!Number.isFinite(numericValue) || numericValue <= 0) {
    return {
      ok: false,
      reason: 'Please enter a value greater than 0.',
      normalizedValue: 0,
    };
  }

  if (numericValue < habit.targetValue) {
    return {
      ok: false,
      reason: `Logged ${numericValue} ${habit.targetUnit || 'units'}, which is below the target of ${habit.targetValue} ${habit.targetUnit || 'units'}.`,
      normalizedValue: numericValue,
    };
  }

  return { ok: true, normalizedValue: numericValue };
}

export function computeHabitStreak(
  habit: HabitRecord,
  completions: readonly HabitCompletionRecord[],
  currentDayKey: string
): HabitStreakSummary {
  const valid = completions
    .filter((c) => c.habitId === habit.id && c.status === 'valid')
    .sort((a, b) => a.ascensionDayKey.localeCompare(b.ascensionDayKey));

  const totalCompletions = valid.length;
  const completedDaySet = new Set(valid.map((c) => c.ascensionDayKey));
  const freq = habit.frequencyConfig;

  if (
    freq.type === 'times_per_week' ||
    freq.type === 'weekly_target' ||
    freq.type === 'monthly_target'
  ) {
    const isMonthly = freq.type === 'monthly_target';
    const target = getHabitPeriodTarget(habit);
    const countsByPeriod = new Map<string, number>();

    for (const comp of valid) {
      const pKey = getHabitPeriodKey(habit, comp.ascensionDayKey);
      countsByPeriod.set(pKey, (countsByPeriod.get(pKey) ?? 0) + 1);
    }

    const currentPeriodKey = getHabitPeriodKey(habit, currentDayKey);
    const periodCompletedCount = countsByPeriod.get(currentPeriodKey) ?? 0;

    // Generate all period keys from habit.startDate up to currentDayKey
    const startCursor = habit.startDate <= currentDayKey ? habit.startDate : currentDayKey;
    const orderedPeriods: string[] = [];
    let cursor = startCursor;
    while (cursor <= currentDayKey) {
      const pk = getHabitPeriodKey(habit, cursor);
      if (orderedPeriods[orderedPeriods.length - 1] !== pk) {
        orderedPeriods.push(pk);
      }
      cursor = addCalendarDays(cursor, isMonthly ? 15 : 1);
      if (isMonthly && cursor <= currentDayKey) {
        const endPk = getHabitPeriodKey(habit, currentDayKey);
        if (
          orderedPeriods[orderedPeriods.length - 1] !== endPk &&
          getHabitPeriodKey(habit, cursor) === endPk
        ) {
          orderedPeriods.push(endPk);
          break;
        }
      }
    }
    if (orderedPeriods[orderedPeriods.length - 1] !== currentPeriodKey) {
      orderedPeriods.push(currentPeriodKey);
    }

    let bestStreak = 0;
    let running = 0;
    for (const pk of orderedPeriods) {
      if ((countsByPeriod.get(pk) ?? 0) >= target) {
        running++;
        bestStreak = Math.max(bestStreak, running);
      } else if (pk !== currentPeriodKey) {
        running = 0;
      }
    }

    let currentStreak = 0;
    for (let i = orderedPeriods.length - 1; i >= 0; i--) {
      const pk = orderedPeriods[i];
      const met = (countsByPeriod.get(pk) ?? 0) >= target;
      if (met) {
        currentStreak++;
      } else if (pk === currentPeriodKey) {
        // Current period is still in progress
        continue;
      } else {
        break;
      }
    }

    return {
      currentStreak,
      bestStreak,
      totalCompletions,
      periodCompletedCount,
      periodTargetCount: target,
      unitLabel: isMonthly ? 'months' : 'weeks',
    };
  }

  if (freq.type === 'custom_interval') {
    const interval = Math.max(1, freq.intervalDays ?? 2);
    const completedCycles = new Set(
      valid.map((c) =>
        Math.max(0, Math.floor(diffCalendarDays(c.ascensionDayKey, habit.startDate) / interval))
      )
    );
    const currentCycle = Math.max(
      0,
      Math.floor(diffCalendarDays(currentDayKey, habit.startDate) / interval)
    );
    const periodCompletedCount = completedCycles.has(currentCycle) ? 1 : 0;

    let bestStreak = 0;
    let running = 0;
    for (let c = 0; c <= currentCycle; c++) {
      if (completedCycles.has(c)) {
        running++;
        bestStreak = Math.max(bestStreak, running);
      } else if (c !== currentCycle) {
        running = 0;
      }
    }

    let currentStreak = 0;
    for (let c = currentCycle; c >= 0; c--) {
      if (completedCycles.has(c)) {
        currentStreak++;
      } else if (c === currentCycle) {
        continue;
      } else {
        break;
      }
    }

    return {
      currentStreak,
      bestStreak,
      totalCompletions,
      periodCompletedCount,
      periodTargetCount: 1,
      unitLabel: 'cycles',
    };
  }

  // Daily or selected_weekdays
  const effectiveEnd =
    habit.endDate && habit.endDate < currentDayKey ? habit.endDate : currentDayKey;
  const earliestDay =
    valid.length > 0 && valid[0].ascensionDayKey < habit.startDate
      ? valid[0].ascensionDayKey
      : habit.startDate;

  let bestStreak = 0;
  let running = 0;
  let cursor = earliestDay;
  while (cursor <= effectiveEnd) {
    const scheduled =
      freq.type === 'selected_weekdays'
        ? (freq.weekdays ?? []).includes(getCalendarWeekday(cursor))
        : true;
    if (scheduled) {
      if (completedDaySet.has(cursor)) {
        running++;
        bestStreak = Math.max(bestStreak, running);
      } else if (cursor !== currentDayKey) {
        running = 0;
      }
    }
    cursor = addCalendarDays(cursor, 1);
  }

  let currentStreak = 0;
  let backCursor = effectiveEnd;
  while (backCursor >= earliestDay) {
    const scheduled =
      freq.type === 'selected_weekdays'
        ? (freq.weekdays ?? []).includes(getCalendarWeekday(backCursor))
        : true;
    if (scheduled) {
      if (completedDaySet.has(backCursor)) {
        currentStreak++;
      } else if (backCursor === currentDayKey) {
        // Today hasn't ended yet
      } else {
        break;
      }
    }
    backCursor = addCalendarDays(backCursor, -1);
  }

  return {
    currentStreak,
    bestStreak,
    totalCompletions,
    periodCompletedCount: completedDaySet.has(currentDayKey) ? 1 : 0,
    periodTargetCount: 1,
    unitLabel: 'days',
  };
}
