import { HashRouter } from 'react-router-dom';

import { useAscendData } from '@/hooks/useAscendData';
import { useThemeSync } from '@/hooks/useThemeSync';
import { PersistenceErrorScreen } from '@/components/feedback/PersistenceErrorScreen';
import { OnboardingPage } from '@/features/onboarding/OnboardingPage';
import { AppProviders } from './providers/AppProviders';
import { AppRouter } from './router';

export function App() {
  const { data, isLoading, error } = useAscendData();

  useThemeSync(data?.settings.theme ?? 'dark');

  if (error) {
    return (
      <AppProviders>
        <PersistenceErrorScreen error={error} />
      </AppProviders>
    );
  }

  if (isLoading || !data) {
    return (
      <AppProviders>
        <main className="mx-auto flex min-h-dvh max-w-2xl items-center justify-center p-6">
          <div className="ascend-panel p-6 text-sm text-[var(--text-secondary)]">
            Loading local ASCEND database...
          </div>
        </main>
      </AppProviders>
    );
  }

  return (
    <AppProviders>
      {!data.initialized ? (
        <OnboardingPage />
      ) : (
        <HashRouter>
          <AppRouter snapshot={data} />
        </HashRouter>
      )}
    </AppProviders>
  );
}
