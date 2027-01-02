import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAscendApiApp } from '@/server/app';
import { resetServerEnvCacheForTesting } from '@/server/env';
import { MemoryCloudDataStore } from './helpers/memoryTxStore';

const originalOwnerEmail = process.env.OWNER_EMAIL;

beforeEach(() => {
  process.env.OWNER_EMAIL = 'owner@ascend.test';
  resetServerEnvCacheForTesting();
});

afterEach(() => {
  if (originalOwnerEmail === undefined) {
    delete process.env.OWNER_EMAIL;
  } else {
    process.env.OWNER_EMAIL = originalOwnerEmail;
  }
  resetServerEnvCacheForTesting();
});

function createTestApi() {
  const store = new MemoryCloudDataStore();
  const app = createAscendApiApp({
    store,
    resolveSession: async (headers) => {
      if (headers.get('Authorization') !== 'Bearer owner-token') {
        return null;
      }
      return {
        user: { id: 'owner-1', email: 'owner@ascend.test', name: 'Hunter' },
        session: { id: 'sess-1', userId: 'owner-1', expiresAt: '2027-12-31T00:00:00.000Z' },
      };
    },
  });
  return { app, store };
}

const AUTH_HEADERS = {
  Authorization: 'Bearer owner-token',
  'Content-Type': 'application/json',
};

