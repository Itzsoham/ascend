import fs from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';

test.describe('ASCEND V1 Critical Browser Flows', () => {
  test('supports full lifecycle: onboarding, habit, quest, reversal, calendar/history/progress, day boundary, and export/import', async ({
    browser,
    page,
  }, testInfo) => {
    // 1. First launch and profile creation
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /initialize ascend/i })).toBeVisible();

    await page.getByLabel(/display name/i).fill('Arjun');
    await page.getByRole('button', { name: /start ascend journey/i }).click();

    await expect(page.getByRole('heading', { name: /welcome back, arjun/i })).toBeVisible();
    await expect(page.getByText(/0 Total XP/i)).toBeVisible();

    // 2. Create and complete a habit
    await page.getByRole('button', { name: /add first habit/i }).click();
    await page.getByLabel(/habit name/i).fill('Cold Shower');
    await page.getByRole('button', { name: /^create habit$/i }).click();

    await expect(page.getByRole('link', { name: 'Cold Shower' })).toBeVisible();
    await page.getByRole('button', { name: /complete \(\+20 xp\)/i }).click();
    await expect(page.getByText(/20 Total XP/i)).toBeVisible();

    // 3. Create and complete a quest
    await page.getByRole('button', { name: /new quest/i }).click();
    await page.getByLabel(/quest title/i).fill('Read 20 Pages');
    await page.getByRole('button', { name: /^create quest$/i }).click();

    await expect(page.getByRole('link', { name: 'Read 20 Pages' })).toBeVisible();
    await page.getByRole('button', { name: /complete \(\+20 xp\)/i }).click();
    await expect(page.getByText(/40 Total XP/i)).toBeVisible();

    // 4. Undo an accidental completion (Cold Shower)
    await page.getByRole('button', { name: /undo completion for cold shower/i }).click();
    await page.getByRole('button', { name: /reverse completion/i }).click();
    await expect(page.getByText(/20 Total XP/i)).toBeVisible();

    // 5. View Calendar, Progress, and History
    await page
      .getByRole('link', { name: /^calendar$/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /^calendar$/i })).toBeVisible();
    await expect(
      page.getByLabel('Selected day details').getByText('Read 20 Pages', { exact: true })
    ).toBeVisible();

    await page
      .getByRole('link', { name: /^progress$/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /progress & attributes/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /consistency heatmap/i })).toBeVisible();

    await page
      .getByRole('link', { name: /^history$/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /activity history & ledger/i })).toBeVisible();
    await expect(page.getByText(/Reversed habit "Cold Shower"/i).first()).toBeVisible();

    // 6. Change day boundary in Settings and verify warning + preserved records
    await page
      .getByRole('link', { name: /^settings$/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /settings & data/i })).toBeVisible();
    await page.getByLabel(/ascend day boundary/i).fill('05:30');
    await expect(page.getByText(/affects future activity records only/i)).toBeVisible();
    await page.getByRole('button', { name: /save settings/i }).click();
    await expect(page.getByText(/historical day keys were preserved/i).first()).toBeVisible();

    // 7. Export data and import into a clean test context
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /export full backup/i }).click();
    const download = await downloadPromise;
    const backupPath = path.join(testInfo.outputDir, 'ascend-e2e-backup.json');
    await download.saveAs(backupPath);
    const exportedRaw = await fs.readFile(backupPath, 'utf-8');
    const parsedExport = JSON.parse(exportedRaw) as { formatVersion: number };
    expect(parsedExport.formatVersion).toBe(1);

    // Open a clean isolated browser context and import the exported backup
    const cleanContext = await browser.newContext();
    const cleanPage = await cleanContext.newPage();
    try {
      await cleanPage.goto('/');
      await expect(cleanPage.getByRole('heading', { name: /initialize ascend/i })).toBeVisible();
      await cleanPage.getByLabel(/display name/i).fill('Temp');
      await cleanPage.getByRole('button', { name: /start ascend journey/i }).click();
      await expect(cleanPage.getByRole('heading', { name: /welcome back, temp/i })).toBeVisible();

      await cleanPage
        .getByRole('link', { name: /^settings$/i })
        .first()
        .click();
      await cleanPage.locator('input[type="file"]').setInputFiles(backupPath);
      await expect(
        cleanPage.getByRole('heading', { name: /validate & preview backup import/i })
      ).toBeVisible();

      await cleanPage.getByLabel(/import mode/i).selectOption('replace');
      await cleanPage.getByRole('button', { name: /replace & restore/i }).click();

      await cleanPage
        .getByRole('link', { name: /^dashboard$/i })
        .first()
        .click();
      await expect(cleanPage.getByRole('heading', { name: /welcome back, arjun/i })).toBeVisible();
      await expect(cleanPage.getByText(/20 Total XP/i)).toBeVisible();
    } finally {
      await cleanContext.close();
    }
  });

  test('renders mobile navigation drawer and avoids horizontal overflow on small viewports', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await page.getByLabel(/display name/i).fill('MobileUser');
    await page.getByRole('button', { name: /start ascend journey/i }).click();
    await expect(page.getByRole('heading', { name: /welcome back, mobileuser/i })).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasHorizontalOverflow).toBe(false);

    await page.getByRole('button', { name: /open navigation menu/i }).click();
    await expect(page.getByRole('navigation', { name: /mobile navigation/i })).toBeVisible();
    await page
      .getByRole('navigation', { name: /mobile navigation/i })
      .getByRole('link', { name: /^habits$/i })
      .click();
    await expect(page.getByRole('heading', { name: /^habits$/i })).toBeVisible();
  });
});
