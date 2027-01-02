import { getDb } from '@/data/db/database';
import {
  inspectLegacyKhataStorage,
  LEGACY_STORAGE_KEY,
  migrateLegacyKhataData,
} from '@/data/db/migrations/legacyKhataMigration';
import { buildExportBundle } from '@/data/export/exportService';
import type { AscendExportBundle } from '@/domain/validation/schemas';

export const CLOUD_LOCAL_ADOPTED_KEY = 'ascend_cloud_local_adopted_v1';
export const CLOUD_LOCAL_DISMISSED_KEY = 'ascend_cloud_local_dismissed_v1';

export interface LocalBrowserDataSummary {
  hasLocalData: boolean;
  hasLegacyKhataOnly: boolean;
  alreadyAdopted: boolean;
  dismissed: boolean;
  displayName: string | null;
  earliestDate: string | null;
  habitsCount: number;
  questsCount: number;
  habitCompletionsCount: number;
  questCompletionsCount: number;
  xpTransactionsCount: number;
  dailyRecordsCount: number;
  bundle: AscendExportBundle | null;
}

/**
 * Inspects local browser storage (`ascend_v1_db` IndexedDB and `ascend_khata_v1` localStorage)
 * non-destructively without modifying or deleting any existing records.
 */
export async function inspectLocalBrowserData(): Promise<LocalBrowserDataSummary> {
  const alreadyAdopted = Boolean(localStorage.getItem(CLOUD_LOCAL_ADOPTED_KEY));
  const dismissed = Boolean(localStorage.getItem(CLOUD_LOCAL_DISMISSED_KEY));

  const emptyResult: LocalBrowserDataSummary = {
    hasLocalData: false,
    hasLegacyKhataOnly: false,
    alreadyAdopted,
    dismissed,
    displayName: null,
    earliestDate: null,
    habitsCount: 0,
    questsCount: 0,
    habitCompletionsCount: 0,
    questCompletionsCount: 0,
    xpTransactionsCount: 0,
    dailyRecordsCount: 0,
    bundle: null,
  };

  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
    return emptyResult;
  }

  const db = getDb();
  const [profileCount, habitCount, questCount, xpCount, dailyCount] = await Promise.all([
    db.profiles.count(),
    db.habits.count(),
    db.quests.count(),
    db.xpTransactions.count(),
    db.dailyRecords.count(),
  ]);

  const legacyInspection = await inspectLegacyKhataStorage(db);
  const hasLegacyOnly =
    habitCount === 0 &&
    questCount === 0 &&
    legacyInspection.found &&
    legacyInspection.valid &&
    legacyInspection.hasMeaningfulData;

  const hasV1IndexedDb =
    profileCount > 0 || habitCount > 0 || questCount > 0 || xpCount > 0 || dailyCount > 0;

  if (!hasV1IndexedDb && !hasLegacyOnly) {
    return emptyResult;
  }

  if (hasV1IndexedDb) {
    const bundle = await buildExportBundle(db, false);
    const p = bundle.payload;
    const earliestDay = [...p.dailyRecords].sort((a, b) => a.dayKey.localeCompare(b.dayKey))[0]
      ?.dayKey;

    return {
      hasLocalData: true,
      hasLegacyKhataOnly: false,
      alreadyAdopted,
      dismissed,
      displayName: p.profiles[0]?.displayName || null,
      earliestDate: p.profiles[0]?.journeyStartDate ?? earliestDay ?? null,
      habitsCount: p.habits.length,
      questsCount: p.quests.length,
      habitCompletionsCount: p.habitCompletions.length,
      questCompletionsCount: p.questCompletions.length,
      xpTransactionsCount: p.xpTransactions.length,
      dailyRecordsCount: p.dailyRecords.length,
      bundle,
    };
  }

  return {
    hasLocalData: true,
    hasLegacyKhataOnly: true,
    alreadyAdopted,
    dismissed,
    displayName: null,
    earliestDate: legacyInspection.earliestMeaningfulDate,
    habitsCount: 3, // Legacy KHATA maps Sleep, Run, Study into 3 habits when adopted
    questsCount: 0,
    habitCompletionsCount: legacyInspection.filledDays,
    questCompletionsCount: 0,
    xpTransactionsCount: legacyInspection.filledDays,
    dailyRecordsCount: legacyInspection.totalDays,
    bundle: null,
  };
}

/**
 * Ensures any pending `ascend_khata_v1` data is converted into a valid V1 export bundle
 * before calling Cloud adoption, without overwriting `localStorage.ascend_khata_v1`.
 */
export async function prepareLocalBundleForCloudAdoption(): Promise<AscendExportBundle | null> {
  const db = getDb();
  const hasLegacyRaw = Boolean(localStorage.getItem(LEGACY_STORAGE_KEY));
  const legacyInfo = await inspectLegacyKhataStorage(db);

  if (
    hasLegacyRaw &&
    legacyInfo.found &&
    legacyInfo.valid &&
    !legacyInfo.alreadyMigrated &&
    legacyInfo.hasMeaningfulData
  ) {
    await migrateLegacyKhataData(db);
  }

  const bundle = await buildExportBundle(db, false);
  const p = bundle.payload;
  if (
    p.profiles.length === 0 &&
    p.habits.length === 0 &&
    p.quests.length === 0 &&
    p.xpTransactions.length === 0 &&
    p.dailyRecords.length === 0
  ) {
    return null;
  }

  return bundle;
}

export function markLocalDataAdoptedInCloud(): void {
  localStorage.setItem(CLOUD_LOCAL_ADOPTED_KEY, new Date().toISOString());
  localStorage.removeItem(CLOUD_LOCAL_DISMISSED_KEY);
}

export function dismissLocalAdoptionBanner(): void {
  localStorage.setItem(CLOUD_LOCAL_DISMISSED_KEY, new Date().toISOString());
}
