import {
  DEFAULT_TIMEZONE,
  EVENT_SCHEMA_VERSION,
  EXPORT_FORMAT_VERSION,
} from '@/domain/progression/progressionConfig';
import { AscendExportBundleSchema, type AscendExportBundle } from '@/domain/validation/schemas';
import { generateUuid, nowIsoUtc } from '@/lib/utils';
import type { AscendDatabase } from '../db/schema';

export interface ImportPreviewCounts {
  profiles: number;
  categories: number;
  habits: number;
  habitCompletions: number;
  quests: number;
  questCompletions: number;
  questGroups: number;
  xpTransactions: number;
  activityEvents: number;
  dailyRecords: number;
  dailyReviews: number;
}

export interface ParsedImportResult {
  ok: boolean;
  error?: string;
  bundle?: AscendExportBundle;
  counts?: ImportPreviewCounts;
}

/**
 * Validates raw backup JSON against the V1 export schema before any database mutation occurs.
 */
export function parseAndValidateImportJson(rawJsonText: string): ParsedImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch {
    return { ok: false, error: 'File does not contain valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Invalid backup format: expected a JSON object.' };
  }

  const versionCandidate = (parsed as { formatVersion?: unknown }).formatVersion;
  if (versionCandidate !== EXPORT_FORMAT_VERSION) {
    if ((parsed as { version?: unknown }).version === 1 && 'days' in parsed) {
      return {
        ok: false,
        error:
          'This looks like a legacy KHATA v1 backup. Use Settings -> Legacy Migration or import it via localStorage restore rather than V1 full import.',
      };
    }
    return {
      ok: false,
      error: `Unsupported backup format version (${String(versionCandidate ?? 'unknown')}). Expected formatVersion ${EXPORT_FORMAT_VERSION}.`,
    };
  }

  const result = AscendExportBundleSchema.safeParse(parsed);
  if (!result.success) {
    const firstIssues = result.error.issues
      .slice(0, 4)
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join(' | ');
    return {
      ok: false,
      error: `Backup validation failed: ${firstIssues}`,
    };
  }

  const p = result.data.payload;
  return {
    ok: true,
    bundle: result.data,
    counts: {
      profiles: p.profiles.length,
      categories: p.categories.length,
      habits: p.habits.length,
      habitCompletions: p.habitCompletions.length,
      quests: p.quests.length,
      questCompletions: p.questCompletions.length,
      questGroups: p.questGroups.length,
      xpTransactions: p.xpTransactions.length,
      activityEvents: p.activityEvents.length,
      dailyRecords: p.dailyRecords.length,
      dailyReviews: p.dailyReviews.length,
    },
  };
}

export type ImportMode = 'merge' | 'replace';

export interface ImportExecutionResult {
  addedRecords: number;
  skippedExisting: number;
}

/**
 * Applies a validated V1 backup inside one atomic Dexie transaction using either
 * non-destructive ID merge or full local replacement.
 */
