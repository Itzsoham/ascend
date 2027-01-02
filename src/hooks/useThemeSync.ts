import { useEffect } from 'react';

import type { ThemePreference } from '@/domain/types';
import { useAppearance } from '@/features/theme/appearance';

const THEME_STORAGE_KEY = 'ascend_theme_pref_v1';

export function getStoredThemePreference(fallback: ThemePreference = 'dark'): ThemePreference {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'dark' || raw === 'light' || raw === 'system') {
      return raw;
    }
  } catch {
    // Ignore storage read errors safely
  }
  return fallback;
}

function resolveEffectiveTheme(preference: ThemePreference): 'dark' | 'light' {
  if (preference === 'dark' || preference === 'light') {
    return preference;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'dark';
}

export function useThemeSync(preference: ThemePreference = 'dark') {
  const { design, palette } = useAppearance();

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.design = design;
    root.dataset.palette = palette;

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // Ignore storage write errors safely
    }

    const applyTheme = () => {
      const effective = resolveEffectiveTheme(preference);
      root.dataset.theme = effective;
      root.style.colorScheme = effective;
      if (effective === 'dark') {
        root.classList.add('dark');
        root.classList.remove('light');
      } else {
        root.classList.add('light');
        root.classList.remove('dark');
      }
    };

    applyTheme();

    if (preference !== 'system' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [preference, design, palette]);
}
