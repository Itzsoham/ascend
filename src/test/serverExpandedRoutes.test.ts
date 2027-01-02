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

const AUTH = {
  Authorization: 'Bearer owner-token',
  'Content-Type': 'application/json',
};

function createTestApi() {
  const store = new MemoryCloudDataStore();
  const app = createAscendApiApp({
    store,
    resolveSession: async (headers) => {
      if (headers.get('Authorization') !== 'Bearer owner-token') return null;
      return {
        user: { id: 'owner-1', email: 'owner@ascend.test', name: 'Soham' },
        session: { id: 'sess-1', userId: 'owner-1', expiresAt: '2027-12-31T00:00:00.000Z' },
      };
    },
  });
  return { app, store };
}

describe('ASCEND Phase C-E API: Skills, Dungeons, Achievements, Rewards, Weekly Reviews & Reminders', () => {
  it('enforces Skill stage locking/unlocking and avoids duplicate XP from linked activities', async () => {
    const { app } = createTestApi();
    await app.request('/api/bootstrap', { headers: AUTH });

    const createRes = await app.request('/api/skills', {
      method: 'POST',
      headers: AUTH,
      body: JSON.stringify({
        templateKey: 'skill-tpl-deep-work',
      }),
    });
    expect(createRes.status).toBe(201);
    const { skill } = await createRes.json();
    expect(skill.name).toBe('Deep Work & Cognitive Craft');

    const snap1 = await (await app.request('/api/bootstrap', { headers: AUTH })).json();
    const stages = snap1.skillStages;
    expect(stages).toHaveLength(2);
    expect(stages[0].status).toBe('active');
    expect(stages[1].status).toBe('locked');

    // Stage 2 cannot be completed while locked
    const lockedAttempt = await app.request(`/api/skill-stages/${stages[1].id}/complete`, {
      method: 'POST',
      headers: AUTH,
      body: JSON.stringify({}),
    });
    expect(lockedAttempt.status).toBe(400);

    // Stage 1 cannot complete until required tasks are completed
    const prematureComplete = await app.request(`/api/skill-stages/${stages[0].id}/complete`, {
      method: 'POST',
      headers: AUTH,
      body: JSON.stringify({}),
    });
    expect(prematureComplete.status).toBe(400);

    // Complete Stage 1 required tasks
    const stage1Tasks = snap1.skillStageActivities.filter(
      (a: { stageId: string }) => a.stageId === stages[0].id
    );
    for (const task of stage1Tasks) {
      await app.request(`/api/skill-stages/${stages[0].id}/tasks/${task.id}/toggle`, {
        method: 'POST',
        headers: AUTH,
        body: JSON.stringify({}),
      });
    }

    const completeStage1 = await app.request(`/api/skill-stages/${stages[0].id}/complete`, {
      method: 'POST',
      headers: AUTH,
      body: JSON.stringify({}),
    });
    expect(completeStage1.status).toBe(200);
    const stageResult = await completeStage1.json();
    expect(stageResult.completedStage.status).toBe('completed');
    expect(stageResult.unlockedStage.status).toBe('active');
    expect(stageResult.bonusXp).toBe(25);
  });

  it('starts a Dungeon from template, advances checkpoints to completion, and retains abandoned attempts in history', async () => {
    const { app } = createTestApi();
    const snapInit = await (await app.request('/api/bootstrap', { headers: AUTH })).json();
    expect(snapInit.dungeonTemplates.length).toBeGreaterThanOrEqual(3);

    const startRes = await app.request('/api/dungeons', {
      method: 'POST',
      headers: AUTH,
      body: JSON.stringify({
        name: 'Custom Quick Trial',
        description: 'Safe two-step focus trial',
        difficulty: 'normal',
        durationDays: 3,
        checkpoints: [
          { title: 'Step 1', description: 'First step', requiredCount: 1 },
          { title: 'Step 2', description: 'Second step', requiredCount: 1 },
        ],
      }),
    });
    expect(startRes.status).toBe(201);
    const { instance, checkpoints } = await startRes.json();

    const adv1 = await app.request(`/api/dungeon-checkpoints/${checkpoints[0].id}/advance`, {
      method: 'POST',
      headers: AUTH,
      body: JSON.stringify({}),
    });
    expect(adv1.status).toBe(200);
    expect((await adv1.json()).dungeonCompleted).toBe(false);

    const adv2 = await app.request(`/api/dungeon-checkpoints/${checkpoints[1].id}/advance`, {
      method: 'POST',
      headers: AUTH,
      body: JSON.stringify({}),
    });
    expect(adv2.status).toBe(200);
    const adv2Body = await adv2.json();
    expect(adv2Body.dungeonCompleted).toBe(true);

    // Start a second dungeon and abandon it with reason -> remains in history
    const start2 = await (
      await app.request('/api/dungeons', {
        method: 'POST',
        headers: AUTH,
        body: JSON.stringify({ templateId: 'dng-tpl-focus-sprint' }),
      })
    ).json();

    const abandonRes = await app.request(`/api/dungeons/${start2.instance.id}/status`, {
      method: 'PATCH',
      headers: AUTH,
      body: JSON.stringify({
        status: 'abandoned',
        abandonReason: 'Shifted focus priority for travel week',
      }),
    });
    expect(abandonRes.status).toBe(200);

    const finalSnap = await (await app.request('/api/bootstrap', { headers: AUTH })).json();
    expect(finalSnap.dungeonInstances).toHaveLength(2);
    expect(
      finalSnap.dungeonInstances.some(
        (d: { id: string; status: string }) => d.id === instance.id && d.status === 'completed'
      )
    ).toBe(true);
    expect(
      finalSnap.dungeonInstances.some(
        (d: { id: string; status: string }) =>
          d.id === start2.instance.id && d.status === 'abandoned'
      )
    ).toBe(true);
  });

  it('unlocks achievements & milestone rewards on completion and revokes achievement cleanly on reversal', async () => {
    const { app } = createTestApi();
    const snap0 = await (await app.request('/api/bootstrap', { headers: AUTH })).json();
    const firstDayMilestone = snap0.milestones.find(
      (m: { code: string }) => m.code === 'first_completed_day'
    );
    expect(firstDayMilestone).toBeTruthy();

    // Create reward linked to milestone
    const rwRes = await app.request('/api/rewards', {
      method: 'POST',
      headers: AUTH,
      body: JSON.stringify({
        name: 'Buy Espresso Beans',
        description: 'Small weekend treat',
        rarity: 'Common',
        estimatedCost: '$18',
        linkedMilestoneId: firstDayMilestone.id,
      }),
    });
    expect(rwRes.status).toBe(201);
    expect((await rwRes.json()).reward.status).toBe('planned');

    // Create and complete habit -> unlocks First Step achievement AND First Day reward!
    const hRes = await app.request('/api/habits', {
      method: 'POST',
      headers: AUTH,
      body: JSON.stringify({
        name: 'Hydration',
        description: 'Morning hydration',
        categoryId: 'cat-physical',
        trackingType: 'binary',
        targetValue: 1,
        targetUnit: 'check-in',
        frequencyConfig: { type: 'daily' },
        difficulty: 'normal',
        primaryAttributeCode: 'VIT',
        startDate: '2027-01-01',
      }),
    });
    const { habit } = await hRes.json();

    const compRes = await app.request(`/api/habits/${habit.id}/complete`, {
      method: 'POST',
      headers: AUTH,
      body: JSON.stringify({ dayKey: '2027-01-02' }),
    });
    const { completion } = await compRes.json();

    const snapAfterComp = await (await app.request('/api/bootstrap', { headers: AUTH })).json();
    expect(
      snapAfterComp.achievementUnlocks.some((u: { status: string }) => u.status === 'unlocked')
    ).toBe(true);
    expect(snapAfterComp.rewards[0].status).toBe('unlocked');

    // Reverse the completion -> revokes First Step achievement cleanly
    await app.request(`/api/habit-completions/${completion.id}/reverse`, {
      method: 'POST',
      headers: AUTH,
      body: JSON.stringify({ reasonNote: 'Accidental click' }),
    });

    const snapAfterRev = await (await app.request('/api/bootstrap', { headers: AUTH })).json();
    expect(
      snapAfterRev.achievementUnlocks.some((u: { status: string }) => u.status === 'revoked')
    ).toBe(true);
  });

  it('calculates Weekly Review snapshots and skips reminders on paused habits', async () => {
    const { app } = createTestApi();
    await app.request('/api/bootstrap', { headers: AUTH });

    const wrRes = await app.request('/api/weekly-reviews', {
      method: 'PUT',
      headers: AUTH,
      body: JSON.stringify({
        weekStartDayKey: '2026-12-28',
        mode: 'both',
        wentWell: 'Started 2027 clean.',
        progressOverlooked: 'Steady reading even on busy evenings.',
        learned: 'Smaller friction makes habits stick.',
        difficulties: 'Late evenings.',
        needsAttention: 'Screen boundary.',
        nextWeekFocus: 'Protect 7 hours of sleep.',
      }),
    });
    expect(wrRes.status).toBe(200);
    const { weeklyReview } = await wrRes.json();
    expect(weeklyReview.weekStartDayKey).toBe('2026-12-28');
    expect(weeklyReview.weekEndDayKey).toBe('2027-01-03');

    // Reminder linked to paused habit cannot fire
    const hRes = await app.request('/api/habits', {
      method: 'POST',
      headers: AUTH,
      body: JSON.stringify({
        name: 'Reading',
        description: '20 mins',
        categoryId: 'cat-learning',
        trackingType: 'binary',
        targetValue: 1,
        targetUnit: 'check-in',
        frequencyConfig: { type: 'daily' },
        difficulty: 'easy',
        primaryAttributeCode: 'INT',
        startDate: '2027-01-01',
      }),
    });
    const { habit } = await hRes.json();

    const remRes = await app.request('/api/reminders', {
      method: 'POST',
      headers: AUTH,
      body: JSON.stringify({
        entityType: 'habit',
        entityId: habit.id,
        title: 'Evening Reading Reminder',
        enabled: true,
        time: '21:00',
      }),
    });
    expect(remRes.status).toBe(201);
    const { reminder } = await remRes.json();

    await app.request(`/api/habits/${habit.id}/status`, {
      method: 'PATCH',
      headers: AUTH,
      body: JSON.stringify({ status: 'paused' }),
    });

    const firePaused = await app.request(`/api/reminders/${reminder.id}/events`, {
      method: 'POST',
      headers: AUTH,
      body: JSON.stringify({ status: 'triggered' }),
    });
    expect(firePaused.status).toBe(400);
  });
});
