import type { AscendSnapshot } from '@/data/repositories/ascendClient';
import {
  applyOptimisticOfflinePatch,
  cacheCloudSnapshot,
  enqueueOfflineAction,
  flushSyncQueue,
  markSyncSucceeded,
  readCachedCloudSnapshot,
} from '@/data/sync/offlineSyncEngine';
import type {
  CompleteHabitParams,
  CompleteHabitResult,
  CreateHabitInput,
  ReversalResult,
} from '@/data/repositories/habitRepository';
import type {
  SaveDailyReviewInput,
  SettingsUpdateOutcome,
  UpdateProfileSettingsInput,
} from '@/data/repositories/profileSettingsRepository';
import type {
  CompleteQuestParams,
  CompleteQuestResult,
  CreateQuestGroupInput,
  CreateQuestInput,
} from '@/data/repositories/questRepository';
import type {
  CategoryRecord,
  DailyRecord,
  DailyReviewRecord,
  EntityStatus,
  HabitRecord,
  QuestGroupRecord,
  QuestRecord,
  QuestStatus,
} from '@/domain/types';
import type { AscendExportBundle } from '@/domain/validation/schemas';
import { invalidateCloudSnapshot } from '@/lib/queryClient';
import { generateUuid } from '@/lib/utils';

export interface ApiHealthResponse {
  ok: boolean;
  service: string;
  database: {
    ok: boolean;
    configured: boolean;
    status: 'connected' | 'not_configured' | 'error';
    latencyMs?: number;
    error?: string;
  };
  timestamp: string;
}

export class CloudApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.name = 'CloudApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: Record<string, unknown>;
    actionId?: string;
    skipInvalidate?: boolean;
    queueable?: boolean;
  } = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const mutationMethod = method === 'GET' ? null : method;
  const actionId = mutationMethod ? (options.actionId ?? generateUuid()) : undefined;
  const shouldQueue = mutationMethod !== null && options.queueable !== false;

  const enqueueAndPatch = async (extra?: {
    status?: 'pending' | 'conflict';
    lastError?: string | null;
    conflictServerRecord?: Record<string, unknown> | null;
    conflictServerVersion?: number | null;
  }) => {
    if (!mutationMethod || !actionId) {
      throw new Error('Cannot queue a read-only GET request.');
    }
    const payload = { ...(options.body ?? {}) };
    const synthetic = applyOptimisticOfflinePatch(mutationMethod, path, payload, actionId);
    await enqueueOfflineAction({
      actionId,
      operation: `${mutationMethod} ${path}`,
      method: mutationMethod,
      endpoint: path,
      payload,
      status: extra?.status,
      lastError: extra?.lastError,
      conflictServerRecord: extra?.conflictServerRecord,
      conflictServerVersion: extra?.conflictServerVersion,
    });
    return synthetic as unknown as T;
  };

  if (shouldQueue && typeof navigator !== 'undefined' && navigator.onLine === false) {
    return enqueueAndPatch({ status: 'pending' });
  }

  const headers: Record<string, string> = {};
  if (method !== 'GET' && actionId) {
    headers['Content-Type'] = 'application/json';
    headers['X-Action-Id'] = actionId;
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'include',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (networkErr) {
    if (shouldQueue) {
      return enqueueAndPatch({
        status: 'pending',
        lastError: networkErr instanceof Error ? networkErr.message : 'Network unavailable.',
      });
    }
    throw networkErr;
  }

  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = { error: text };
    }
  }

  if (!response.ok) {
    if (shouldQueue && response.status >= 500) {
      return enqueueAndPatch({
        status: 'pending',
        lastError:
          typeof parsed.error === 'string'
            ? parsed.error
            : `Temporary server error (${response.status}). Queued cleanly.`,
      });
    }

    if (shouldQueue && mutationMethod && actionId && response.status === 409) {
      const details = (parsed.details ?? {}) as Record<string, unknown>;
      await enqueueOfflineAction({
        actionId,
        operation: `${mutationMethod} ${path}`,
        method: mutationMethod,
        endpoint: path,
        payload: { ...(options.body ?? {}) },
        status: 'conflict',
        lastError: typeof parsed.error === 'string' ? parsed.error : 'Version conflict detected.',
        conflictServerRecord: (details.serverRecord as Record<string, unknown>) ?? null,
        conflictServerVersion:
          typeof details.serverVersion === 'number' ? details.serverVersion : null,
      });
    }

    const msg =
      typeof parsed.error === 'string'
        ? parsed.error
        : `Request failed with status ${response.status}.`;
    throw new CloudApiError(
      response.status,
      msg,
      typeof parsed.code === 'string' ? parsed.code : undefined,
      parsed.details
    );
  }

  if (method !== 'GET') {
    void markSyncSucceeded();
    if (!options.skipInvalidate) {
      await invalidateCloudSnapshot();
    }
  }

  return parsed as unknown as T;
}

