import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  fetchBootstrapSnapshot,
  postHabitCloud,
  postHabitCompleteCloud,
  putHabitCloud,
} from '@/data/cloud/cloudApiClient';
import { setDbForTesting } from '@/data/db/database';
import { createAscendDatabase } from '@/data/db/schema';
import { flushSyncQueue, resolveConflictKeepLocal } from '@/data/sync/offlineSyncEngine';
import { ASCEND_BOOTSTRAP_QUERY_KEY, queryClient } from '@/lib/queryClient';
import { createAscendApiApp } from '@/server/app';
import { resetServerEnvCacheForTesting } from '@/server/env';
import { MemoryCloudDataStore } from './helpers/memoryTxStore';

describe('ASCEND Phase F: Offline Dexie Outbox, Replay Idempotency & 409 Conflict Resolution', () => {
  let dbCounter = 0;

  beforeEach(() => {
    dbCounter++;
    process.env.OWNER_EMAIL = 'owner@ascend.test';
    resetServerEnvCacheForTesting();
    setDbForTesting(createAscendDatabase(`ascend_offline_sync_${Date.now()}_${dbCounter}`));
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('queues offline habit completion durably, updates cached XP optimistically, and replays idempotently once online', async () => {
    const store = new MemoryCloudDataStore();
    const apiApp = createAscendApiApp({
      store,
      resolveSession: async () => ({
        user: { id: 'owner-1', email: 'owner@ascend.test', name: 'Soham' },
        session: { id: 'sess-1', userId: 'owner-1', expiresAt: '2027-12-31T00:00:00.000Z' },
      }),
    });

    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const { signal: _signal, ...safeInit } = init ?? {};
      const req = new Request(new URL(url, 'http://localhost:5174'), safeInit);
      return apiApp.fetch(req);
    });

    // Online bootstrap + habit creation
    const habit = await postHabitCloud({
      name: 'Reading',
      description: 'Read 20 pages',
      categoryId: 'cat-learning',
      trackingType: 'binary',
      targetValue: 1,
      targetUnit: 'check-in',
      frequencyConfig: { type: 'daily' },
      difficulty: 'normal',
      primaryAttributeCode: 'INT',
      startDate: '2027-01-01',
    });

    const initialSnap = await fetchBootstrapSnapshot();
    queryClient.setQueryData(ASCEND_BOOTSTRAP_QUERY_KEY, initialSnap);
    expect(initialSnap.levelProgress.totalXp).toBe(0);

    // Simulate going offline and completing habit
    const onLineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    const offlineResult = await postHabitCompleteCloud({
      habitId: habit.id,
      dayKey: '2027-01-02',
      note: 'Read on flight',
    });
    expect((offlineResult as unknown as { queued?: boolean }).queued).toBe(true);

    const optimisticSnap = queryClient.getQueryData<typeof initialSnap>(ASCEND_BOOTSTRAP_QUERY_KEY);
    expect(optimisticSnap?.levelProgress.totalXp).toBe(20);

    // Reconnect and flush outbox cleanly
    onLineSpy.mockReturnValue(true);
    const flush1 = await flushSyncQueue({ forceRetry: true });
    expect(flush1.syncedCount).toBe(1);
    expect(flush1.remainingCount).toBe(0);

    const syncedSnap = await fetchBootstrapSnapshot();
    expect(syncedSnap.levelProgress.totalXp).toBe(20);
    expect(syncedSnap.habitCompletions).toHaveLength(1);
  });

  it('captures 409 version conflicts cleanly and lets the owner choose Keep My Draft', async () => {
    const store = new MemoryCloudDataStore();
    const apiApp = createAscendApiApp({
      store,
      resolveSession: async () => ({
        user: { id: 'owner-1', email: 'owner@ascend.test', name: 'Soham' },
        session: { id: 'sess-1', userId: 'owner-1', expiresAt: '2027-12-31T00:00:00.000Z' },
      }),
    });

    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const { signal: _signal, ...safeInit } = init ?? {};
      const req = new Request(new URL(url, 'http://localhost:5174'), safeInit);
      return apiApp.fetch(req);
    });

    const habit = await postHabitCloud({
      name: 'Mobility',
      description: 'Stretch routine',
      categoryId: 'cat-physical',
      trackingType: 'binary',
      targetValue: 1,
      targetUnit: 'check-in',
      frequencyConfig: { type: 'daily' },
      difficulty: 'easy',
      primaryAttributeCode: 'VIT',
      startDate: '2027-01-01',
    });

    // Phone updates habit (version 1 -> 2)
    await putHabitCloud(habit.id, {
      name: 'Mobility (Phone)',
      description: 'Phone update',
      categoryId: 'cat-physical',
      trackingType: 'binary',
      targetValue: 1,
      targetUnit: 'check-in',
      frequencyConfig: { type: 'daily' },
      difficulty: 'easy',
      primaryAttributeCode: 'VIT',
      startDate: '2027-01-01',
      expectedVersion: 1,
    });

    // Desktop sends stale expectedVersion: 1 -> throws 409 & records conflict in outbox
    await expect(
      putHabitCloud(habit.id, {
        name: 'Mobility (Desktop Draft)',
        description: 'Desktop update',
        categoryId: 'cat-physical',
        trackingType: 'binary',
        targetValue: 1,
        targetUnit: 'check-in',
        frequencyConfig: { type: 'daily' },
        difficulty: 'normal',
        primaryAttributeCode: 'VIT',
        startDate: '2027-01-01',
        expectedVersion: 1,
      })
    ).rejects.toThrow();

    const db = (await import('@/data/db/database')).getDb();
    const conflicts = await db.syncQueue.where('status').equals('conflict').toArray();
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].conflictServerVersion).toBe(2);

    const resolveRes = await resolveConflictKeepLocal(conflicts[0].actionId);
    expect(resolveRes.syncedCount).toBe(1);

    const snap = await fetchBootstrapSnapshot();
    expect(snap.habits[0].name).toBe('Mobility (Desktop Draft)');
    expect(snap.habits[0].version).toBe(3);
  });
});
