import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { toast } from 'sonner';

import { getAscendTransportMode } from '@/data/repositories/ascendClient';
import { useAscendData } from '@/hooks/useAscendData';
import { getStoredThemePreference, useThemeSync } from '@/hooks/useThemeSync';
import { authClient } from '@/lib/authClient';
import { queryClient } from '@/lib/queryClient';
import { PersistenceErrorScreen } from '@/components/feedback/PersistenceErrorScreen';
import { SignInScreen } from '@/features/auth/SignInScreen';
import { LocalAdoptionPanel } from '@/features/migration/LocalAdoptionPanel';
import {
  inspectLocalBrowserData,
  type LocalBrowserDataSummary,
} from '@/features/migration/localAdoption';
import { OnboardingPage } from '@/features/onboarding/OnboardingPage';
import { AppProviders } from './providers/AppProviders';
import { AppRouter } from './router';

function AppSkeleton({ message }: { message: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl items-center justify-center p-6">
      <div className="ascend-panel w-full max-w-md p-6 space-y-3" aria-busy="true">
        <div className="h-4 w-32 rounded bg-[var(--surface-elevated)]" />
        <p className="text-sm text-[var(--text-secondary)]">{message}</p>
        <div className="h-2 w-full rounded bg-[var(--surface-elevated)]" />
      </div>
    </main>
  );
}

function LocalAscendFlow() {
  const { data, isLoading, error } = useAscendData(true);
  useThemeSync(data?.settings.theme ?? getStoredThemePreference('dark'));

  if (error) {
    return <PersistenceErrorScreen error={error} />;
  }

  if (isLoading || !data) {
    return <AppSkeleton message="Loading local ASCEND database..." />;
  }

  return !data.initialized ? (
    <OnboardingPage />
  ) : (
    <BrowserRouter>
      <AppRouter snapshot={data} />
    </BrowserRouter>
  );
}

function CloudAscendFlow() {
  const sessionQuery = authClient.useSession();
  const isAuthenticated = Boolean(sessionQuery.data?.session && sessionQuery.data?.user);

  const { data, isLoading, error, refetch } = useAscendData(isAuthenticated);
  const [localSummary, setLocalSummary] = useState<LocalBrowserDataSummary | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  useThemeSync(data?.settings.theme ?? getStoredThemePreference('dark'));

  const refreshLocalInspection = useCallback(async () => {
    const summary = await inspectLocalBrowserData();
    setLocalSummary(summary);
    setBannerDismissed(summary.dismissed);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    void refreshLocalInspection();
  }, [isAuthenticated, refreshLocalInspection]);

  const handleSignOut = async () => {
    try {
      await authClient.signOut();
      queryClient.clear();
      await sessionQuery.refetch();
      toast.success('Signed out cleanly.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to sign out.');
    }
  };

  if (sessionQuery.isPending) {
    return <AppSkeleton message="Checking ASCEND Cloud session..." />;
  }

  if (!isAuthenticated) {
    return (
      <SignInScreen
        onSignedIn={() => {
          void sessionQuery.refetch();
        }}
      />
    );
  }

  if (error) {
    return <PersistenceErrorScreen error={error} />;
  }

  if (isLoading || !data) {
    return <AppSkeleton message="Loading your ASCEND Cloud progression..." />;
  }

  const showAdoptionBanner = Boolean(
    localSummary?.hasLocalData && !localSummary.alreadyAdopted && !bannerDismissed
  );

  const adoptionBannerNode = showAdoptionBanner ? (
    <LocalAdoptionPanel
      localSummary={localSummary}
      onAdopted={() => {
        void refreshLocalInspection();
        void refetch();
      }}
      onDismissed={() => setBannerDismissed(true)}
    />
  ) : undefined;

  if (!data.initialized) {
    return (
      <OnboardingPage
        cloudMode
        localAdoptionSlot={
          adoptionBannerNode ?? (
            <LocalAdoptionPanel
              localSummary={null}
              allowDismiss={false}
              onAdopted={() => {
                void refreshLocalInspection();
                void refetch();
              }}
            />
          )
        }
      />
    );
  }

  return (
    <BrowserRouter>
      <AppRouter
        snapshot={data}
        isCloudMode
        onSignOut={handleSignOut}
        topBanner={adoptionBannerNode}
      />
    </BrowserRouter>
  );
}

export function App() {
  const isCloud = getAscendTransportMode() === 'cloud';

  return <AppProviders>{isCloud ? <CloudAscendFlow /> : <LocalAscendFlow />}</AppProviders>;
}
