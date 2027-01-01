import { describe, expect, it } from 'vitest';

import {
  addCalendarDays,
  getAscensionDayKey,
  getJourneyDayNumber,
} from '@/domain/dates/ascendDates';
import { computeHabitStreak } from '@/domain/rules/habitRules';
import { computeOverallStreaks } from '@/domain/rules/streakRules';
import type { DailyRecord, HabitCompletionRecord, HabitRecord } from '@/domain/types';

function makeDailyRecord(
  dayKey: string,
  qualifiesForStreak: boolean,
  isRestDay = false
): DailyRecord {
  return {
    id: `day-${dayKey}`,
    dayKey,
    timezone: 'Asia/Kolkata',
    qualifiesForStreak,
    xpEarned: qualifiesForStreak ? 20 : 0,
    completedHabitCount: qualifiesForStreak ? 1 : 0,
    completedQuestCount: 0,
    isRestDay,
    reflection: '',
    createdAt: `${dayKey}T12:00:00Z`,
    updatedAt: `${dayKey}T12:00:00Z`,
  };
}

function makeHabit(overrides: Partial<HabitRecord>): HabitRecord {
  return {
    id: 'h1',
    name: 'Test Habit',
    description: '',
    categoryId: 'cat-routine',
    trackingType: 'binary',
    targetValue: 1,
    targetUnit: 'check-in',
    frequencyConfig: { type: 'daily' },
    difficulty: 'normal',
    xpReward: 20,
    primaryAttributeCode: 'DIS',
    secondaryAttributeCode: null,
    status: 'active',
    startDate: '2027-01-01',
    endDate: null,
    createdAt: '2027-01-01T00:00:00Z',
    updatedAt: '2027-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeHabitCompletion(dayKey: string): HabitCompletionRecord {
  return {
    id: `comp-${dayKey}`,
    habitId: 'h1',
    habitNameSnapshot: 'Test Habit',
    categoryIdSnapshot: 'cat-routine',
    primaryAttributeSnapshot: 'DIS',
    secondaryAttributeSnapshot: null,
    xpAwardedSnapshot: 20,
    occurredAt: `${dayKey}T10:00:00Z`,
    exactTimeKnown: true,
    recordedAt: `${dayKey}T10:00:00Z`,
    ascensionDayKey: dayKey,
    timezone: 'Asia/Kolkata',
    value: 1,
    unitSnapshot: 'check-in',
    note: '',
    status: 'valid',
    reversedByEventId: null,
    xpTransactionId: `xp-${dayKey}`,
  };
}

describe('ASCEND Day Boundary, Timezone, and Streaks', () => {
  it('maps events immediately before and after 04:00 Asia/Kolkata boundary accurately', () => {
    // 2027-01-02 03:59 IST === 2027-01-01 22:29 UTC
    const beforeBoundary = '2027-01-01T22:29:00.000Z';
    // 2027-01-02 04:00 IST === 2027-01-01 22:30 UTC
    const atBoundary = '2027-01-01T22:30:00.000Z';

    expect(getAscensionDayKey(beforeBoundary, 'Asia/Kolkata', '04:00')).toBe('2027-01-01');
    expect(getAscensionDayKey(atBoundary, 'Asia/Kolkata', '04:00')).toBe('2027-01-02');
  });

  it('handles IANA timezones across DST transitions without drift', () => {
    // 2027-03-14 is US Spring Forward (02:00 jumps to 03:00 in America/New_York)
    // 2027-03-14 03:30 EDT === 2027-03-14T07:30:00Z -> still before 04:00 boundary -> 2027-03-13
    expect(getAscensionDayKey('2027-03-14T07:30:00.000Z', 'America/New_York', '04:00')).toBe(
      '2027-03-13'
    );
    // 2027-03-14 04:05 EDT === 2027-03-14T08:05:00Z -> at/after 04:00 boundary -> 2027-03-14
    expect(getAscensionDayKey('2027-03-14T08:05:00.000Z', 'America/New_York', '04:00')).toBe(
      '2027-03-14'
    );
  });

  it('computes journey day number accurately', () => {
    expect(getJourneyDayNumber('2027-01-01', '2027-01-01')).toBe(1);
    expect(getJourneyDayNumber('2027-01-10', '2027-01-01')).toBe(10);
    expect(getJourneyDayNumber('2026-12-31', '2027-01-01')).toBe(0);
    expect(addCalendarDays('2027-02-28', 1)).toBe('2027-03-01');
  });

  it('computes current, broken, rest-bridged, and longest overall streaks', () => {
    const records: DailyRecord[] = [
      makeDailyRecord('2027-01-01', true),
      makeDailyRecord('2027-01-02', true),
      makeDailyRecord('2027-01-03', true),
      makeDailyRecord('2027-01-04', true), // 4-day streak
      // 2027-01-05 missed!
      makeDailyRecord('2027-01-06', true),
      makeDailyRecord('2027-01-07', false, true), // planned rest day preserves streak
      makeDailyRecord('2027-01-08', true),
    ];

    const summary = computeOverallStreaks(records, '2027-01-09', '2027-01-01');
    // Today (09) has no activity yet; yesterday (08) qualified, 07 was rest, 06 qualified -> currentStreak = 2
    expect(summary.currentStreak).toBe(2);
    expect(summary.longestStreak).toBe(4);
    expect(summary.totalQualifyingDays).toBe(6);
    expect(summary.todayQualifies).toBe(false);
  });

  it('calculates weekly and monthly habit streaks by period without forcing daily cadence', () => {
    const weeklyHabit = makeHabit({
      frequencyConfig: { type: 'times_per_week', timesPerWeek: 2 },
      startDate: '2027-01-04', // Monday
    });

    const weeklyCompletions: HabitCompletionRecord[] = [
      makeHabitCompletion('2027-01-04'),
      makeHabitCompletion('2027-01-06'), // Week 1 met (2/2)
      makeHabitCompletion('2027-01-12'),
      makeHabitCompletion('2027-01-15'), // Week 2 met (2/2)
      makeHabitCompletion('2027-01-19'), // Week 3 in progress (1/2)
    ];

    const weeklyStreak = computeHabitStreak(weeklyHabit, weeklyCompletions, '2027-01-20');
    expect(weeklyStreak.unitLabel).toBe('weeks');
    expect(weeklyStreak.currentStreak).toBe(2);
    expect(weeklyStreak.bestStreak).toBe(2);
    expect(weeklyStreak.periodCompletedCount).toBe(1);
    expect(weeklyStreak.periodTargetCount).toBe(2);

    const monthlyHabit = makeHabit({
      frequencyConfig: { type: 'monthly_target', monthlyTarget: 2 },
      startDate: '2027-01-01',
    });

    const monthlyCompletions: HabitCompletionRecord[] = [
      makeHabitCompletion('2027-01-05'),
      makeHabitCompletion('2027-01-20'), // Jan met (2/2)
      makeHabitCompletion('2027-02-02'),
      makeHabitCompletion('2027-02-14'), // Feb met (2/2)
    ];

    const monthlyStreak = computeHabitStreak(monthlyHabit, monthlyCompletions, '2027-02-20');
    expect(monthlyStreak.unitLabel).toBe('months');
    expect(monthlyStreak.currentStreak).toBe(2);
    expect(monthlyStreak.bestStreak).toBe(2);
  });
});
