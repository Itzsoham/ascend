import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import { getDb } from '@/data/db/database';
import type { AscendSnapshot } from '@/data/repositories/ascendClient';
import { computeTotalXpFromLedger, deriveLevelProgress } from '@/domain/progression/progression';
import type {
  DailyRecord,
  HabitCompletionRecord,
  HabitRecord,
  QuestCompletionRecord,
  QuestRecord,
  SyncQueueItemRecord,
  XpTransactionRecord,
} from '@/domain/types';
import {
  ASCEND_BOOTSTRAP_QUERY_KEY,
  invalidateCloudSnapshot,
  queryClient,
} from '@/lib/queryClient';
import { generateUuid, nowIsoUtc } from '@/lib/utils';

export type SyncOverallStatus =
  'synced' | 'pending' | 'syncing' | 'conflict' | 'failed' | 'offline' | 'auth_required';

let activeFlushPromise: Promise<FlushSyncResult> | null = null;

export interface FlushSyncResult {
  syncedCount: number;
  remainingCount: number;
  authRequired: boolean;
  conflictCount: number;
}

export async function cacheCloudSnapshot(snapshot: AscendSnapshot): Promise<void> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') return;
  try {
    const db = getDb();
    await db.cloudCache.put({
      key: 'bootstrap',
      snapshot,
      updatedAt: nowIsoUtc(),
    });
  } catch {
    // Ignore storage quota or test DB close errors cleanly
  }
}

export async function readCachedCloudSnapshot(): Promise<{
  snapshot: AscendSnapshot;
  updatedAt: string;
} | null> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') return null;
  try {
    const db = getDb();
    const row = await db.cloudCache.get('bootstrap');
    return row ? { snapshot: row.snapshot, updatedAt: row.updatedAt } : null;
  } catch {
    return null;
  }
}

function computeNextRetryIso(attemptCount: number): string {
  const backoffMs = Math.min(300_000, 2_000 * 2 ** Math.min(8, attemptCount));
  return new Date(Date.now() + backoffMs).toISOString();
}

export async function markSyncSucceeded(): Promise<void> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') return;
  try {
    const db = getDb();
    await db.syncMeta.put({
      key: 'state',
      lastSyncedAt: nowIsoUtc(),
      authRequired: false,
      lastFlushError: null,
    });
  } catch {
    // Ignore safely
  }
}

/**
 * Updates cached React Query & Dexie snapshot optimistically when a supported mutation
 * is queued offline, giving immediate UI feedback until server confirmation returns.
 */