export async function applyValidatedImport(
  db: AscendDatabase,
  bundle: AscendExportBundle,
  mode: ImportMode
): Promise<ImportExecutionResult> {
  const p = bundle.payload;
  const now = nowIsoUtc();
  let addedRecords = 0;
  let skippedExisting = 0;

  const allTables = [
    db.profiles,
    db.settings,
    db.categories,
    db.attributes,
    db.habits,
    db.habitCompletions,
    db.quests,
    db.questChecklistItems,
    db.questDailyChecklistProgress,
    db.questCompletions,
    db.questGroups,
    db.questGroupItems,
    db.questGroupBonusAwards,
    db.xpTransactions,
    db.attributeTransactions,
    db.activityEvents,
    db.dailyRecords,
    db.dailyReviews,
    db.migrationArchives,
  ];

  await db.transaction('rw', allTables, async () => {
    if (mode === 'replace') {
      await Promise.all(allTables.map((t) => t.clear()));

      if (p.profiles.length) await db.profiles.bulkPut(p.profiles);
      if (p.settings.length) await db.settings.bulkPut(p.settings);
      if (p.categories.length) await db.categories.bulkPut(p.categories);
      if (p.attributes.length) await db.attributes.bulkPut(p.attributes);
      if (p.habits.length) await db.habits.bulkPut(p.habits);
      if (p.habitCompletions.length) await db.habitCompletions.bulkPut(p.habitCompletions);
      if (p.quests.length) await db.quests.bulkPut(p.quests);
      if (p.questChecklistItems.length) await db.questChecklistItems.bulkPut(p.questChecklistItems);
      if (p.questDailyChecklistProgress.length)
        await db.questDailyChecklistProgress.bulkPut(p.questDailyChecklistProgress);
      if (p.questCompletions.length) await db.questCompletions.bulkPut(p.questCompletions);
      if (p.questGroups.length) await db.questGroups.bulkPut(p.questGroups);
      if (p.questGroupItems.length) await db.questGroupItems.bulkPut(p.questGroupItems);
      if (p.questGroupBonusAwards.length)
        await db.questGroupBonusAwards.bulkPut(p.questGroupBonusAwards);
      if (p.xpTransactions.length) await db.xpTransactions.bulkPut(p.xpTransactions);
      if (p.attributeTransactions.length)
        await db.attributeTransactions.bulkPut(p.attributeTransactions);
      if (p.activityEvents.length)
        await db.activityEvents.bulkPut(
          p.activityEvents as typeof db.activityEvents extends { bulkPut: (x: infer T) => unknown }
            ? T
            : never
        );
      if (p.dailyRecords.length) await db.dailyRecords.bulkPut(p.dailyRecords);
      if (p.dailyReviews.length) await db.dailyReviews.bulkPut(p.dailyReviews);
      if (p.migrationArchives.length) await db.migrationArchives.bulkPut(p.migrationArchives);

      addedRecords =
        p.profiles.length +
        p.settings.length +
        p.categories.length +
        p.attributes.length +
        p.habits.length +
        p.habitCompletions.length +
        p.quests.length +
        p.questChecklistItems.length +
        p.questDailyChecklistProgress.length +
        p.questCompletions.length +
        p.questGroups.length +
        p.questGroupItems.length +
        p.questGroupBonusAwards.length +
        p.xpTransactions.length +
        p.attributeTransactions.length +
        p.activityEvents.length +
        p.dailyRecords.length +
        p.dailyReviews.length +
        p.migrationArchives.length;
    } else {
      // Safe merge: insert only records whose primary ID (or unique key like dayKey/code) does not exist
      const mergeById = async <T extends { id: string }>(
        table: { get: (id: string) => Promise<T | undefined>; add: (item: T) => Promise<string> },
        items: readonly T[]
      ) => {
        for (const item of items) {
          const existing = await table.get(item.id);
          if (existing) {
            skippedExisting++;
          } else {
            await table.add(item);
            addedRecords++;
          }
        }
      };

      const existingProfile = await db.profiles.toCollection().first();
      if (!existingProfile && p.profiles.length > 0) {
        await db.profiles.put(p.profiles[0]);
        addedRecords++;
      } else {
        skippedExisting += p.profiles.length;
      }

      const existingSettings = await db.settings.get('default');
      if (!existingSettings && p.settings.length > 0) {
        await db.settings.put(p.settings[0]);
        addedRecords++;
      } else {
        skippedExisting += p.settings.length;
      }

      await mergeById(db.categories, p.categories);
      for (const attr of p.attributes) {
        const existingAttr = await db.attributes.where('code').equals(attr.code).first();
        if (existingAttr) {
          skippedExisting++;
        } else {
          await db.attributes.add(attr);
          addedRecords++;
        }
      }

      await mergeById(db.habits, p.habits);
      await mergeById(db.habitCompletions, p.habitCompletions);
      await mergeById(db.quests, p.quests);
      await mergeById(db.questChecklistItems, p.questChecklistItems);
      await mergeById(db.questDailyChecklistProgress, p.questDailyChecklistProgress);
      await mergeById(db.questCompletions, p.questCompletions);
      await mergeById(db.questGroups, p.questGroups);
      await mergeById(db.questGroupItems, p.questGroupItems);
      await mergeById(db.questGroupBonusAwards, p.questGroupBonusAwards);
      await mergeById(db.xpTransactions, p.xpTransactions);
      await mergeById(db.attributeTransactions, p.attributeTransactions);
      await mergeById(
        db.activityEvents as unknown as {
          get: (id: string) => Promise<{ id: string } | undefined>;
          add: (item: { id: string }) => Promise<string>;
        },
        p.activityEvents
      );

      for (const rec of p.dailyRecords) {
        const existing = await db.dailyRecords.where('dayKey').equals(rec.dayKey).first();
        if (existing) {
          skippedExisting++;
        } else {
          await db.dailyRecords.add(rec);
          addedRecords++;
        }
      }

      for (const rev of p.dailyReviews) {
        const existing = await db.dailyReviews.where('dayKey').equals(rev.dayKey).first();
        if (existing) {
          skippedExisting++;
        } else {
          await db.dailyReviews.add(rev);
          addedRecords++;
        }
      }

      await mergeById(db.migrationArchives, p.migrationArchives);
    }

    const activeSettings = await db.settings.get('default');
    await db.activityEvents.put({
      id: generateUuid(),
      type: 'data.imported',
      entityType: 'database',
      entityId: 'ascend_v1_db',
      occurredAt: now,
      exactTimeKnown: true,
      recordedAt: now,
      timezone: activeSettings?.timezone ?? DEFAULT_TIMEZONE,
      data: {
        mode,
        addedRecords,
        skippedExisting,
        exportedAt: bundle.exportedAt,
      },
      schemaVersion: EVENT_SCHEMA_VERSION,
    });
  });

  return { addedRecords, skippedExisting };
}