export async function fetchApiHealth(): Promise<ApiHealthResponse> {
  return apiRequest<ApiHealthResponse>('/api/health', { method: 'GET', skipInvalidate: true });
}

export async function fetchBootstrapSnapshot(): Promise<AscendSnapshot> {
  try {
    const snap = await apiRequest<AscendSnapshot>('/api/bootstrap', {
      method: 'GET',
      skipInvalidate: true,
    });
    await cacheCloudSnapshot(snap);
    await markSyncSucceeded();
    void flushSyncQueue();
    return snap;
  } catch (err) {
    // Only fall back to cached cloud snapshot when network/server is unreachable (never bypass 401/403).
    if (err instanceof CloudApiError && (err.status === 401 || err.status === 403)) {
      throw err;
    }
    const cached = await readCachedCloudSnapshot();
    if (cached) {
      return cached.snapshot;
    }
    throw err;
  }
}

export async function putProfileSettingsCloud(
  input: UpdateProfileSettingsInput & {
    onboardingCompleted?: boolean;
    preservedJourneyStartDate?: string | null;
    expectedProfileVersion?: number;
    expectedSettingsVersion?: number;
  },
  actionId?: string
): Promise<SettingsUpdateOutcome> {
  return apiRequest<SettingsUpdateOutcome>('/api/profile/settings', {
    method: 'PUT',
    body: input as unknown as Record<string, unknown>,
    actionId,
  });
}

export async function postCategoryCloud(
  input: { name: string; color: string },
  actionId?: string
): Promise<CategoryRecord> {
  const res = await apiRequest<{ category: CategoryRecord }>('/api/categories', {
    method: 'POST',
    body: input,
    actionId,
  });
  return res.category;
}

export async function patchCategoryCloud(
  categoryId: string,
  patch: {
    name?: string;
    color?: string;
    status?: 'active' | 'archived';
    expectedVersion?: number;
  },
  actionId?: string
): Promise<CategoryRecord> {
  const res = await apiRequest<{ category: CategoryRecord }>(
    `/api/categories/${encodeURIComponent(categoryId)}`,
    {
      method: 'PATCH',
      body: patch,
      actionId,
    }
  );
  return res.category;
}

export async function postHabitCloud(
  input: CreateHabitInput,
  actionId?: string
): Promise<HabitRecord> {
  const res = await apiRequest<{ habit: HabitRecord }>('/api/habits', {
    method: 'POST',
    body: input as unknown as Record<string, unknown>,
    actionId,
  });
  return res.habit;
}

export async function putHabitCloud(
  habitId: string,
  input: CreateHabitInput & { expectedVersion?: number },
  actionId?: string
): Promise<HabitRecord> {
  const res = await apiRequest<{ habit: HabitRecord }>(
    `/api/habits/${encodeURIComponent(habitId)}`,
    {
      method: 'PUT',
      body: input as unknown as Record<string, unknown>,
      actionId,
    }
  );
  return res.habit;
}

export async function patchHabitStatusCloud(
  habitId: string,
  status: EntityStatus,
  expectedVersion?: number,
  actionId?: string
): Promise<HabitRecord> {
  const res = await apiRequest<{ habit: HabitRecord }>(
    `/api/habits/${encodeURIComponent(habitId)}/status`,
    {
      method: 'PATCH',
      body: { status, expectedVersion },
      actionId,
    }
  );
  return res.habit;
}

export async function postHabitCompleteCloud(
  params: CompleteHabitParams,
  actionId?: string
): Promise<CompleteHabitResult> {
  return apiRequest<CompleteHabitResult>(
    `/api/habits/${encodeURIComponent(params.habitId)}/complete`,
    {
      method: 'POST',
      body: {
        dayKey: params.dayKey,
        value: params.value,
        note: params.note,
        occurredAt: params.occurredAt,
      },
      actionId,
    }
  );
}

export async function postHabitReverseCloud(
  completionId: string,
  reasonNote?: string,
  actionId?: string
): Promise<ReversalResult> {
  return apiRequest<ReversalResult>(
    `/api/habit-completions/${encodeURIComponent(completionId)}/reverse`,
    {
      method: 'POST',
      body: { reasonNote },
      actionId,
    }
  );
}

export async function postQuestCloud(
  input: CreateQuestInput,
  actionId?: string
): Promise<QuestRecord> {
  const res = await apiRequest<{ quest: QuestRecord }>('/api/quests', {
    method: 'POST',
    body: input as unknown as Record<string, unknown>,
    actionId,
  });
  return res.quest;
}

