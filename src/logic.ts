import type { DayEntry, DayEvaluation, KhataDatabase, SystemConfig } from './types';

/** Format a Date as local YYYY-MM-DD without UTC timezone drift. */
export function toLocalDateKey(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parse YYYY-MM-DD into a local Date at midnight. */
export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Add deltaDays to a YYYY-MM-DD string. */
export function addDays(dateKey: string, deltaDays: number): string {
  const d = parseLocalDateKey(dateKey);
  d.setDate(d.getDate() + deltaDays);
  return toLocalDateKey(d);
}

/** Get Monday..Sunday (7 YYYY-MM-DD keys) for the week containing `anchorDateKey`. */
export function getWeekDateKeys(anchorDateKey: string): string[] {
  const d = parseLocalDateKey(anchorDateKey);
  const jsDay = d.getDay(); // 0=Sun, 1=Mon..6=Sat
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);
  return Array.from({ length: 7 }, (_, i) => {
    const cur = new Date(monday);
    cur.setDate(monday.getDate() + i);
    return toLocalDateKey(cur);
  });
}

/** Check if a day is configured as a rest day by weekday. */
export function isConfiguredRestDay(dateKey: string, config: SystemConfig): boolean {
  const weekday = parseLocalDateKey(dateKey).getDay();
  return config.restDays.includes(weekday);
}

/** Create a blank or pre-filled "New day" template entry using current targets. */
export function createNewDayEntry(dateKey: string, config: SystemConfig, prefillTargets = true): DayEntry {
  return {
    date: dateKey,
    wake: '',
    nap: null,
    run: null,
    study: null,
    isRest: isConfiguredRestDay(dateKey, config),
    targetsSnapshot: prefillTargets
      ? {
          wakeMax: config.wakeMax,
          napMax: config.napMax,
          runMin: config.runMin,
          studyMin: config.studyBaseMin,
        }
      : undefined,
  };
}

/**
 * Evaluate a single day against its targets and whether the previous day failed.
 * Rule: 2 of 3 passes. Fail = +30 study min next day.
 */
export function evaluateDay(
  entry: DayEntry | undefined,
  dateKey: string,
  prevDayFailed: boolean,
  config: SystemConfig,
  todayKey: string
): DayEvaluation {
  const effectiveWakeMax = entry?.targetsSnapshot?.wakeMax ?? config.wakeMax;
  const effectiveNapMax = entry?.targetsSnapshot?.napMax ?? config.napMax;
  const effectiveRunMin = entry?.targetsSnapshot?.runMin ?? config.runMin;
  const baseStudy = entry?.targetsSnapshot?.studyMin ?? config.studyBaseMin;
  const effectiveStudyTarget = baseStudy + (prevDayFailed ? 30 : 0);

  if (!entry) {
    return {
      date: dateKey,
      score: 0,
      status: isConfiguredRestDay(dateKey, config) ? 'REST' : 'PENDING',
      sleepPassed: false,
      wakePassed: false,
      napPassed: false,
      runPassed: false,
      studyPassed: false,
      effectiveWakeMax,
      effectiveNapMax,
      effectiveRunMin,
      effectiveStudyTarget,
      penaltyApplied: prevDayFailed,
    };
  }

  if (entry.isRest) {
    return {
      date: dateKey,
      score: 0,
      status: 'REST',
      sleepPassed: false,
      wakePassed: false,
      napPassed: false,
      runPassed: false,
      studyPassed: false,
      effectiveWakeMax,
      effectiveNapMax,
      effectiveRunMin,
      effectiveStudyTarget,
      penaltyApplied: false,
    };
  }

  const wakePassed = entry.wake !== '' && entry.wake <= effectiveWakeMax;
  const napPassed = entry.nap !== null && entry.nap <= effectiveNapMax;
  const sleepPassed = wakePassed && napPassed;
  const runPassed = entry.run !== null && entry.run >= effectiveRunMin;
  const studyPassed = entry.study !== null && entry.study >= effectiveStudyTarget;

  const score = (sleepPassed ? 1 : 0) + (runPassed ? 1 : 0) + (studyPassed ? 1 : 0);

  const hasAnyInput =
    entry.wake !== '' || entry.nap !== null || entry.run !== null || entry.study !== null;
  const allInputsFilled =
    entry.wake !== '' && entry.nap !== null && entry.run !== null && entry.study !== null;

  let status: DayEvaluation['status'] = 'PENDING';
  if (!hasAnyInput) {
    status = 'PENDING';
  } else if (score >= 2) {
    status = 'PASS';
  } else if (dateKey === todayKey && !allInputsFilled) {
    status = 'IN_PROGRESS';
  } else {
    status = 'FAIL';
  }

  return {
    date: dateKey,
    score,
    status,
    sleepPassed,
    wakePassed,
    napPassed,
    runPassed,
    studyPassed,
    effectiveWakeMax,
    effectiveNapMax,
    effectiveRunMin,
    effectiveStudyTarget,
    penaltyApplied: prevDayFailed,
  };
}

/**
 * Evaluate all days in chronological order so `+30 study min` penalty
 * propagates accurately from any failed day to the next day.
 */
export function evaluateAllDays(
  db: KhataDatabase,
  todayKey: string = toLocalDateKey()
): Record<string, DayEvaluation> {
  const allKeys = new Set<string>(Object.keys(db.days));
  allKeys.add(todayKey);

  // Include current week & yesterday so Today's penalty from yesterday is always computed
  allKeys.add(addDays(todayKey, -1));
  for (const wk of getWeekDateKeys(todayKey)) {
    allKeys.add(wk);
  }

  const sortedKeys = Array.from(allKeys).sort();
  const results: Record<string, DayEvaluation> = {};

  for (const key of sortedKeys) {
    const prevKey = addDays(key, -1);
    const prevEval = results[prevKey];
    const prevFailed = prevEval?.status === 'FAIL';
    results[key] = evaluateDay(db.days[key], key, prevFailed, db.config, todayKey);
  }

  return results;
}

/** Compute progression: passed-day count and Level (every 7 passed days). */
export function computeProgression(evaluations: Record<string, DayEvaluation>): {
  passedCount: number;
  failedCount: number;
  loggedCount: number;
  level: number;
  daysIntoLevel: number;
  daysToNextLevel: number;
} {
  let passedCount = 0;
  let failedCount = 0;
  let loggedCount = 0;

  for (const ev of Object.values(evaluations)) {
    if (ev.status === 'PASS') {
      passedCount++;
      loggedCount++;
    } else if (ev.status === 'FAIL') {
      failedCount++;
      loggedCount++;
    } else if (ev.status === 'REST') {
      loggedCount++;
    }
  }

  const level = Math.floor(passedCount / 7) + 1;
  const daysIntoLevel = passedCount % 7;
  const daysToNextLevel = 7 - daysIntoLevel;

  return {
    passedCount,
    failedCount,
    loggedCount,
    level,
    daysIntoLevel,
    daysToNextLevel,
  };
}
