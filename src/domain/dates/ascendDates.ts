import { formatInTimeZone } from 'date-fns-tz';

import { DEFAULT_DAY_BOUNDARY_TIME, DEFAULT_TIMEZONE } from '../progression/progressionConfig';

const DAY_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MS_PER_DAY = 86_400_000;

export function isValidDayKey(dayKey: string): boolean {
  if (!DAY_KEY_REGEX.test(dayKey)) return false;
  const [y, m, d] = dayKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidBoundaryTime(timeStr: string): boolean {
  return TIME_HHMM_REGEX.test(timeStr);
}

export function isValidIanaTimezone(timezone: string): boolean {
  if (!timezone || typeof timezone !== 'string') return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function parseBoundaryTime(timeStr: string): {
  hours: number;
  minutes: number;
  totalMinutes: number;
} {
  const safe = isValidBoundaryTime(timeStr) ? timeStr : DEFAULT_DAY_BOUNDARY_TIME;
  const [h, m] = safe.split(':').map(Number);
  return { hours: h, minutes: m, totalMinutes: h * 60 + m };
}

function dayKeyToUtcMs(dayKey: string): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function utcMsToDayKey(utcMs: number): string {
  const dt = new Date(utcMs);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addCalendarDays(dayKey: string, deltaDays: number): string {
  if (!isValidDayKey(dayKey)) {
    throw new Error(`Invalid dayKey: ${dayKey}`);
  }
  return utcMsToDayKey(dayKeyToUtcMs(dayKey) + deltaDays * MS_PER_DAY);
}

export function diffCalendarDays(laterDayKey: string, earlierDayKey: string): number {
  return Math.round((dayKeyToUtcMs(laterDayKey) - dayKeyToUtcMs(earlierDayKey)) / MS_PER_DAY);
}

export function getCalendarWeekday(dayKey: string): number {
  if (!isValidDayKey(dayKey)) {
    throw new Error(`Invalid dayKey: ${dayKey}`);
  }
  return new Date(dayKeyToUtcMs(dayKey)).getUTCDay(); // 0=Sun..6=Sat
}

export function getMonthKey(dayKey: string): string {
  return dayKey.slice(0, 7); // YYYY-MM
}

export function getWeekDateKeysMonToSun(anchorDayKey: string): string[] {
  const dow = getCalendarWeekday(anchorDayKey); // 0=Sun..6=Sat
  const offsetToMon = dow === 0 ? -6 : 1 - dow;
  const mondayKey = addCalendarDays(anchorDayKey, offsetToMon);
  return Array.from({ length: 7 }, (_, i) => addCalendarDays(mondayKey, i));
}

export function getWeekKeyMonStart(dayKey: string): string {
  return getWeekDateKeysMonToSun(dayKey)[0];
}

export function getDaysInCalendarMonth(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
}

export function formatDayKeyFromParts(year: number, month1Based: number, day: number): string {
  return `${year}-${String(month1Based).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Maps an ISO-8601 UTC timestamp to an ASCEND logical calendar day (YYYY-MM-DD)
 * using the configured IANA timezone and day boundary time (e.g., 04:00).
 *
 * Example: With timezone="Asia/Kolkata" and boundary="04:00",
 * an event at 2027-01-02 02:15 IST belongs to ASCEND day "2027-01-01".
 */
export function getAscensionDayKey(
  utcIsoTimestamp: string | Date,
  timezone: string = DEFAULT_TIMEZONE,
  dayBoundaryTime: string = DEFAULT_DAY_BOUNDARY_TIME
): string {
  const tz = isValidIanaTimezone(timezone) ? timezone : DEFAULT_TIMEZONE;
  const dateObj = typeof utcIsoTimestamp === 'string' ? new Date(utcIsoTimestamp) : utcIsoTimestamp;

  if (Number.isNaN(dateObj.getTime())) {
    throw new Error(`Invalid timestamp: ${String(utcIsoTimestamp)}`);
  }

  const formatted = formatInTimeZone(dateObj, tz, 'yyyy-MM-dd HH:mm');
  const [calendarDate, clockTime] = formatted.split(' ');
  const [h, m] = clockTime.split(':').map(Number);
  const localMinutes = h * 60 + m;
  const boundary = parseBoundaryTime(dayBoundaryTime);

  if (localMinutes < boundary.totalMinutes) {
    return addCalendarDays(calendarDate, -1);
  }
  return calendarDate;
}

export function getCurrentAscensionDayKey(
  timezone: string = DEFAULT_TIMEZONE,
  dayBoundaryTime: string = DEFAULT_DAY_BOUNDARY_TIME,
  now: Date = new Date()
): string {
  return getAscensionDayKey(now, timezone, dayBoundaryTime);
}

/**
 * Journey day number (1-indexed on journeyStartDate).
 * Returns 0 if viewing a date prior to journeyStartDate.
 */
export function getJourneyDayNumber(currentDayKey: string, journeyStartDate: string): number {
  if (!isValidDayKey(currentDayKey) || !isValidDayKey(journeyStartDate)) return 1;
  const diff = diffCalendarDays(currentDayKey, journeyStartDate);
  return diff < 0 ? 0 : diff + 1;
}

export function formatDayKeyHuman(dayKey: string): string {
  if (!isValidDayKey(dayKey)) return dayKey;
  const [y, m, d] = dayKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatDayKeyCompact(dayKey: string): string {
  if (!isValidDayKey(dayKey)) return dayKey;
  const [y, m, d] = dayKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatTimestampInZone(
  isoUtc: string | null | undefined,
  timezone: string,
  exactTimeKnown = true
): string {
  if (!isoUtc || !exactTimeKnown) {
    return 'Date only · exact time unknown';
  }
  const tz = isValidIanaTimezone(timezone) ? timezone : DEFAULT_TIMEZONE;
  const dt = new Date(isoUtc);
  if (Number.isNaN(dt.getTime())) return 'Invalid timestamp';
  return formatInTimeZone(dt, tz, 'MMM d, yyyy · HH:mm');
}

export function getSupportedTimezones(): string[] {
  try {
    const intlWithSupported = Intl as typeof Intl & {
      supportedValuesOf?: (key: string) => string[];
    };
    if (typeof intlWithSupported.supportedValuesOf === 'function') {
      const zones = intlWithSupported.supportedValuesOf('timeZone');
      if (zones.length > 0) return zones;
    }
  } catch {
    // fallback below
  }
  return [
    'Asia/Kolkata',
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'Europe/London',
    'Europe/Berlin',
    'Asia/Tokyo',
    'Asia/Singapore',
    'Australia/Sydney',
  ];
}
