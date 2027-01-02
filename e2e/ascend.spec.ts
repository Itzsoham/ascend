import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type BrowserContext, type Route } from '@playwright/test';

import {
  buildDefaultAttributes,
  buildDefaultCategories,
  buildDefaultSettings,
} from '../src/data/db/seed';
import type { AscendExportBundle } from '../src/domain/validation/schemas';
import { createAscendApiApp } from '../src/server/app';
import { resetServerEnvCacheForTesting } from '../src/server/env';
import { MemoryCloudDataStore } from '../src/test/helpers/memoryTxStore';

const TEST_OWNER_EMAIL = 'owner@ascend.test';
const TEST_OWNER_PASSWORD = 'e2e-owner-password-2027';

function buildV1MigrationBundle(): AscendExportBundle {
  const now = '2027-01-01T08:00:00.000Z';
  const dayKey = '2027-01-01';
  const profileId = 'v1-profile-soham';
  const settings = {
    ...buildDefaultSettings('Asia/Kolkata', '04:00', 'dark'),
    id: 'v1-settings-soham',
    updatedAt: now,
  };

  return {
    formatVersion: 1,
    exportedAt: now,
    appVersion: '1.0.0',
    payload: {
      profiles: [
        {
          id: profileId,
          displayName: 'Soham',
          createdAt: now,
          journeyStartAt: now,
          journeyStartDate: dayKey,
          timezone: 'Asia/Kolkata',
          createdWithAppVersion: '1.0.0',
          updatedAt: now,
        },
      ],
      settings: [settings],
      categories: buildDefaultCategories().map((c) => ({
        ...c,
        createdAt: now,
        updatedAt: now,
      })),
      attributes: buildDefaultAttributes().map((a) => ({
        ...a,
        currentXp: a.code === 'VIT' ? 20 : a.currentXp,
        updatedAt: now,
      })),
      habits: [
        {
          id: 'v1-habit-1',
          name: 'Cold Shower',
          description: 'Morning cold reset',
          categoryId: 'cat-physical',
          trackingType: 'binary',
          targetValue: 1,
          targetUnit: 'check-in',
          frequencyConfig: { type: 'daily' },
          difficulty: 'normal',
          xpReward: 20,
          primaryAttributeCode: 'VIT',
          secondaryAttributeCode: null,
          status: 'active',
          startDate: dayKey,
          endDate: null,
          legacySource: null,
          createdAt: now,
          updatedAt: now,
        },
      ],
      habitCompletions: [
        {
          id: 'v1-hc-1',
          habitId: 'v1-habit-1',
          habitNameSnapshot: 'Cold Shower',
          categoryIdSnapshot: 'cat-physical',
          primaryAttributeSnapshot: 'VIT',
          secondaryAttributeSnapshot: null,
          xpAwardedSnapshot: 20,
          occurredAt: now,
          exactTimeKnown: true,
          recordedAt: now,
          ascensionDayKey: dayKey,
          timezone: 'Asia/Kolkata',
          value: 1,
          unitSnapshot: 'check-in',
          note: '',
          status: 'valid',
          reversedByEventId: null,
          xpTransactionId: 'v1-xp-1',
          legacyMetadata: null,
        },
      ],
      quests: [
        {
          id: 'v1-quest-1',
          title: 'Start 2027 Streak',
          description: 'Launch my 2027 ASCEND streak cleanly',
          type: 'goal',
          categoryId: 'cat-discipline',
          difficulty: 'normal',
          xpReward: 20,
          primaryAttributeCode: 'DIS',
          secondaryAttributeCode: null,
          dueDate: null,
          recurrenceConfig: null,
          attachmentMeta: null,
          status: 'active',
          createdAt: now,
          updatedAt: now,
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
          reason: 'Completed habit: Cold Shower',
          sourceType: 'habit_completion',
          sourceId: 'v1-hc-1',
          occurredAt: now,
          exactTimeKnown: true,
          recordedAt: now,
          ascensionDayKey: dayKey,
          reversalOfTransactionId: null,
          isReversal: false,
        },
      ],
      attributeTransactions: [
        {
          id: 'v1-attr-1',
          attributeCode: 'VIT',
          amount: 20,
          reason: 'Completed habit: Cold Shower',
          sourceType: 'habit_completion',
          sourceId: 'v1-hc-1',
          xpTransactionId: 'v1-xp-1',
          occurredAt: now,
          exactTimeKnown: true,
          recordedAt: now,
          ascensionDayKey: dayKey,
          reversalOfTransactionId: null,
          isReversal: false,
        },
      ],
      activityEvents: [
        {
          id: 'v1-ev-1',
          type: 'habit_completed',
          entityType: 'habit',
          entityId: 'v1-habit-1',
          occurredAt: now,
          exactTimeKnown: true,
          recordedAt: now,
          ascensionDayKey: dayKey,
          timezone: 'Asia/Kolkata',
          data: { habitName: 'Cold Shower', xpAwarded: 20 },
          schemaVersion: 1,
        },
      ],
      dailyRecords: [
        {
          id: `day-${dayKey}`,
          dayKey,
          timezone: 'Asia/Kolkata',
          qualifiesForStreak: true,
          xpEarned: 20,
          completedHabitCount: 1,
          completedQuestCount: 0,
          isRestDay: false,
          reflection: '',
          legacyMetadata: null,
          createdAt: now,
          updatedAt: now,
        },
      ],
      dailyReviews: [],
      migrationArchives: [],
    },
  };
}

