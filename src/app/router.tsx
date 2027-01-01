import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';

import type { AscendSnapshot } from '@/data/repositories/ascendClient';
import { AppShell } from '@/components/layout/AppShell';
import { CalendarPage } from '@/features/calendar/CalendarPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { HabitDetailPage } from '@/features/habits/HabitDetailPage';
import { HabitsPage } from '@/features/habits/HabitsPage';
import { HistoryPage } from '@/features/history/HistoryPage';
import { ProgressPage } from '@/features/progress/ProgressPage';
import { QuestDetailPage } from '@/features/quests/QuestDetailPage';
import { QuestsPage } from '@/features/quests/QuestsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';

function useRouteDocumentTitle() {
  const { pathname } = useLocation();

  useEffect(() => {
    const titlePrefix = pathname.startsWith('/habits/')
      ? 'Habit Detail'
      : pathname === '/habits'
        ? 'Habits'
        : pathname.startsWith('/quests/')
          ? 'Quest Detail'
          : pathname === '/quests'
            ? 'Quests'
            : pathname === '/calendar'
              ? 'Calendar'
              : pathname === '/progress'
                ? 'Progress'
                : pathname === '/history'
                  ? 'History'
                  : pathname === '/settings'
                    ? 'Settings'
                    : 'Dashboard';

    document.title = `${titlePrefix} | ASCEND`;
  }, [pathname]);
}

interface AppRouterProps {
  snapshot: AscendSnapshot;
}

export function AppRouter({ snapshot }: AppRouterProps) {
  useRouteDocumentTitle();

  return (
    <AppShell snapshot={snapshot}>
      <Routes>
        <Route path="/" element={<DashboardPage snapshot={snapshot} />} />
        <Route path="/habits" element={<HabitsPage snapshot={snapshot} />} />
        <Route path="/habits/:id" element={<HabitDetailPage snapshot={snapshot} />} />
        <Route path="/quests" element={<QuestsPage snapshot={snapshot} />} />
        <Route path="/quests/:id" element={<QuestDetailPage snapshot={snapshot} />} />
        <Route path="/calendar" element={<CalendarPage snapshot={snapshot} />} />
        <Route path="/progress" element={<ProgressPage snapshot={snapshot} />} />
        <Route path="/history" element={<HistoryPage snapshot={snapshot} />} />
        <Route path="/settings" element={<SettingsPage snapshot={snapshot} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