describe('ASCEND Phase B API: core routes, idempotency, version conflicts, and local adoption', () => {
  it('enforces auth across domain routes and bootstraps defaults', async () => {
    const { app } = createTestApi();

    const unauth = await app.request('/api/bootstrap');
    expect(unauth.status).toBe(401);

    const bootstrapRes = await app.request('/api/bootstrap', { headers: AUTH_HEADERS });
    expect(bootstrapRes.status).toBe(200);
    const snapshot = await bootstrapRes.json();
    expect(snapshot.initialized).toBe(false);
    expect(snapshot.categories.length).toBeGreaterThanOrEqual(7);
    expect(snapshot.attributes).toHaveLength(7);
  });

  it('handles habit creation, idempotent completion, and reversal accurately', async () => {
    const { app } = createTestApi();

    await app.request('/api/profile/settings', {
      method: 'PUT',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        displayName: 'Soham',
        timezone: 'Asia/Kolkata',
        dayBoundaryTime: '04:00',
        qualifyingDayRule: 'at_least_one_completion',
        qualifyingMinXp: 20,
        theme: 'dark',
        soundEnabled: false,
        onboardingCompleted: true,
      }),
    });

    const createRes = await app.request('/api/habits', {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        name: 'Morning Run',
        description: 'Run 3km before work',
        categoryId: 'cat-physical',
        trackingType: 'binary',
        targetValue: 1,
        targetUnit: 'check-in',
        frequencyConfig: { type: 'daily' },
        difficulty: 'normal',
        primaryAttributeCode: 'VIT',
        secondaryAttributeCode: 'DIS',
        startDate: '2027-01-01',
      }),
    });
    expect(createRes.status).toBe(201);
    const { habit } = await createRes.json();
    expect(habit.xpReward).toBe(20);
    expect(habit.version).toBe(1);

    // Same actionId replayed twice awards XP only once
    const actionId = 'act-complete-run-1';
    const complete1 = await app.request(`/api/habits/${habit.id}/complete`, {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        actionId,
        dayKey: '2027-01-02',
        note: 'Clean 3km',
      }),
    });
    expect(complete1.status).toBe(200);
    const body1 = await complete1.json();
    expect(body1.deduplicated).toBe(false);
    expect(body1.progression.xpDelta).toBe(20);

    const completeReplay = await app.request(`/api/habits/${habit.id}/complete`, {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        actionId,
        dayKey: '2027-01-02',
      }),
    });
    expect(completeReplay.status).toBe(200);
    const bodyReplay = await completeReplay.json();
    expect(bodyReplay.deduplicated).toBe(true);
    expect(bodyReplay.completion.id).toBe(body1.completion.id);

    const snapAfterComplete = await (
      await app.request('/api/bootstrap', { headers: AUTH_HEADERS })
    ).json();
    expect(snapAfterComplete.levelProgress.totalXp).toBe(20);

    // Reverse the completion and verify total XP returns cleanly to 0
    const reverseRes = await app.request(`/api/habit-completions/${body1.completion.id}/reverse`, {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({ reasonNote: 'Mistake test' }),
    });
    expect(reverseRes.status).toBe(200);
    const revBody = await reverseRes.json();
    expect(revBody.reversedAmount).toBe(20);

    const snapAfterReverse = await (
      await app.request('/api/bootstrap', { headers: AUTH_HEADERS })
    ).json();
    expect(snapAfterReverse.levelProgress.totalXp).toBe(0);
    expect(snapAfterReverse.dailyRecords[0].qualifiesForStreak).toBe(false);
  });

  it('detects optimistic concurrency version conflicts with 409', async () => {
    const { app } = createTestApi();

    const createRes = await app.request('/api/habits', {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        name: 'Deep Study',
        description: 'Focused study block',
        categoryId: 'cat-learning',
        trackingType: 'binary',
        targetValue: 1,
        targetUnit: 'session',
        frequencyConfig: { type: 'daily' },
        difficulty: 'easy',
        primaryAttributeCode: 'INT',
        startDate: '2027-01-01',
      }),
    });
    const { habit } = await createRes.json();

    // Device B saves update at expectedVersion 1 -> bumps version to 2
    const updateB = await app.request(`/api/habits/${habit.id}`, {
      method: 'PUT',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        name: 'Deep Study (Device B)',
        description: 'Updated on phone',
        categoryId: 'cat-learning',
        trackingType: 'binary',
        targetValue: 1,
        targetUnit: 'session',
        frequencyConfig: { type: 'daily' },
        difficulty: 'normal',
        primaryAttributeCode: 'INT',
        startDate: '2027-01-01',
        expectedVersion: 1,
      }),
    });
    expect(updateB.status).toBe(200);
    const { habit: updatedHabit } = await updateB.json();
    expect(updatedHabit.version).toBe(2);

    // Device A tries stale update with expectedVersion 1 -> returns 409 VERSION_CONFLICT
    const staleUpdateA = await app.request(`/api/habits/${habit.id}`, {
      method: 'PUT',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        name: 'Deep Study (Stale Desktop)',
        description: 'Stale edit',
        categoryId: 'cat-learning',
        trackingType: 'binary',
        targetValue: 1,
        targetUnit: 'session',
        frequencyConfig: { type: 'daily' },
        difficulty: 'hard',
        primaryAttributeCode: 'INT',
        startDate: '2027-01-01',
        expectedVersion: 1,
      }),
    });
    expect(staleUpdateA.status).toBe(409);
    const conflictBody = await staleUpdateA.json();
    expect(conflictBody.code).toBe('VERSION_CONFLICT');
    expect(conflictBody.details.serverVersion).toBe(2);
    expect(conflictBody.details.serverRecord.name).toBe('Deep Study (Device B)');
  });

  it('completes quests with checklists and quest group bonuses cleanly', async () => {
    const { app } = createTestApi();

    const qRes = await app.request('/api/quests', {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        title: 'Build Cloud API',
        description: 'Ship Phase B',
        type: 'goal',
        categoryId: 'cat-learning',
        difficulty: 'challenging',
        primaryAttributeCode: 'INT',
        secondaryAttributeCode: 'DIS',
        checklistItems: [{ title: 'Write routes', isRequired: true }],
      }),
    });
    expect(qRes.status).toBe(201);
    const { quest } = await qRes.json();

    const snapBefore = await (
      await app.request('/api/bootstrap', { headers: AUTH_HEADERS })
    ).json();
    const itemId = snapBefore.questChecklistItems[0].id;

    // Attempting completion before required checklist fails
    const failComplete = await app.request(`/api/quests/${quest.id}/complete`, {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({ dayKey: '2027-01-02' }),
    });
    expect(failComplete.status).toBe(400);

    await app.request(`/api/quests/${quest.id}/checklist/toggle`, {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({ itemId, dayKey: '2027-01-02' }),
    });

    await app.request('/api/quest-groups', {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        title: 'Phase B Sprint',
        description: 'Group test',
        categoryId: 'cat-learning',
        bonusXp: 25,
        questIds: [quest.id],
      }),
    });

    const completeOk = await app.request(`/api/quests/${quest.id}/complete`, {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({ dayKey: '2027-01-02' }),
    });
    expect(completeOk.status).toBe(200);
    const okBody = await completeOk.json();
    expect(okBody.progression.xpDelta).toBe(60); // 35 quest + 25 group bonus
    expect(okBody.groupBonusesAwarded).toHaveLength(1);
  });

  it('adopts a local V1 bundle idempotently and preserves null occurredAt and journey start date', async () => {
    const { app } = createTestApi();

    const v1Bundle = {
      formatVersion: 1,
      exportedAt: '2027-01-02T07:00:00.000Z',
      appVersion: '1.0.0',
      payload: {
        profiles: [
          {
            id: 'local-profile-1',
            displayName: 'Soham',
            createdAt: '2027-01-01T05:00:00.000Z',
            journeyStartAt: '2027-01-01T05:00:00.000Z',
            journeyStartDate: '2027-01-01',
            timezone: 'Asia/Kolkata',
            createdWithAppVersion: '1.0.0',
            updatedAt: '2027-01-02T06:00:00.000Z',
          },
        ],
        settings: [
          {
            id: 'default',
            timezone: 'Asia/Kolkata',
            dayBoundaryTime: '04:00',
            qualifyingDayRule: 'at_least_one_completion',
            qualifyingMinXp: 20,
            theme: 'dark',
            soundEnabled: false,
            updatedAt: '2027-01-01T05:00:00.000Z',
          },
        ],
        categories: [
          {
            id: 'cat-physical',
            name: 'Physical',
            color: '#38bdf8',
            isDefault: true,
            status: 'active',
            sortOrder: 1,
            createdAt: '2027-01-01T05:00:00.000Z',
            updatedAt: '2027-01-01T05:00:00.000Z',
          },
        ],
        attributes: [],
        habits: [
          {
            id: 'v1-habit-1',
            name: 'Meditation',
            description: '10 mins calm focus',
            categoryId: 'cat-physical',
            trackingType: 'binary',
            targetValue: 1,
            targetUnit: 'check-in',
            frequencyConfig: { type: 'daily' },
            difficulty: 'normal',
            xpReward: 20,
            primaryAttributeCode: 'WIS',
            secondaryAttributeCode: null,
            status: 'active',
            startDate: '2027-01-01',
            endDate: null,
            legacySource: null,
            createdAt: '2027-01-01T05:00:00.000Z',
            updatedAt: '2027-01-01T05:00:00.000Z',
          },
        ],
        habitCompletions: [
          {
            id: 'v1-hc-1',
            habitId: 'v1-habit-1',
            habitNameSnapshot: 'Meditation',
            categoryIdSnapshot: 'cat-physical',
            primaryAttributeSnapshot: 'WIS',
            secondaryAttributeSnapshot: null,
            xpAwardedSnapshot: 20,
            occurredAt: null,
            exactTimeKnown: false,
            recordedAt: '2027-01-02T05:00:00.000Z',
            ascensionDayKey: '2027-01-01',
            timezone: 'Asia/Kolkata',
            value: 1,
            unitSnapshot: 'check-in',
            note: 'Legacy date-only backfill',
            status: 'valid',
            reversedByEventId: null,
            xpTransactionId: 'v1-xp-1',
            legacyMetadata: { source: 'ascend_khata_v1' },
          },
        ],
        quests: [
          {
            id: 'v1-quest-1',
            title: 'Start 2027 Strong',
            description: 'First quest logged in V1',
            type: 'goal',
            categoryId: 'cat-physical',
            difficulty: 'easy',
            xpReward: 10,
            primaryAttributeCode: 'DIS',
            secondaryAttributeCode: null,
            dueDate: null,
            recurrenceConfig: null,
            attachmentMeta: null,
            status: 'active',
            createdAt: '2027-01-01T05:00:00.000Z',
            updatedAt: '2027-01-01T05:00:00.000Z',
          },
        ],
        questChecklistItems: [],
        questDailyChecklistProgress: [],
        questCompletions: [],
        questGroups: [],
        questGroupItems: [],
        questGroupBonusAwards: [],
        xpTransactions: [
          {
            id: 'v1-xp-1',
            amount: 20,
            reason: 'Completed habit: Meditation',
            sourceType: 'habit_completion',
            sourceId: 'v1-hc-1',
            occurredAt: null,
            exactTimeKnown: false,
            recordedAt: '2027-01-02T05:00:00.000Z',
            ascensionDayKey: '2027-01-01',
            reversalOfTransactionId: null,
            isReversal: false,
          },
        ],
        attributeTransactions: [
          {
            id: 'v1-attr-1',
            attributeCode: 'WIS',
            amount: 20,
            reason: 'Meditation',
            sourceType: 'habit_completion',
            sourceId: 'v1-hc-1',
            xpTransactionId: 'v1-xp-1',
            occurredAt: null,
            exactTimeKnown: false,
            recordedAt: '2027-01-02T05:00:00.000Z',
            ascensionDayKey: '2027-01-01',
            reversalOfTransactionId: null,
            isReversal: false,
          },
        ],
        activityEvents: [],
        dailyRecords: [
          {
            id: 'day-2027-01-01',
            dayKey: '2027-01-01',
            timezone: 'Asia/Kolkata',
            qualifiesForStreak: true,
            xpEarned: 20,
            completedHabitCount: 1,
            completedQuestCount: 0,
            isRestDay: false,
            reflection: '',
            legacyMetadata: null,
            createdAt: '2027-01-01T05:00:00.000Z',
            updatedAt: '2027-01-01T05:00:00.000Z',
          },
        ],
        dailyReviews: [],
        migrationArchives: [],
      },
    };

    const adopt1 = await app.request('/api/migration/adopt-local', {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        actionId: 'adopt-local-once',
        sourceLabel: 'local-browser-v1',
        bundle: v1Bundle,
      }),
    });
    expect(adopt1.status).toBe(200);
    const body1 = await adopt1.json();
    expect(body1.preservedJourneyStartDate).toBe('2027-01-01');
    expect(body1.totalXpAfterAdoption).toBe(20);
    expect(body1.deduplicated).toBe(false);

    // Replay same adoption action -> idempotent no duplicate
    const adoptReplay = await app.request('/api/migration/adopt-local', {
      method: 'POST',
      headers: AUTH_HEADERS,
      body: JSON.stringify({
        actionId: 'adopt-local-once',
        sourceLabel: 'local-browser-v1',
        bundle: v1Bundle,
      }),
    });
    expect(adoptReplay.status).toBe(200);
    const bodyReplay = await adoptReplay.json();
    expect(bodyReplay.deduplicated).toBe(true);

    const cloudSnap = await (await app.request('/api/bootstrap', { headers: AUTH_HEADERS })).json();
    expect(cloudSnap.initialized).toBe(true);
    expect(cloudSnap.profile.displayName).toBe('Soham');
    expect(cloudSnap.habits).toHaveLength(1);
    expect(cloudSnap.quests).toHaveLength(1);
    expect(cloudSnap.habitCompletions[0].occurredAt).toBeNull();
    expect(cloudSnap.habitCompletions[0].exactTimeKnown).toBe(false);
    expect(cloudSnap.xpTransactions).toHaveLength(1);
    expect(
      cloudSnap.attributeProgress.find((a: { code: string }) => a.code === 'WIS').totalPoints
    ).toBe(20);
  });
});
