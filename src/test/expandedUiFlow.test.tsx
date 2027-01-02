import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AchievementsPage } from '@/features/achievements/AchievementsPage';
import { DungeonsPage } from '@/features/dungeons/DungeonsPage';
import { ReviewsPage } from '@/features/reviews/ReviewsPage';
import { RewardsPage } from '@/features/rewards/RewardsPage';
import { SkillsPage } from '@/features/skills/SkillsPage';
import { setAscendTransportModeForTesting } from '@/data/repositories/ascendClient';
import { createAscendApiApp } from '@/server/app';
import { resetServerEnvCacheForTesting } from '@/server/env';
import { MemoryCloudDataStore } from './helpers/memoryTxStore';
import { getBootstrapSnapshot } from '@/server/services/coreDomainService';

describe('ASCEND Complete Personal Edition UI Pages (Phase C-E)', () => {
  beforeEach(() => {
    process.env.OWNER_EMAIL = 'owner@ascend.test';
    resetServerEnvCacheForTesting();
    setAscendTransportModeForTesting('cloud');
  });

  it('renders and operates Skills, Dungeons, Achievements, Rewards, and Weekly Reviews smoothly', async () => {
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

    const initialSnap = await getBootstrapSnapshot(store, 'owner-1');
    const user = userEvent.setup();

    // Skills page: start starter skill path
    const { rerender } = render(
      <MemoryRouter>
        <SkillsPage snapshot={initialSnap} />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: /skills & mastery paths/i })).toBeInTheDocument();
    const startButtons = screen.getAllByRole('button', { name: /start path/i });
    await user.click(startButtons[0]);

    const afterSkillSnap = await getBootstrapSnapshot(store, 'owner-1');
    expect(afterSkillSnap.skills).toHaveLength(1);

    // Dungeons page: browse templates & start challenge
    rerender(
      <MemoryRouter>
        <DungeonsPage snapshot={afterSkillSnap} />
      </MemoryRouter>
    );
    await user.click(screen.getByRole('tab', { name: /starter templates/i }));
    const startDungeonButtons = screen.getAllByRole('button', { name: /start challenge/i });
    await user.click(startDungeonButtons[0]);

    const afterDungeonSnap = await getBootstrapSnapshot(store, 'owner-1');
    expect(afterDungeonSnap.dungeonInstances).toHaveLength(1);

    // Achievements & Rewards & Weekly Reviews render cleanly
    rerender(
      <MemoryRouter>
        <AchievementsPage snapshot={afterDungeonSnap} />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: /achievements & milestones/i })).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <RewardsPage snapshot={afterDungeonSnap} />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: /personal rewards/i })).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <ReviewsPage snapshot={afterDungeonSnap} />
      </MemoryRouter>
    );
    expect(
      screen.getByRole('heading', { name: /reviews & weekly reflection/i })
    ).toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});
