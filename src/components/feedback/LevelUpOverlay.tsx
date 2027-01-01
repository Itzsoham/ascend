import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Award, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useUiStore } from '@/stores/uiStore';

export function LevelUpOverlay() {
  const banner = useUiStore((s) => s.levelUpBanner);
  const dismiss = useUiStore((s) => s.dismissLevelUpBanner);
  const reduceMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {banner && (
        <motion.aside
          key={banner.id}
          aria-live="polite"
          aria-label="Progression milestone"
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
          transition={{ duration: reduceMotion ? 0 : 0.22 }}
          className="fixed bottom-5 right-5 z-40 max-w-sm rounded-lg border border-[var(--accent-primary)] bg-[var(--surface-panel)] p-4 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                <Award className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {banner.rankedUp
                    ? `Rank Up: ${banner.newRank} (${banner.previousRank} → ${banner.newRank})`
                    : `Level Up: Level ${banner.newLevel}`}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Reached Level {banner.newLevel} ({banner.newRank}-Rank) from your recorded
                  activity ledger.
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={dismiss}
              aria-label="Dismiss milestone notice"
              className="h-7 w-7"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
