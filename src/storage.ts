import { createNewDayEntry, toLocalDateKey } from './logic';
import type { KhataDatabase, SystemConfig } from './types';

const STORAGE_KEY = 'ascend_khata_v1';

export const DEFAULT_CONFIG: SystemConfig = {
  wakeMax: '07:00',
  napMax: 30,
  runMin: 25,
  studyBaseMin: 90,
  restDays: [0], // Sunday
};

export function createDefaultDatabase(): KhataDatabase {
  const today = toLocalDateKey();
  return {
    version: 1,
    config: { ...DEFAULT_CONFIG },
    days: {
      [today]: createNewDayEntry(today, DEFAULT_CONFIG, true),
    },
  };
}

export function loadDatabase(): KhataDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultDatabase();
    const parsed = JSON.parse(raw) as Partial<KhataDatabase>;
    if (!parsed || parsed.version !== 1 || !parsed.config || !parsed.days) {
      return createDefaultDatabase();
    }
    return {
      version: 1,
      config: {
        wakeMax: parsed.config.wakeMax ?? DEFAULT_CONFIG.wakeMax,
        napMax: Number.isFinite(parsed.config.napMax) ? parsed.config.napMax : DEFAULT_CONFIG.napMax,
        runMin: Number.isFinite(parsed.config.runMin) ? parsed.config.runMin : DEFAULT_CONFIG.runMin,
        studyBaseMin: Number.isFinite(parsed.config.studyBaseMin)
          ? parsed.config.studyBaseMin
          : DEFAULT_CONFIG.studyBaseMin,
        restDays: Array.isArray(parsed.config.restDays)
          ? parsed.config.restDays
          : DEFAULT_CONFIG.restDays,
      },
      days: parsed.days,
    };
  } catch {
    return createDefaultDatabase();
  }
}

export function saveDatabase(db: KhataDatabase): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}
