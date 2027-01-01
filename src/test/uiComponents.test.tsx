import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { App } from '@/app/App';
import { setDbForTesting } from '@/data/db/database';
import { createAscendDatabase } from '@/data/db/schema';

let uiDbCounter = 0;

describe('ASCEND UI Integration Flows', () => {
  beforeEach(() => {
    uiDbCounter++;
    localStorage.clear();
    const db = createAscendDatabase(`ascend_ui_${Date.now()}_${uiDbCounter}`);
    setDbForTesting(db);
  });

  it('completes first-launch onboarding, creates & completes a habit, and reverses it cleanly', async () => {
    const user = userEvent.setup();
    render(<App />);

    // First launch shows Initialize ASCEND screen
    expect(await screen.findByRole('heading', { name: /initialize ascend/i })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/display name/i), 'Soham');
    await user.click(screen.getByRole('button', { name: /start ascend journey/i }));

    // Dashboard loads after profile creation
    expect(
      await screen.findByRole('heading', { name: /welcome back, soham/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/0 Total XP/i)).toBeInTheDocument();

    // Add first habit from Dashboard quick action
    await user.click(screen.getByRole('button', { name: /add first habit/i }));
    await user.type(screen.getByLabelText(/habit name/i), 'Evening Walk');
    await user.click(screen.getByRole('button', { name: /^create habit$/i }));

    // Habit appears on dashboard and can be completed
    expect(await screen.findByRole('link', { name: 'Evening Walk' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /complete \(\+20 xp\)/i }));

    await waitFor(() => {
      expect(screen.getByText(/20 Total XP/i)).toBeInTheDocument();
    });

    // Undo / Reverse completion
    await user.click(screen.getByRole('button', { name: /undo completion for evening walk/i }));
    await user.click(screen.getByRole('button', { name: /reverse completion/i }));

    await waitFor(() => {
      expect(screen.getByText(/0 Total XP/i)).toBeInTheDocument();
    });
  });

  it('detects legacy ascend_khata_v1 data on first launch and preserves earliest date', async () => {
    localStorage.setItem(
      'ascend_khata_v1',
      JSON.stringify({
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
            wake: '06:50',
            nap: 15,
            run: 30,
            study: 100,
            isRest: false,
          },
        },
      })
    );

    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(/existing khata v1 data detected/i)).toBeInTheDocument();
    expect(screen.getByText(/earliest logged date: 2026-12-28/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /start ascend journey/i }));

    // Migrated 3 completions (+20 +20 +35 = 75 XP) should appear on Dashboard
    expect(await screen.findByText(/75 Total XP/i)).toBeInTheDocument();
  });
});
