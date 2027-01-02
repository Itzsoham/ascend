import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Handles progressive PWA installation prompts and safe service-worker update prompts
 * so pending offline actions are never lost abruptly mid-sync.
 */
function usePwaLifecycle() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const checkStandalone = () => {
      if (typeof window === 'undefined') return false;
      const standaloneMedia =
        typeof window.matchMedia === 'function'
          ? window.matchMedia('(display-mode: standalone)').matches
          : false;
      return standaloneMedia || Boolean((window.navigator as { standalone?: boolean }).standalone);
    };
    setIsInstalled(checkStandalone());

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      toast.success('ASCEND installed cleanly as an app.');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (import.meta.env.MODE === 'test' || typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;

    let cancelled = false;
    void import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (cancelled) return;
        const updateSW = registerSW({
          immediate: false,
          onNeedRefresh() {
            toast.info('A new ASCEND version is ready.', {
              duration: 15_000,
              action: {
                label: 'Update App',
                onClick: () => {
                  void updateSW(true);
                },
              },
            });
          },
        });
      })
      .catch(() => {
        // PWA registration skipped when SW virtual module is inactive
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const promptInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  return {
    canInstall: Boolean(installPrompt) && !isInstalled,
    isInstalled,
    promptInstall,
  };
}

export function PwaInstallButton() {
  const { canInstall, promptInstall } = usePwaLifecycle();
  if (!canInstall) return null;

  return (
    <Button variant="secondary" size="sm" onClick={() => void promptInstall()}>
      <Download className="h-3.5 w-3.5" aria-hidden="true" />
      Install App
    </Button>
  );
}
