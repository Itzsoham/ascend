import {
  APP_VERSION,
  EVENT_SCHEMA_VERSION,
  EXPORT_FORMAT_VERSION,
} from '@/domain/progression/progressionConfig';
import type { AscendExportBundle } from '@/domain/validation/schemas';
import { generateUuid, nowIsoUtc } from '@/lib/utils';
import type { AscendDatabase } from '../db/schema';

/**
 * Builds a versioned JSON export bundle across all local Dexie tables,
 * optionally recording a `data.exported` essential event.
 */
export async function buildExportBundle(
  db: AscendDatabase,
  recordExportEvent = true
): Promise<AscendExportBundle> {
  const exportedAt = nowIsoUtc();

  const [
    profiles,
    settings,
    categories,
    attributes,
    habits,
    habitCompletions,
    quests,
    questChecklistItems,
    questDailyChecklistProgress,
    questCompletions,
    questGroups,
    questGroupItems,
    questGroupBonusAwards,
    xpTransactions,
    attributeTransactions,
    activityEvents,
    dailyRecords,
    dailyReviews,
    migrationArchives,
  ] = await Promise.all([
    db.profiles.toArray(),
    db.settings.toArray(),
    db.categories.toArray(),
    db.attributes.toArray(),
    db.habits.toArray(),
    db.habitCompletions.toArray(),
    db.quests.toArray(),
    db.questChecklistItems.toArray(),
    db.questDailyChecklistProgress.toArray(),
    db.questCompletions.toArray(),
    db.questGroups.toArray(),
    db.questGroupItems.toArray(),
    db.questGroupBonusAwards.toArray(),
    db.xpTransactions.toArray(),
    db.attributeTransactions.toArray(),
    db.activityEvents.toArray(),
    db.dailyRecords.toArray(),
    db.dailyReviews.toArray(),
    db.migrationArchives.toArray(),
  ]);

  if (recordExportEvent && settings[0]) {
    await db.activityEvents.put({
      id: generateUuid(),
      type: 'data.exported',
      entityType: 'database',
      entityId: 'ascend_v1_db',
      occurredAt: exportedAt,
      exactTimeKnown: true,
      recordedAt: exportedAt,
      timezone: settings[0].timezone,
      data: {
        habits: habits.length,
        quests: quests.length,
        xpTransactions: xpTransactions.length,
      },
      schemaVersion: EVENT_SCHEMA_VERSION,
    });
  }

  return {
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt,
    appVersion: APP_VERSION,
    payload: {
      profiles,
      settings,
      categories,
      attributes,
      habits,
      habitCompletions,
      quests,
      questChecklistItems,
      questDailyChecklistProgress,
      questCompletions,
      questGroups,
      questGroupItems,
      questGroupBonusAwards,
      xpTransactions,
      attributeTransactions,
      activityEvents,
      dailyRecords,
      dailyReviews,
      migrationArchives,
    },
  };
}

export function triggerJsonDownload(filename: string, payload: unknown): void {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  // Delay revoking so the browser reliably reads the Blob URL
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
