import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { resetAppearanceDefaults } from '@/features/theme/appearance';
import { ThemeStudioControl } from '@/features/theme/ThemeStudioDialog';
import { useThemeSync } from '@/hooks/useThemeSync';

function ThemeStudioHarness() {
  useThemeSync('dark');
  return <ThemeStudioControl />;
}

describe('ASCEND Theme Studio (Layout, Mode & Color Battle)', () => {
  beforeEach(() => {
    localStorage.clear();
    resetAppearanceDefaults();
  });

  it('defaults to Shonen Arcade + Crimson / Ember and switches design, mode, and palette via Alt+T dialog', async () => {
    const user = userEvent.setup();
    render(<ThemeStudioHarness />);

    expect(document.documentElement.dataset.design).toBe('shonen');
    expect(document.documentElement.dataset.palette).toBe('crimson');
    expect(document.documentElement.dataset.theme).toBe('dark');

    await user.keyboard('{Alt>}t{/Alt}');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/shortcut: alt \+ t/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /shonen arcade · dark sidebar/i }));
    expect(document.documentElement.dataset.design).toBe('shonen-darkbar');

    await user.click(screen.getByRole('button', { name: /cyber telemetry/i }));
    expect(document.documentElement.dataset.design).toBe('cyber');

    await user.click(screen.getByRole('button', { name: /mint \/ amber/i }));
    expect(document.documentElement.dataset.palette).toBe('mint');

    await user.click(screen.getByRole('button', { name: /^light$/i }));
    expect(document.documentElement.dataset.theme).toBe('light');

    await user.click(screen.getByRole('button', { name: /reset default/i }));
    expect(document.documentElement.dataset.design).toBe('shonen');
    expect(document.documentElement.dataset.palette).toBe('crimson');
  });
});