export async function putQuestCloud(
  questId: string,
  input: CreateQuestInput & { expectedVersion?: number },
  actionId?: string
): Promise<QuestRecord> {
  const res = await apiRequest<{ quest: QuestRecord }>(
    `/api/quests/${encodeURIComponent(questId)}`,
    {
      method: 'PUT',
      body: input as unknown as Record<string, unknown>,
      actionId,
    }
  );
  return res.quest;
}

export async function patchQuestStatusCloud(
  questId: string,
  status: QuestStatus,
  expectedVersion?: number,
  actionId?: string
): Promise<QuestRecord> {
  const res = await apiRequest<{ quest: QuestRecord }>(
    `/api/quests/${encodeURIComponent(questId)}/status`,
    {
      method: 'PATCH',
      body: { status, expectedVersion },
      actionId,
    }
  );
  return res.quest;
}

export async function postQuestChecklistToggleCloud(
  questId: string,
  itemId: string,
  dayKey?: string,
  actionId?: string
): Promise<void> {
  await apiRequest(`/api/quests/${encodeURIComponent(questId)}/checklist/toggle`, {
    method: 'POST',
    body: { itemId, dayKey },
    actionId,
  });
}

export async function postQuestCompleteCloud(
  params: CompleteQuestParams,
  actionId?: string
): Promise<CompleteQuestResult> {
  return apiRequest<CompleteQuestResult>(
    `/api/quests/${encodeURIComponent(params.questId)}/complete`,
    {
      method: 'POST',
      body: {
        dayKey: params.dayKey,
        note: params.note,
        occurredAt: params.occurredAt,
      },
      actionId,
    }
  );
}

export async function postQuestReverseCloud(
  completionId: string,
  reasonNote?: string,
  actionId?: string
): Promise<ReversalResult> {
  return apiRequest<ReversalResult>(
    `/api/quest-completions/${encodeURIComponent(completionId)}/reverse`,
    {
      method: 'POST',
      body: { reasonNote },
      actionId,
    }
  );
}

export async function postQuestGroupCloud(
  input: CreateQuestGroupInput,
  actionId?: string
): Promise<QuestGroupRecord> {
  const res = await apiRequest<{ group: QuestGroupRecord }>('/api/quest-groups', {
    method: 'POST',
    body: input as unknown as Record<string, unknown>,
    actionId,
  });
  return res.group;
}

export async function putQuestGroupCloud(
  groupId: string,
  input: CreateQuestGroupInput & { expectedVersion?: number },
  actionId?: string
): Promise<QuestGroupRecord> {
  const res = await apiRequest<{ group: QuestGroupRecord }>(
    `/api/quest-groups/${encodeURIComponent(groupId)}`,
    {
      method: 'PUT',
      body: input as unknown as Record<string, unknown>,
      actionId,
    }
  );
  return res.group;
}

export async function patchQuestGroupStatusCloud(
  groupId: string,
  status: EntityStatus,
  expectedVersion?: number,
  actionId?: string
): Promise<void> {
  await apiRequest(`/api/quest-groups/${encodeURIComponent(groupId)}/status`, {
    method: 'PATCH',
    body: { status, expectedVersion },
    actionId,
  });
}

export async function postRestToggleCloud(dayKey: string, actionId?: string): Promise<DailyRecord> {
  const res = await apiRequest<{ dailyRecord: DailyRecord }>(
    `/api/days/${encodeURIComponent(dayKey)}/rest-toggle`,
    {
      method: 'POST',
      body: {},
      actionId,
    }
  );
  return res.dailyRecord;
}

export async function putDailyReviewCloud(
  input: SaveDailyReviewInput & { expectedVersion?: number },
  actionId?: string
): Promise<DailyReviewRecord> {
  const { dayKey, ...rest } = input;
  const res = await apiRequest<{ review: DailyReviewRecord }>(
    `/api/days/${encodeURIComponent(dayKey)}/review`,
    {
      method: 'PUT',
      body: rest,
      actionId,
    }
  );
  return res.review;
}

export async function getExportBundleCloud(): Promise<AscendExportBundle> {
  return apiRequest<AscendExportBundle>('/api/export', { method: 'GET', skipInvalidate: true });
}

export interface AdoptLocalApiResult {
  addedRecords: number;
  skippedExisting: number;
  preservedJourneyStartDate: string | null;
  totalXpAfterAdoption: number;
  deduplicated: boolean;
}

export async function postAdoptLocalCloud(
  bundle: AscendExportBundle,
  sourceLabel = 'local-browser-v1',
  actionId?: string
): Promise<AdoptLocalApiResult> {
  return apiRequest<AdoptLocalApiResult>('/api/migration/adopt-local', {
    method: 'POST',
    body: { bundle, sourceLabel },
    actionId,
    queueable: false,
  });
}
