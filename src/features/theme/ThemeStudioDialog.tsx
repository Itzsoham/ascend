import { useEffect, useState } from 'react';
import { Palette, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';

import { ascendClient, type AscendSnapshot } from '@/data/repositories/ascendClient';
import type { ThemePreference } from '@/domain/types';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DESIGN_OPTIONS,
  PALETTE_OPTIONS,
  resetAppearanceDefaults,
  setColorPalette,
  setDesignLayout,
  useAppearance,
} from './appearance';

interface ThemeStudioControlProps {
  snapshot?: AscendSnapshot;
  compact?: boolean;
}

export function ThemeStudioControl({ snapshot, compact = false }: ThemeStudioControlProps) {
  const [open, setOpen] = useState(false);
  const [savingMode, setSavingMode] = useState(false);
  const appearance = useAppearance();

  const currentMode: ThemePreference = snapshot?.settings.theme ?? 'dark';

  // Global keyboard shortcut: Alt + T opens/closes Theme Studio
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleModeChange = async (mode: ThemePreference) => {
    if (!snapshot) {
      document.documentElement.dataset.theme =
        mode === 'system'
          ? typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light'
          : mode;
      return;
    }

    setSavingMode(true);
    try {
      await ascendClient.updateSettings({
        displayName: snapshot.profile?.displayName ?? 'Hunter',
        theme: mode,
        timezone: snapshot.settings.timezone,
        dayBoundaryTime: snapshot.settings.dayBoundaryTime,
        qualifyingDayRule: snapshot.settings.qualifyingDayRule,
        qualifyingMinXp: snapshot.settings.qualifyingMinXp,
        soundEnabled: snapshot.settings.soundEnabled,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save mode preference.');
    } finally {
      setSavingMode(false);
    }
  };

  const activeDesignMeta = DESIGN_OPTIONS.find((d) => d.id === appearance.design);
  const activePaletteMeta = PALETTE_OPTIONS.find((p) => p.id === appearance.palette);

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        className={compact ? '' : 'w-full justify-between'}
        aria-label="Open Theme Studio (Alt+T)"
        onClick={() => setOpen(true)}
      >
        <span className="inline-flex items-center gap-2">
          <Palette className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          <span>{compact ? 'Theme' : 'Theme Studio'}</span>
        </span>
        {!compact && (
          <kbd className="font-mono-tabular text-[10px] text-[var(--text-muted)]">Alt+T</kbd>
        )}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[88dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between gap-2">
              <span>Theme Studio</span>
              <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-1.5 py-0.5 font-mono-tabular text-[11px] font-normal text-[var(--text-muted)]">
                Shortcut: Alt + T
              </kbd>
            </DialogTitle>
            <DialogDescription>
              Customize layout style, Light/Dark mode, and Color Battle palette across every page.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            {/* 1. Theme Layout */}
            <section className="space-y-2" aria-labelledby="ts-layout-heading">
              <h3
                id="ts-layout-heading"
                className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Theme Layout
              </h3>
              <div className="grid gap-2">
                {DESIGN_OPTIONS.map((opt) => {
                  const active = appearance.design === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setDesignLayout(opt.id)}
                      className={`w-full rounded-md border p-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {opt.label}
                        </span>
                        {opt.id === 'shonen' && (
                          <span className="font-mono-tabular text-[11px] text-[var(--accent-primary)]">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 2. Mode */}
            <section className="space-y-2" aria-labelledby="ts-mode-heading">
              <h3
                id="ts-mode-heading"
                className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Mode
              </h3>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'light', label: 'Light' },
                    { id: 'dark', label: 'Dark' },
                    { id: 'system', label: 'System' },
                  ] as const
                ).map((m) => {
                  const active = currentMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={savingMode}
                      aria-pressed={active}
                      onClick={() => void handleModeChange(m.id)}
                      className={`rounded-md border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-contrast)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Color Palette */}
            <section className="space-y-2" aria-labelledby="ts-palette-heading">
              <h3
                id="ts-palette-heading"
                className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Color Palette
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {PALETTE_OPTIONS.map((pal) => {
                  const active = appearance.palette === pal.id;
                  return (
                    <button
                      key={pal.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setColorPalette(pal.id)}
                      className={`flex items-center gap-2.5 rounded-md border px-3 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span
                        className="inline-flex h-4 w-4 shrink-0 overflow-hidden rounded-sm border border-black/20"
                        aria-hidden="true"
                      >
                        <span className="flex-1" style={{ backgroundColor: pal.primary }} />
                        <span className="flex-1" style={{ backgroundColor: pal.secondary }} />
                      </span>
                      <span className="truncate">{pal.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Summary & Reset */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]">
              <span>
                Active:{' '}
                <strong className="text-[var(--text-primary)]">{activeDesignMeta?.label}</strong>{' '}
                &middot; {activePaletteMeta?.label} ({currentMode})
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  resetAppearanceDefaults();
                  toast.success('Reset appearance to Shonen Arcade · Crimson / Ember.');
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset Default
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
