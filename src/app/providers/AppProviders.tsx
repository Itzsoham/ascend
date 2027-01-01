import { type ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';

import { LevelUpOverlay } from '@/components/feedback/LevelUpOverlay';

interface AppProvidersProps {
  children: ReactNode;
}

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <MotionConfig reducedMotion="user">
      {children}
      <LevelUpOverlay />
      <Toaster
        position="top-right"
        richColors
        closeButton
        toastOptions={{
          duration: 4000,
        }}
      />
    </MotionConfig>
  );
}
