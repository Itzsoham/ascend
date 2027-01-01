import { useEffect } from 'react';

import type { ThemePreference } from '@/domain/types';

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
  useEffect(() => {
    const root = document.documentElement;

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
  }, [preference]);
}
