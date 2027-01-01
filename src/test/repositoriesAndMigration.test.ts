import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  LEGACY_STORAGE_KEY,
  migrateLegacyKhataData,
} from '@/data/db/migrations/legacyKhataMigration';
import { createAscendDatabase, type AscendDatabase } from '@/data/db/schema';
import { initializeJourneyProfile } from '@/data/db/seed';
import { buildExportBundle } from '@/data/export/exportService';
import { applyValidatedImport, parseAndValidateImportJson } from '@/data/import/importService';
import {
  completeHabit,
  createHabit,
  reverseHabitCompletion,
  updateHabit,
} from '@/data/repositories/habitRepository';
import { updateProfileAndSettings } from '@/data/repositories/profileSettingsRepository';
import {
  completeQuest,
  createQuest,
  createQuestGroup,
  reverseQuestCompletion,
  toggleQuestChecklistItem,
} from '@/data/repositories/questRepository';

let dbSeq = 0;

async function createTestDb(): Promise<AscendDatabase> {
  dbSeq++;
  const db = createAscendDatabase(`ascend_test_${Date.now()}_${dbSeq}`);
  await initializeJourneyProfile(db, {
    displayName: 'Test Runner',
    timezone: 'Asia/Kolkata',
    dayBoundaryTime: '04:00',
    theme: 'dark',
  });
  return db;
}

