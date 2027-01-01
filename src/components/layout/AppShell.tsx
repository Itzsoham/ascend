import { type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  CalendarDays,
  CheckSquare,
  Flame,
  LayoutDashboard,
  Menu,
  Settings,
  Swords,
  X,
} from 'lucide-react';

import type { AscendSnapshot } from '@/data/repositories/ascendClient';
import { getJourneyDayNumber } from '@/domain/dates/ascendDates';
import { useUiStore } from '@/stores/uiStore';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/primitives';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/habits', label: 'Habits', icon: CheckSquare, end: false },
  { to: '/quests', label: 'Quests', icon: Swords, end: false },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays, end: false },
  { to: '/progress', label: 'Progress', icon: BarChart3, end: false },
  { to: '/history', label: 'History', icon: Activity, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
] as const;

interface AppShellProps {
  snapshot: AscendSnapshot;
  children: ReactNode;
}

export function AppShell({ snapshot, children }: AppShellProps) {
  const mobileNavOpen = useUiStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);

  const { profile, levelProgress, streaks, currentDayKey } = snapshot;
  const journeyDay = profile ? getJourneyDayNumber(currentDayKey, profile.journeyStartDate) : 1;

  const renderNavLinks = (onSelect?: () => void) => (
    <ul className="space-y-1">
      {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <li key={to}>
          <NavLink
            to={to}
            end={end}
            onClick={onSelect}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--border-strong)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]'
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="min-h-dvh bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="visually-hidden fixed left-3 top-3 z-50 rounded-md bg-[var(--accent-primary)] px-3 py-2 text-sm font-semibold text-[var(--accent-primary-contrast)]"
      >
        Skip to main content
      </a>

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-panel)] px-4 py-3 lg:hidden">
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            size="icon"
            aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileNavOpen}
            aria-controls="mobile-nav-drawer"
            onClick={() => setMobileNavOpen(!mobileNavOpen)}
          >
            {mobileNavOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
          <span className="font-display text-xl font-bold tracking-wider text-[var(--text-primary)]">
            ASCEND
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="accent">
            LVL {levelProgress.level} · {levelProgress.rank}
          </Badge>
          <Badge variant={streaks.currentStreak > 0 ? 'success' : 'default'}>
            <Flame className="h-3 w-3" aria-hidden="true" />
            <span className="font-mono-tabular">{streaks.currentStreak}d</span>
          </Badge>
        </div>
      </header>

      {/* Mobile Nav Drawer */}
      {mobileNavOpen && (
        <div
          id="mobile-nav-drawer"
          className="border-b border-[var(--border-subtle)] bg-[var(--surface-panel)] px-4 py-3 lg:hidden"
        >
          <nav aria-label="Mobile navigation">{renderNavLinks(() => setMobileNavOpen(false))}</nav>
        </div>
      )}

      <div className="mx-auto flex max-w-7xl">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[var(--border-subtle)] lg:bg-[var(--surface-panel)] lg:min-h-dvh">
          <div className="flex flex-col gap-5 p-5 sticky top-0">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-display text-2xl font-bold tracking-wider text-[var(--text-primary)]">
                  ASCEND
                </span>
                <Badge variant="accent">{levelProgress.rank}</Badge>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                {profile?.displayName ? `${profile.displayName} · ` : ''}
                {journeyDay > 0 ? `Day ${journeyDay}` : 'Pre-journey'} ·{' '}
                <span className="font-mono-tabular">{currentDayKey}</span>
              </p>
            </div>

            <div className="ascend-panel-elevated p-3 space-y-2">
              <div className="flex items-baseline justify-between text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  Level {levelProgress.level}
                </span>
                <span className="font-mono-tabular text-[var(--text-secondary)]">
                  {levelProgress.totalXp} XP
                </span>
              </div>
              <Progress value={levelProgress.progressPercent} aria-label="Level XP progress" />
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] font-mono-tabular">
                {levelProgress.isMaxLevel ? (
                  <span>Max level (100)</span>
                ) : (
                  <span>
                    {levelProgress.xpIntoCurrentLevel} / {levelProgress.xpRequiredForNextLevel} XP
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                  <Flame className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                  {streaks.currentStreak}d streak
                </span>
              </div>
            </div>

            <nav aria-label="Primary navigation">{renderNavLinks()}</nav>
          </div>
        </aside>

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-5xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