async function attachCloudMockBackend(context: BrowserContext) {
  const store = new MemoryCloudDataStore();
  let signedIn = false;

  const ownerUser = {
    id: 'owner-e2e-1',
    email: TEST_OWNER_EMAIL,
    name: 'Soham',
    emailVerified: true,
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
  };

  const apiApp = createAscendApiApp({
    store,
    checkHealth: async () => ({
      ok: true,
      configured: true,
      status: 'connected',
      latencyMs: 2,
    }),
    resolveSession: async () =>
      signedIn
        ? {
            user: ownerUser,
            session: {
              id: 'sess-e2e-1',
              userId: ownerUser.id,
              expiresAt: '2028-01-01T00:00:00.000Z',
            },
          }
        : null,
    getAuthHandler: () => async (req: Request) => {
      const url = new URL(req.url);
      if (url.pathname === '/api/auth/get-session') {
        return new Response(
          JSON.stringify(
            signedIn
              ? {
                  user: ownerUser,
                  session: {
                    id: 'sess-e2e-1',
                    userId: ownerUser.id,
                    expiresAt: '2028-01-01T00:00:00.000Z',
                  },
                }
              : null
          ),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }

      if (url.pathname === '/api/auth/sign-in/email' && req.method === 'POST') {
        const body = (await req.json()) as { email?: string; password?: string };
        if (body.email === TEST_OWNER_EMAIL && body.password === TEST_OWNER_PASSWORD) {
          signedIn = true;
          return new Response(JSON.stringify({ user: ownerUser, token: 'e2e-session-token' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ message: 'Invalid email or password' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        });
      }

      if (url.pathname === '/api/auth/sign-out' && req.method === 'POST') {
        signedIn = false;
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      });
    },
  });

  await context.route('**/api/**', async (route: Route) => {
    const req = route.request();
    const postBuffer = req.postDataBuffer();
    const init: RequestInit = {
      method: req.method(),
      headers: req.headers(),
    };
    if (postBuffer && req.method() !== 'GET' && req.method() !== 'HEAD') {
      init.body = new Uint8Array(postBuffer);
    }

    const webRequest = new Request(req.url(), init);
    const webResponse = await apiApp.fetch(webRequest);
    const responseBody = Buffer.from(await webResponse.arrayBuffer());

    const headers: Record<string, string> = {};
    webResponse.headers.forEach((value, key) => {
      headers[key] = value;
    });

    await route.fulfill({
      status: webResponse.status,
      headers,
      body: responseBody,
    });
  });

  return { store };
}

test.describe('ASCEND Private Cloud & Complete Personal Edition E2E', () => {
  const originalOwnerEmail = process.env.OWNER_EMAIL;

  test.beforeAll(() => {
    process.env.OWNER_EMAIL = TEST_OWNER_EMAIL;
    resetServerEnvCacheForTesting();
  });

  test.afterAll(() => {
    if (originalOwnerEmail === undefined) {
      delete process.env.OWNER_EMAIL;
    } else {
      process.env.OWNER_EMAIL = originalOwnerEmail;
    }
    resetServerEnvCacheForTesting();
  });

  test('enforces single-owner auth, adopts V1 backup cleanly, runs core + expanded lifecycle, and exports backup', async ({
    context,
    page,
  }, testInfo) => {
    await attachCloudMockBackend(context);

    // 1. Auth gate check: unauthenticated access shows private SignInScreen with no public sign-up
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /sign in to ascend/i })).toBeVisible();
    await expect(page.getByLabel(/owner email/i)).toHaveAttribute('autocomplete', 'username');
    await expect(page.getByLabel(/^password$/i)).toHaveAttribute(
      'autocomplete',
      'current-password'
    );
    await expect(
      page.getByRole('button', { name: /sign up|register|create account/i })
    ).toHaveCount(0);

    // Reject bad password cleanly
    await page.getByLabel(/owner email/i).fill(TEST_OWNER_EMAIL);
    await page.getByLabel(/^password$/i).fill('wrong-password');
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page.getByText(/invalid email or password/i)).toBeVisible();

    // Valid owner login succeeds
    await page.getByLabel(/^password$/i).fill(TEST_OWNER_PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page.getByRole('heading', { name: /initialize ascend/i })).toBeVisible();

    // 2. Adopt exported V1 bundle containing existing habit + quest + XP ledger
    await fs.mkdir(testInfo.outputDir, { recursive: true });
    const v1BundlePath = path.join(testInfo.outputDir, 'ascend-v1-seed-bundle.json');
    await fs.writeFile(v1BundlePath, JSON.stringify(buildV1MigrationBundle(), null, 2), 'utf-8');
    await page.getByLabel(/select exported v1 backup json file/i).setInputFiles(v1BundlePath);

    await expect(page.getByRole('heading', { name: /welcome back, soham/i })).toBeVisible();
    await expect(page.getByText('20 Total XP', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Cold Shower' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Start 2027 Streak' })).toBeVisible();

    // 3. Complete adopted quest (+20 XP -> 40 XP), create & complete habit (+20 XP -> 60 XP), then undo habit
    await page
      .getByRole('button', { name: /complete \(\+20 xp\)/i })
      .first()
      .click();
    await expect(page.getByText('40 Total XP', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /new habit/i }).click();
    await page.getByLabel(/habit name/i).fill('Deep Reading');
    await page.getByRole('button', { name: /^create habit$/i }).click();
    await expect(page.getByRole('link', { name: 'Deep Reading' })).toBeVisible();

    await page
      .getByRole('button', { name: /complete \(\+20 xp\)/i })
      .first()
      .click();
    await expect(page.getByText('60 Total XP', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /undo completion for deep reading/i }).click();
    await page.getByRole('button', { name: /reverse completion/i }).click();
    await expect(page.getByText('40 Total XP', { exact: true })).toBeVisible();

    // 4. Explore Skills, Dungeons, Achievements, Rewards, Reviews
    await page
      .getByRole('link', { name: /^skills$/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /skills & mastery paths/i })).toBeVisible();
    await page
      .getByRole('button', { name: /start path/i })
      .first()
      .click();
    await expect(page.getByText(/your skill paths \(1\)/i)).toBeVisible();

    await page
      .getByRole('link', { name: /^dungeons$/i })
      .first()
      .click();
    await expect(
      page.getByRole('heading', { name: /dungeons & time-bounded challenges/i })
    ).toBeVisible();
    await page.getByRole('tab', { name: /starter templates/i }).click();
    await page
      .getByRole('button', { name: /start challenge/i })
      .first()
      .click();
    await expect(page.getByText(/0 \/ 3 checkpoints completed/i)).toBeVisible();

    await page
      .getByRole('link', { name: /^achievements$/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /achievements & milestones/i })).toBeVisible();

    await page
      .getByRole('link', { name: /^rewards$/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /personal rewards/i })).toBeVisible();
    await page.getByRole('button', { name: /add reward/i }).click();
    await page.getByLabel(/reward name/i).fill('Specialty Coffee');
    await page.getByRole('button', { name: /save reward/i }).click();
    await expect(page.getByRole('heading', { name: 'Specialty Coffee' })).toBeVisible();

    await page
      .getByRole('link', { name: /^reviews$/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /reviews & weekly reflection/i })).toBeVisible();

    // 5. Explore Calendar, Progress, Timeline, and Settings + Export
    await page
      .getByRole('link', { name: /^calendar$/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /^calendar$/i })).toBeVisible();

    await page
      .getByRole('link', { name: /^progress$/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /progress & attributes/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /consistency heatmap/i })).toBeVisible();

    await page
      .getByRole('link', { name: /^timeline$/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /activity history & ledger/i })).toBeVisible();
    await expect(page.getByText(/Reversed habit "Deep Reading"/i).first()).toBeVisible();

    await page
      .getByRole('link', { name: /^settings$/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /settings & data/i })).toBeVisible();
    await page.getByLabel(/ascend day boundary/i).fill('05:30');
    await page.getByRole('button', { name: /save settings/i }).click();
    await expect(page.getByText(/historical day keys were preserved/i).first()).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /export full backup/i }).click();
    const download = await downloadPromise;
    const exportedPath = path.join(testInfo.outputDir, 'ascend-cloud-exported.json');
    await download.saveAs(exportedPath);
    const parsedExport = JSON.parse(await fs.readFile(exportedPath, 'utf-8')) as {
      formatVersion: number;
    };
    expect(parsedExport.formatVersion).toBe(1);
  });

  test('queues habit completions offline with optimistic UI and flushes automatically on reconnect', async ({
    context,
    page,
  }) => {
    const { store } = await attachCloudMockBackend(context);

    await page.goto('/');
    await page.getByLabel(/owner email/i).fill(TEST_OWNER_EMAIL);
    await page.getByLabel(/^password$/i).fill(TEST_OWNER_PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();

    await page.getByRole('button', { name: /skip setup & start now/i }).click();
    await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible();

    await page.getByRole('button', { name: /add first habit/i }).click();
    await page.getByLabel(/habit name/i).fill('Morning Walk');
    await page.getByRole('button', { name: /^create habit$/i }).click();
    await expect(page.getByRole('link', { name: 'Morning Walk' })).toBeVisible();

    // Switch Chromium offline -> complete habit offline
    await context.setOffline(true);
    await page.getByRole('button', { name: /complete \(\+20 xp\)/i }).click();

    await expect(page.getByText(/20 Total XP/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /offline · 1 queued/i })).toBeVisible();

    // Inspect offline outbox modal
    await page.getByRole('button', { name: /offline · 1 queued/i }).click();
    await expect(page.getByRole('heading', { name: /cloud sync & offline outbox/i })).toBeVisible();
    await expect(page.getByText(/POST \/api\/habits\//)).toBeVisible();
    await page.keyboard.press('Escape');

    // Go back online and verify outbox flushes cleanly to cloud backend
    await context.setOffline(false);
    await expect(page.getByRole('button', { name: /cloud synced/i })).toBeVisible({
      timeout: 10_000,
    });
    const dataset = await store.loadCoreDataset('owner-e2e-1');
    expect(dataset.habitCompletions.filter((c) => c.status === 'valid')).toHaveLength(1);
  });

  test('serves valid PWA manifest and renders responsive mobile drawer without horizontal overflow', async ({
    context,
    page,
  }) => {
    await attachCloudMockBackend(context);

    const manifestRes = await page.request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      short_name: string;
      display: string;
      icons: Array<{ sizes: string; src: string }>;
    };
    expect(manifest.short_name).toBe('ASCEND');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.some((icon) => icon.sizes === '192x192')).toBe(true);
    expect(manifest.icons.some((icon) => icon.sizes === '512x512')).toBe(true);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await page.getByLabel(/owner email/i).fill(TEST_OWNER_EMAIL);
    await page.getByLabel(/^password$/i).fill(TEST_OWNER_PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();

    await page.getByRole('button', { name: /skip setup & start now/i }).click();
    await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasHorizontalOverflow).toBe(false);

    await page.getByRole('button', { name: /open navigation menu/i }).click();
    const mobileNav = page.getByRole('navigation', { name: /mobile navigation/i });
    await expect(mobileNav).toBeVisible();
    await mobileNav.getByRole('link', { name: /^skills$/i }).click();
    await expect(page.getByRole('heading', { name: /skills & mastery paths/i })).toBeVisible();
  });
});