describe('Repositories, Atomic Transactions, Reversals, Export/Import, and Migrations', () => {
  let db: AscendDatabase;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it('prevents duplicate habit completion, validates duration targets, and reverses atomically', async () => {
    const habit = await createHabit(db, {
      name: 'Morning Run',
      description: 'Steady aerobic pace',
      categoryId: 'cat-physical',
      trackingType: 'duration',
      targetValue: 25,
      targetUnit: 'min',
      frequencyConfig: { type: 'daily' },
      difficulty: 'normal', // 20 XP
      primaryAttributeCode: 'STR',
      secondaryAttributeCode: 'VIT',
      startDate: '2027-01-01',
    });

    // Reject value below target
    await expect(
      completeHabit(db, { habitId: habit.id, dayKey: '2027-01-01', value: 10 })
    ).rejects.toThrow(/below the target/i);

    // Valid completion creates completion + XP tx + attr txs + dailyRecord + events atomically
    const res = await completeHabit(db, {
      habitId: habit.id,
      dayKey: '2027-01-01',
      value: 30,
    });

    expect(res.progression.xpDelta).toBe(20);
    expect(await db.xpTransactions.count()).toBe(1);
    expect(await db.attributeTransactions.count()).toBe(2); // STR (+20), VIT (+10)
    const daily1 = await db.dailyRecords.where('dayKey').equals('2027-01-01').first();
    expect(daily1?.qualifiesForStreak).toBe(true);
    expect(daily1?.xpEarned).toBe(20);

    // Duplicate completion on same day is prevented
    await expect(
      completeHabit(db, { habitId: habit.id, dayKey: '2027-01-01', value: 25 })
    ).rejects.toThrow(/already completed/i);

    // Editing habit definition does NOT rewrite past completions
    await updateHabit(db, habit.id, {
      name: 'Renamed Trail Run',
      description: 'Updated description',
      categoryId: 'cat-physical',
      trackingType: 'duration',
      targetValue: 40,
      targetUnit: 'min',
      frequencyConfig: { type: 'daily' },
      difficulty: 'hard',
      primaryAttributeCode: 'STR',
      secondaryAttributeCode: null,
      startDate: '2027-01-01',
    });

    const preservedComp = await db.habitCompletions.get(res.completion.id);
    expect(preservedComp?.habitNameSnapshot).toBe('Morning Run');
    expect(preservedComp?.xpAwardedSnapshot).toBe(20);

    // Reverse completion -> preserves original completion, creates compensating negative XP, updates dailyRecord
    const rev = await reverseHabitCompletion(db, res.completion.id, 'Logged wrong day');
    expect(rev.reversedAmount).toBe(20);

    const afterRevComp = await db.habitCompletions.get(res.completion.id);
    expect(afterRevComp?.status).toBe('reversed');
    expect(afterRevComp?.reversedByEventId).toBeTruthy();

    const allXpTxs = await db.xpTransactions.toArray();
    expect(allXpTxs.length).toBe(2);
    expect(allXpTxs.reduce((s, t) => s + t.amount, 0)).toBe(0);

    const dailyAfterRev = await db.dailyRecords.where('dayKey').equals('2027-01-01').first();
    expect(dailyAfterRev?.qualifiesForStreak).toBe(false);
    expect(dailyAfterRev?.xpEarned).toBe(0);

    // Prevent duplicate reversal
    await expect(reverseHabitCompletion(db, res.completion.id)).rejects.toThrow(
      /already been reversed/i
    );
  });

  it('enforces quest checklists, awards group bonus once per occurrence, and reverses bonus on member reversal', async () => {
    const q1 = await createQuest(db, {
      title: 'Make Bed & Hydrate',
      description: '',
      type: 'daily',
      categoryId: 'cat-routine',
      difficulty: 'easy', // 10 XP
      primaryAttributeCode: 'DIS',
      secondaryAttributeCode: null,
      checklistItems: [{ title: 'Drink 500ml water', isRequired: true }],
    });

    const q2 = await createQuest(db, {
      title: 'Plan Top 3 Tasks',
      description: '',
      type: 'daily',
      categoryId: 'cat-routine',
      difficulty: 'normal', // 20 XP
      primaryAttributeCode: 'WIS',
      secondaryAttributeCode: null,
      checklistItems: [],
    });

    const group = await createQuestGroup(db, {
      title: 'Morning Protocol',
      description: '',
      categoryId: 'cat-routine',
      bonusXp: 15,
      questIds: [q1.id, q2.id],
    });

    // Required checklist item blocks completion until checked
    await expect(completeQuest(db, { questId: q1.id, dayKey: '2027-01-01' })).rejects.toThrow(
      /required checklist/i
    );

    const q1Items = await db.questChecklistItems.where('questId').equals(q1.id).toArray();
    await toggleQuestChecklistItem(db, q1.id, q1Items[0].id, '2027-01-01');

    const c1 = await completeQuest(db, { questId: q1.id, dayKey: '2027-01-01' });
    expect(c1.groupBonusesAwarded).toHaveLength(0);

    const c2 = await completeQuest(db, { questId: q2.id, dayKey: '2027-01-01' });
    expect(c2.groupBonusesAwarded).toHaveLength(1);
    expect(c2.groupBonusesAwarded[0].bonusXp).toBe(15);

    const totalXpAfterGroup = (await db.xpTransactions.toArray()).reduce((s, t) => s + t.amount, 0);
    expect(totalXpAfterGroup).toBe(10 + 20 + 15);

    // Group bonus record exists once
    const awards = await db.questGroupBonusAwards.where('groupId').equals(group.id).toArray();
    expect(awards.filter((a) => a.status === 'valid')).toHaveLength(1);

    // Reversing q2 must also reverse the group bonus so bonus cannot be farmed
    await reverseQuestCompletion(db, c2.completion.id);
    const totalXpAfterRev = (await db.xpTransactions.toArray()).reduce((s, t) => s + t.amount, 0);
    expect(totalXpAfterRev).toBe(10); // only q1 remains

    // Re-completing q2 awards the group bonus again (still only 1 valid award for occurrence)
    await completeQuest(db, { questId: q2.id, dayKey: '2027-01-01' });
    const awardsAfterRecomplete = await db.questGroupBonusAwards
      .where('groupId')
      .equals(group.id)
      .toArray();
    expect(awardsAfterRecomplete.filter((a) => a.status === 'valid')).toHaveLength(1);
    const totalXpFinal = (await db.xpTransactions.toArray()).reduce((s, t) => s + t.amount, 0);
    expect(totalXpFinal).toBe(45);
  });

  it('preserves historical day keys when day boundary changes', async () => {
    const habit = await createHabit(db, {
      name: 'Read 10 pages',
      description: '',
      categoryId: 'cat-learning',
      trackingType: 'binary',
      targetValue: 1,
      targetUnit: 'check-in',
      frequencyConfig: { type: 'daily' },
      difficulty: 'easy',
      primaryAttributeCode: 'INT',
      secondaryAttributeCode: null,
      startDate: '2027-01-01',
    });

    // At 02:30 IST on 2027-01-02 (21:00Z on 2027-01-01), with 04:00 boundary -> 2027-01-01
    const comp = await completeHabit(db, {
      habitId: habit.id,
      occurredAt: '2027-01-01T21:00:00.000Z',
    });
    expect(comp.completion.ascensionDayKey).toBe('2027-01-01');

    // Change day boundary to 00:00
    await updateProfileAndSettings(db, {
      displayName: 'Test Runner',
      timezone: 'Asia/Kolkata',
      dayBoundaryTime: '00:00',
      qualifyingDayRule: 'at_least_one_completion',
      qualifyingMinXp: 20,
      theme: 'dark',
      soundEnabled: false,
    });

    // Historical day key must NOT be silently rewritten
    const stored = await db.habitCompletions.get(comp.completion.id);
    expect(stored?.ascensionDayKey).toBe('2027-01-01');
  });

  it('round-trips export/import and rejects invalid import payloads without altering DB', async () => {
    const habit = await createHabit(db, {
      name: 'Pushups',
      description: '',
      categoryId: 'cat-physical',
      trackingType: 'count',
      targetValue: 20,
      targetUnit: 'reps',
      frequencyConfig: { type: 'daily' },
      difficulty: 'easy',
      primaryAttributeCode: 'STR',
      secondaryAttributeCode: null,
      startDate: '2027-01-01',
    });
    await completeHabit(db, { habitId: habit.id, dayKey: '2027-01-01', value: 25 });

    const bundle = await buildExportBundle(db, false);
    const json = JSON.stringify(bundle);

    // Reject unsupported version
    const invalidVersion = parseAndValidateImportJson(
      JSON.stringify({ ...bundle, formatVersion: 99 })
    );
    expect(invalidVersion.ok).toBe(false);
    expect(invalidVersion.error).toMatch(/unsupported backup format version/i);

    // Reject corrupt payload shape
    const corruptPayload = parseAndValidateImportJson(
      JSON.stringify({ ...bundle, payload: { profiles: 'not-an-array' } })
    );
    expect(corruptPayload.ok).toBe(false);

    // Import into clean database
    const parsed = parseAndValidateImportJson(json);
    expect(parsed.ok).toBe(true);
    expect(parsed.counts?.habits).toBe(1);
    expect(parsed.counts?.habitCompletions).toBe(1);

    dbSeq++;
    const cleanDb = createAscendDatabase(`ascend_import_target_${Date.now()}_${dbSeq}`);
    await applyValidatedImport(cleanDb, parsed.bundle!, 'replace');

    expect(await cleanDb.habits.count()).toBe(1);
    expect(await cleanDb.habitCompletions.count()).toBe(1);
    expect((await cleanDb.xpTransactions.toArray())[0].amount).toBe(10);
  });

  it('migrates legacy ascend_khata_v1 idempotently without fabricating clock times', async () => {
    const legacyPayload = {
      version: 1,
      config: {
        wakeMax: '07:00',
        napMax: 30,
        runMin: 25,
        studyBaseMin: 90,
        restDays: [0],
      },
      days: {
        '2026-12-28': {
          date: '2026-12-28',
          wake: '06:45',
          nap: 20,
          run: 30,
          study: 95,
          isRest: false,
          targetsSnapshot: { wakeMax: '07:00', napMax: 30, runMin: 25, studyMin: 90 },
        },
        '2026-12-29': {
          date: '2026-12-29',
          wake: '',
          nap: null,
          run: null,
          study: null,
          isRest: true,
        },
      },
    };

    const fakeStorage = {
      getItem: (key: string) => (key === LEGACY_STORAGE_KEY ? JSON.stringify(legacyPayload) : null),
    };

    const firstRun = await migrateLegacyKhataData(db, fakeStorage, 'Asia/Kolkata');
    expect(firstRun.status).toBe('migrated');
    expect(firstRun.migratedHabits).toBe(3); // sleep, run, study
    expect(firstRun.migratedCompletions).toBe(3);
    expect(firstRun.migratedDailyRecords).toBe(2);
    expect(firstRun.earliestDate).toBe('2026-12-28');

    const migratedCompletions = await db.habitCompletions.toArray();
    for (const c of migratedCompletions) {
      expect(c.occurredAt).toBeNull();
      expect(c.exactTimeKnown).toBe(false);
      expect(c.ascensionDayKey).toBe('2026-12-28');
    }

    const restDay = await db.dailyRecords.where('dayKey').equals('2026-12-29').first();
    expect(restDay?.isRestDay).toBe(true);
    expect(restDay?.qualifiesForStreak).toBe(false);

    // Second run must be strictly idempotent (0 duplicates)
    const secondRun = await migrateLegacyKhataData(db, fakeStorage, 'Asia/Kolkata');
    expect(secondRun.status).toBe('already_migrated');
    expect(await db.habitCompletions.count()).toBe(3);
    expect(await db.xpTransactions.count()).toBe(3);
  });

  it('upgrades a Dexie version 1 database to version 2 while preserving existing data', async () => {
    const upgradeDbName = `ascend_upgrade_${Date.now()}`;
    const v1Db = new Dexie(upgradeDbName);
    v1Db.version(1).stores({
      profiles: 'id, updatedAt',
      settings: 'id, updatedAt',
      categories: 'id, status, sortOrder, isDefault',
      attributes: 'id, &code',
      habits: 'id, categoryId, status, primaryAttributeCode, startDate, updatedAt',
      habitCompletions:
        'id, habitId, ascensionDayKey, status, occurredAt, recordedAt, xpTransactionId, [habitId+ascensionDayKey]',
      quests: 'id, type, categoryId, status, dueDate, primaryAttributeCode, updatedAt',
      questChecklistItems: 'id, questId, sortOrder',
      questCompletions:
        'id, questId, ascensionDayKey, status, occurredAt, recordedAt, xpTransactionId, [questId+ascensionDayKey]',
      questGroups: 'id, categoryId, status, updatedAt',
      questGroupItems: 'id, groupId, questId, sortOrder',
      xpTransactions:
        'id, sourceType, sourceId, occurredAt, recordedAt, ascensionDayKey, reversalOfTransactionId, isReversal',
      activityEvents: 'id, type, entityType, entityId, occurredAt, recordedAt, ascensionDayKey',
      dailyRecords: 'id, &dayKey, qualifiesForStreak, isRestDay, updatedAt',
      dailyReviews: 'id, &dayKey, updatedAt',
    });

    await v1Db.open();
    await v1Db.table('settings').put({
      id: 'default',
      timezone: 'Asia/Kolkata',
      dayBoundaryTime: '04:00',
      qualifyingDayRule: 'at_least_one_completion',
      theme: 'dark',
      soundEnabled: false,
    });
    await v1Db.table('habits').put({
      id: 'v1-habit',
      name: 'Legacy V1 Habit',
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
    });
    v1Db.close();

    const upgradedDb = createAscendDatabase(upgradeDbName);
    await upgradedDb.open();
    const migratedSettings = await upgradedDb.settings.get('default');
    const preservedHabit = await upgradedDb.habits.get('v1-habit');

    expect(migratedSettings?.qualifyingMinXp).toBe(20);
    expect(preservedHabit?.name).toBe('Legacy V1 Habit');
    upgradedDb.close();
  });
});