export function applyOptimisticOfflinePatch(
  method: SyncQueueItemRecord['method'],
  endpoint: string,
  payload: Record<string, unknown>,
  actionId: string
): Record<string, unknown> {
  const current = queryClient.getQueryData<AscendSnapshot>(ASCEND_BOOTSTRAP_QUERY_KEY);
  const now = nowIsoUtc();

  if (!current) {
    return { queued: true, offline: true, actionId };
  }

  let next = current;
  let syntheticReturn: Record<string, unknown> = { queued: true, offline: true, actionId };

  // Optimistic habit completion
  const habitCompleteMatch = endpoint.match(/^\/api\/habits\/([^/]+)\/complete$/);
  if (method === 'POST' && habitCompleteMatch) {
    const habitId = decodeURIComponent(habitCompleteMatch[1]);
    const habit = current.habits.find((h) => h.id === habitId);
    if (habit) {
      const dayKey = (payload.dayKey as string) || current.currentDayKey;
      const completionId = generateUuid();
      const xpTxId = generateUuid();
      const completion: HabitCompletionRecord = {
        id: completionId,
        habitId: habit.id,
        habitNameSnapshot: habit.name,
        categoryIdSnapshot: habit.categoryId,
        primaryAttributeSnapshot: habit.primaryAttributeCode,
        secondaryAttributeSnapshot: habit.secondaryAttributeCode,
        xpAwardedSnapshot: habit.xpReward,
        occurredAt: (payload.occurredAt as string) || now,
        exactTimeKnown: true,
        recordedAt: now,
        ascensionDayKey: dayKey,
        timezone: current.settings.timezone,
        value: typeof payload.value === 'number' ? payload.value : habit.targetValue,
        unitSnapshot: habit.targetUnit,
        note: typeof payload.note === 'string' ? payload.note : '',
        status: 'valid',
        reversedByEventId: null,
        xpTransactionId: xpTxId,
        legacyMetadata: { offlinePending: true, actionId },
      };
      const xpTx: XpTransactionRecord = {
        id: xpTxId,
        amount: habit.xpReward,
        reason: `Completed habit (queued): ${habit.name}`,
        sourceType: 'habit_completion',
        sourceId: completionId,
        occurredAt: now,
        exactTimeKnown: true,
        recordedAt: now,
        ascensionDayKey: dayKey,
        reversalOfTransactionId: null,
        isReversal: false,
      };
      const updatedXpTxs = [...current.xpTransactions, xpTx];
      const nextTotalXp = computeTotalXpFromLedger(updatedXpTxs);
      const nextLevelProgress = deriveLevelProgress(nextTotalXp);

      const dailyIdx = current.dailyRecords.findIndex((d) => d.dayKey === dayKey);
      const nextDaily: DailyRecord[] = [...current.dailyRecords];
      if (dailyIdx === -1) {
        nextDaily.push({
          id: `day-${dayKey}`,
          dayKey,
          timezone: current.settings.timezone,
          qualifiesForStreak: true,
          xpEarned: habit.xpReward,
          completedHabitCount: 1,
          completedQuestCount: 0,
          isRestDay: false,
          reflection: '',
          legacyMetadata: null,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        const d = nextDaily[dailyIdx];
        nextDaily[dailyIdx] = {
          ...d,
          qualifiesForStreak: true,
          xpEarned: d.xpEarned + habit.xpReward,
          completedHabitCount: d.completedHabitCount + 1,
          updatedAt: now,
        };
      }

      next = {
        ...current,
        habitCompletions: [...current.habitCompletions, completion],
        xpTransactions: updatedXpTxs,
        dailyRecords: nextDaily,
        levelProgress: nextLevelProgress,
      };
      syntheticReturn = {
        completion,
        progression: {
          xpDelta: habit.xpReward,
          leveledUp: nextLevelProgress.level > current.levelProgress.level,
          rankedUp:
            nextLevelProgress.rank !== current.levelProgress.rank &&
            nextLevelProgress.level > current.levelProgress.level,
          newLevel: nextLevelProgress.level,
          newRank: nextLevelProgress.rank,
          previousLevel: current.levelProgress.level,
          previousRank: current.levelProgress.rank,
          levelDecreased: false,
          rankDecreased: false,
        },
        queued: true,
      };
    }
  } else if (method === 'POST' && endpoint === '/api/habits') {
    const habitId = (payload.id as string) || generateUuid();
    payload.id = habitId;
    const habit: HabitRecord = {
      id: habitId,
      name: String(payload.name ?? 'Offline Habit'),
      description: String(payload.description ?? ''),
      categoryId: String(payload.categoryId ?? 'cat-routine'),
      trackingType: (payload.trackingType as HabitRecord['trackingType']) ?? 'binary',
      targetValue: Number(payload.targetValue ?? 1),
      targetUnit: String(payload.targetUnit ?? 'check-in'),
      frequencyConfig: (payload.frequencyConfig as HabitRecord['frequencyConfig']) ?? {
        type: 'daily',
      },
      difficulty: (payload.difficulty as HabitRecord['difficulty']) ?? 'normal',
      xpReward: 20,
      primaryAttributeCode:
        (payload.primaryAttributeCode as HabitRecord['primaryAttributeCode']) ?? 'DIS',
      secondaryAttributeCode:
        (payload.secondaryAttributeCode as HabitRecord['secondaryAttributeCode']) ?? null,
      status: 'active',
      startDate: String(payload.startDate ?? current.currentDayKey),
      endDate: (payload.endDate as string | null) ?? null,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    next = { ...current, habits: [...current.habits, habit] };
    syntheticReturn = { habit, queued: true };
  } else if (method === 'POST' && endpoint === '/api/quests') {
    const questId = (payload.id as string) || generateUuid();
    payload.id = questId;
    const quest: QuestRecord = {
      id: questId,
      title: String(payload.title ?? 'Offline Quest'),
      description: String(payload.description ?? ''),
      type: (payload.type as QuestRecord['type']) ?? 'goal',
      categoryId: String(payload.categoryId ?? 'cat-learning'),
      difficulty: (payload.difficulty as QuestRecord['difficulty']) ?? 'normal',
      xpReward: 20,
      primaryAttributeCode:
        (payload.primaryAttributeCode as QuestRecord['primaryAttributeCode']) ?? 'INT',
      secondaryAttributeCode:
        (payload.secondaryAttributeCode as QuestRecord['secondaryAttributeCode']) ?? null,
      dueDate: (payload.dueDate as string | null) ?? null,
      recurrenceConfig: payload.type === 'daily' ? { frequency: 'daily' } : null,
      attachmentMeta: null,
      status: 'active',
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    next = { ...current, quests: [...current.quests, quest] };
    syntheticReturn = { quest, queued: true };
  } else {
    const questCompleteMatch = endpoint.match(/^\/api\/quests\/([^/]+)\/complete$/);
    if (method === 'POST' && questCompleteMatch) {
      const questId = decodeURIComponent(questCompleteMatch[1]);
      const quest = current.quests.find((q) => q.id === questId);
      if (quest) {
        const dayKey = (payload.dayKey as string) || current.currentDayKey;
        const completionId = generateUuid();
        const xpTxId = generateUuid();
        const completion: QuestCompletionRecord = {
          id: completionId,
          questId: quest.id,
          questTitleSnapshot: quest.title,
          questTypeSnapshot: quest.type,
          categoryIdSnapshot: quest.categoryId,
          primaryAttributeSnapshot: quest.primaryAttributeCode,
          secondaryAttributeSnapshot: quest.secondaryAttributeCode,
          xpAwardedSnapshot: quest.xpReward,
          occurredAt: (payload.occurredAt as string) || now,
          exactTimeKnown: true,
          recordedAt: now,
          ascensionDayKey: dayKey,
          timezone: current.settings.timezone,
          note: typeof payload.note === 'string' ? payload.note : '',
          checklistSnapshot: [],
          status: 'valid',
          reversedByEventId: null,
          xpTransactionId: xpTxId,
        };
        const updatedXpTxs = [
          ...current.xpTransactions,
          {
            id: xpTxId,
            amount: quest.xpReward,
            reason: `Completed quest (queued): ${quest.title}`,
            sourceType: 'quest_completion' as const,
            sourceId: completionId,
            occurredAt: now,
            exactTimeKnown: true,
            recordedAt: now,
            ascensionDayKey: dayKey,
            reversalOfTransactionId: null,
            isReversal: false,
          },
        ];
        const nextLevelProgress = deriveLevelProgress(computeTotalXpFromLedger(updatedXpTxs));
        next = {
          ...current,
          quests:
            quest.type === 'goal'
              ? current.quests.map((q) => (q.id === quest.id ? { ...q, status: 'completed' } : q))
              : current.quests,
          questCompletions: [...current.questCompletions, completion],
          xpTransactions: updatedXpTxs,
          levelProgress: nextLevelProgress,
        };
        syntheticReturn = {
          completion,
          groupBonusesAwarded: [],
          progression: {
            xpDelta: quest.xpReward,
            leveledUp: nextLevelProgress.level > current.levelProgress.level,
            rankedUp: false,
            newLevel: nextLevelProgress.level,
            newRank: nextLevelProgress.rank,
            previousLevel: current.levelProgress.level,
            previousRank: current.levelProgress.rank,
            levelDecreased: false,
            rankDecreased: false,
          },
          queued: true,
        };
      }
    }
  }

  if (next !== current) {
    queryClient.setQueryData(ASCEND_BOOTSTRAP_QUERY_KEY, next);
    void cacheCloudSnapshot(next);
  }

  return syntheticReturn;
}

export async function enqueueOfflineAction(input: {
  actionId: string;
  operation: string;
  method: SyncQueueItemRecord['method'];
  endpoint: string;
  payload: Record<string, unknown>;
  entityType?: string;
  entityId?: string;
  expectedVersion?: number;
  status?: SyncQueueItemRecord['status'];
  lastError?: string | null;
  conflictServerRecord?: Record<string, unknown> | null;
  conflictServerVersion?: number | null;
}): Promise<SyncQueueItemRecord> {
  const now = nowIsoUtc();
  const item: SyncQueueItemRecord = {
    actionId: input.actionId,
    operation: input.operation,
    method: input.method,
    endpoint: input.endpoint,
    payload: input.payload,
    entityType: input.entityType,
    entityId: input.entityId,
    expectedVersion: input.expectedVersion,
    status: input.status ?? 'pending',
    attemptCount: input.status === 'conflict' ? 1 : 0,
    nextRetryAt: null,
    lastError: input.lastError ?? null,
    conflictServerRecord: input.conflictServerRecord ?? null,
    conflictServerVersion: input.conflictServerVersion ?? null,
    createdAt: now,
    updatedAt: now,
  };

  if (typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined') {
    const db = getDb();
    await db.syncQueue.put(item);
  }
  return item;
}

/**
 * Replays queued offline actions against the API in chronological FIFO order using `actionId`
 * for strict server-side idempotency and handling auth expiry, 409 conflicts, and transient errors.
 */
export async function flushSyncQueue(options?: { forceRetry?: boolean }): Promise<FlushSyncResult> {
  if (activeFlushPromise) {
    return activeFlushPromise;
  }

  activeFlushPromise = (async (): Promise<FlushSyncResult> => {
    if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
      return { syncedCount: 0, remainingCount: 0, authRequired: false, conflictCount: 0 };
    }

    const db = getDb();
    const queue = await db.syncQueue.orderBy('createdAt').toArray();
    if (queue.length === 0) {
      return { syncedCount: 0, remainingCount: 0, authRequired: false, conflictCount: 0 };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return {
        syncedCount: 0,
        remainingCount: queue.length,
        authRequired: false,
        conflictCount: queue.filter((q) => q.status === 'conflict').length,
      };
    }

    let syncedCount = 0;
    let authRequired = false;
    const nowIso = nowIsoUtc();

    for (const item of queue) {
      if (item.status === 'conflict') continue;
      if (
        !options?.forceRetry &&
        item.status === 'failed' &&
        item.nextRetryAt &&
        item.nextRetryAt > nowIso
      ) {
        continue;
      }

      await db.syncQueue.update(item.actionId, {
        status: 'syncing',
        updatedAt: nowIsoUtc(),
      });

      try {
        const res = await fetch(item.endpoint, {
          method: item.method,
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Action-Id': item.actionId,
          },
          body: JSON.stringify({ ...item.payload, actionId: item.actionId }),
        });

        const text = await res.text();
        let parsed: Record<string, unknown> = {};
        if (text) {
          try {
            parsed = JSON.parse(text) as Record<string, unknown>;
          } catch {
            parsed = { error: text };
          }
        }

        if (res.ok) {
          await db.syncQueue.delete(item.actionId);
          syncedCount++;
          continue;
        }

        if (res.status === 401) {
          authRequired = true;
          await db.syncQueue.update(item.actionId, {
            status: 'pending',
            lastError: 'Session expired. Sign in to resume syncing.',
            updatedAt: nowIsoUtc(),
          });
          await db.syncMeta.put({
            key: 'state',
            lastSyncedAt: (await db.syncMeta.get('state'))?.lastSyncedAt ?? null,
            authRequired: true,
            lastFlushError: 'Authentication required to finish syncing.',
          });
          break;
        }

        if (res.status === 409) {
          const details = (parsed.details ?? {}) as Record<string, unknown>;
          await db.syncQueue.update(item.actionId, {
            status: 'conflict',
            lastError:
              typeof parsed.error === 'string'
                ? parsed.error
                : 'Version conflict with newer cloud changes.',
            conflictServerRecord: (details.serverRecord as Record<string, unknown>) ?? null,
            conflictServerVersion:
              typeof details.serverVersion === 'number' ? details.serverVersion : null,
            updatedAt: nowIsoUtc(),
          });
          continue;
        }

        // Permanent 4xx error — surface cleanly without infinite retry loop
        if (res.status >= 400 && res.status < 500) {
          await db.syncQueue.update(item.actionId, {
            status: 'failed',
            attemptCount: item.attemptCount + 1,
            nextRetryAt: null,
            lastError:
              typeof parsed.error === 'string'
                ? parsed.error
                : `Rejected by server (${res.status}).`,
            updatedAt: nowIsoUtc(),
          });
          continue;
        }

        // Transient 5xx — apply exponential backoff
        const attempts = item.attemptCount + 1;
        await db.syncQueue.update(item.actionId, {
          status: 'failed',
          attemptCount: attempts,
          nextRetryAt: computeNextRetryIso(attempts),
          lastError:
            typeof parsed.error === 'string' ? parsed.error : `Server error (${res.status}).`,
          updatedAt: nowIsoUtc(),
        });
        break;
      } catch (networkErr) {
        const attempts = item.attemptCount + 1;
        await db.syncQueue.update(item.actionId, {
          status: 'failed',
          attemptCount: attempts,
          nextRetryAt: computeNextRetryIso(attempts),
          lastError: networkErr instanceof Error ? networkErr.message : 'Network unreachable.',
          updatedAt: nowIsoUtc(),
        });
        break;
      }
    }

    const remaining = await db.syncQueue.toArray();
    const conflictCount = remaining.filter((q) => q.status === 'conflict').length;

    if (syncedCount > 0) {
      await markSyncSucceeded();
      await invalidateCloudSnapshot();
    }

    return {
      syncedCount,
      remainingCount: remaining.length,
      authRequired,
      conflictCount,
    };
  })().finally(() => {
    activeFlushPromise = null;
  });

  return activeFlushPromise;
}

export async function resolveConflictKeepLocal(actionId: string): Promise<FlushSyncResult> {
  const db = getDb();
  const item = await db.syncQueue.get(actionId);
  if (!item) {
    return flushSyncQueue({ forceRetry: true });
  }

  const nextPayload = { ...item.payload };
  if (typeof item.conflictServerVersion === 'number') {
    if (
      'expectedVersion' in nextPayload ||
      item.endpoint.includes('/habits/') ||
      item.endpoint.includes('/quests/')
    ) {
      nextPayload.expectedVersion = item.conflictServerVersion;
    }
    if ('expectedProfileVersion' in nextPayload) {
      nextPayload.expectedProfileVersion = item.conflictServerVersion;
    }
    if ('expectedSettingsVersion' in nextPayload) {
      nextPayload.expectedSettingsVersion = item.conflictServerVersion;
    }
  }

  await db.syncQueue.put({
    ...item,
    actionId: generateUuid(), // new actionId for retry after conflict resolution
    payload: nextPayload,
    expectedVersion: item.conflictServerVersion ?? item.expectedVersion,
    status: 'pending',
    nextRetryAt: null,
    lastError: null,
    updatedAt: nowIsoUtc(),
  });
  await db.syncQueue.delete(actionId);

  return flushSyncQueue({ forceRetry: true });
}

export async function resolveConflictAcceptCloud(actionId: string): Promise<void> {
  const db = getDb();
  await db.syncQueue.delete(actionId);
  await invalidateCloudSnapshot();
}

export async function discardFailedSyncItem(actionId: string): Promise<void> {
  const db = getDb();
  await db.syncQueue.delete(actionId);
  await invalidateCloudSnapshot();
}

export function useSyncStatus() {
  const [online, setOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      void flushSyncQueue({ forceRetry: true });
    };
    const onOffline = () => setOnline(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void flushSyncQueue();
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);

    const interval = window.setInterval(() => {
      if (navigator.onLine) {
        void flushSyncQueue();
      }
    }, 30_000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
    };
  }, []);

  const state = useLiveQuery(async () => {
    if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
      return { queueItems: [] as SyncQueueItemRecord[], meta: undefined };
    }
    const db = getDb();
    const [queueItems, meta] = await Promise.all([
      db.syncQueue.orderBy('createdAt').toArray(),
      db.syncMeta.get('state'),
    ]);
    return { queueItems, meta };
  }, []);

  const queueItems = state?.queueItems ?? [];
  const meta = state?.meta;

  const conflictItems = queueItems.filter((q) => q.status === 'conflict');
  const failedItems = queueItems.filter((q) => q.status === 'failed');
  const syncingCount = queueItems.filter((q) => q.status === 'syncing').length;

  let status: SyncOverallStatus = 'synced';
  if (meta?.authRequired) {
    status = 'auth_required';
  } else if (conflictItems.length > 0) {
    status = 'conflict';
  } else if (syncingCount > 0) {
    status = 'syncing';
  } else if (!online) {
    status = 'offline';
  } else if (failedItems.length > 0) {
    status = 'failed';
  } else if (queueItems.length > 0) {
    status = 'pending';
  }

  return {
    online,
    status,
    queueItems,
    pendingCount: queueItems.length,
    conflictItems,
    failedItems,
    lastSyncedAt: meta?.lastSyncedAt ?? null,
    lastFlushError: meta?.lastFlushError ?? null,
  };
}
