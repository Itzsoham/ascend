import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from '@/app/App';
import { setDbForTesting } from '@/data/db/database';
import { createAscendDatabase } from '@/data/db/schema';
import { ensureBaseDefaults, initializeJourneyProfile } from '@/data/db/seed';
import { createHabit } from '@/data/repositories/habitRepository';
import { createQuest } from '@/data/repositories/questRepository';
import { setAscendTransportModeForTesting } from '@/data/repositories/ascendClient';
import { createAscendApiApp } from '@/server/app';
import { resetServerEnvCacheForTesting } from '@/server/env';
import { MemoryCloudDataStore } from './helpers/memoryTxStore';

describe('ASCEND Cloud Auth Gate and Local V1 Adoption UI', () => {
  beforeEach(() => {
    localStorage.clear();
    process.env.OWNER_EMAIL = 'owner@ascend.test';
    resetServerEnvCacheForTesting();
    setAscendTransportModeForTesting('cloud');
  });

  it('shows SignInScreen when unauthenticated without public sign-up option', async () => {
    const store = new MemoryCloudDataStore();
    const apiApp = createAscendApiApp({
      store,
      resolveSession: async () => null,
      checkHealth: async () => ({ ok: true, configured: true, status: 'connected', latencyMs: 4 }),
      getAuthHandler: () => async (req) => {
        if (new URL(req.url).pathname === '/api/auth/get-session') {
          return new Response(JSON.stringify(null), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
      },
    });

    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const { signal: _signal, ...safeInit } = init ?? {};
      const req = new Request(new URL(url, 'http://localhost:5174'), safeInit);
      return apiApp.fetch(req);
    });

    render(<App />);

    expect(await screen.findByRole('heading', { name: /sign in to ascend/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/owner email/i)).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText(/^password$/i)).toHaveAttribute(
      'autocomplete',
      'current-password'
    );
    expect(screen.queryByRole('button', { name: /sign up|register|create account/i })).toBeNull();

    const toggleBtn = screen.getByRole('button', { name: /show password/i });
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');

    vi.unstubAllGlobals();
  });

  it('detects existing local V1 habit and quest in IndexedDB and adopts them non-destructively into Cloud', async () => {
    const db = createAscendDatabase(`ascend_cloud_adopt_ui_${Date.now()}`);
    setDbForTesting(db);
    await ensureBaseDefaults(db);
    await initializeJourneyProfile(db, {
      displayName: 'Soham',
      timezone: 'Asia/Kolkata',
      dayBoundaryTime: '04:00',
      theme: 'dark',
    });
    await createHabit(db, {
      name: 'Morning Sunlight',
      description: '10 min sunlight walk',
      categoryId: 'cat-physical',
      trackingType: 'binary',
      targetValue: 1,
      targetUnit: 'check-in',
      frequencyConfig: { type: 'daily' },
      difficulty: 'normal',
      primaryAttributeCode: 'VIT',
      startDate: '2027-01-01',
    });
    await createQuest(db, {
      title: 'Setup Neon Cloud',
      description: 'Adopt my V1 progress cleanly',
      type: 'goal',
      categoryId: 'cat-learning',
      difficulty: 'challenging',
      primaryAttributeCode: 'INT',
      checklistItems: [],
    });

    const store = new MemoryCloudDataStore();
    const apiApp = createAscendApiApp({
      store,
      checkHealth: async () => ({ ok: true, configured: true, status: 'connected', latencyMs: 3 }),
      resolveSession: async () => ({
        user: { id: 'owner-1', email: 'owner@ascend.test', name: 'Soham' },
        session: { id: 'sess-1', userId: 'owner-1', expiresAt: '2027-12-31T00:00:00.000Z' },
      }),
      getAuthHandler: () => async () =>
        new Response(
          JSON.stringify({
            user: { id: 'owner-1', email: 'owner@ascend.test', name: 'Soham' },
            session: { id: 'sess-1', userId: 'owner-1', expiresAt: '2027-12-31T00:00:00.000Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const { signal: _signal, ...safeInit } = init ?? {};
      const req = new Request(new URL(url, 'http://localhost:5174'), safeInit);
      return apiApp.fetch(req);
    });

    const user = userEvent.setup();
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: /local ascend v1 data found on this device/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/1 habit/i)).toBeInTheDocument();
    expect(screen.getByText(/1 quest/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /adopt local data into cloud/i }));

    // Cloud dashboard loads with adopted V1 data
    expect(
      await screen.findByRole('heading', { name: /welcome back, soham/i })
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Morning Sunlight' })).toBeInTheDocument();

    // Verify original local IndexedDB database remained completely untouched!
    await waitFor(async () => {
      expect(await db.habits.count()).toBe(1);
      expect(await db.quests.count()).toBe(1);
    });

    vi.unstubAllGlobals();
  });
});
