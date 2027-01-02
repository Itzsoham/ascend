import { useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';

import type { AscendSnapshot } from '@/data/repositories/ascendClient';
import { AppShell } from '@/components/layout/AppShell';
import { AchievementsPage } from '@/features/achievements/AchievementsPage';
import { CalendarPage } from '@/features/calendar/CalendarPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { DungeonsPage } from '@/features/dungeons/DungeonsPage';
import { HabitDetailPage } from '@/features/habits/HabitDetailPage';
import { HabitsPage } from '@/features/habits/HabitsPage';
import { HistoryPage } from '@/features/history/HistoryPage';
import { ProgressPage } from '@/features/progress/ProgressPage';
import { QuestDetailPage } from '@/features/quests/QuestDetailPage';
import { QuestsPage } from '@/features/quests/QuestsPage';
import { ReviewsPage } from '@/features/reviews/ReviewsPage';
import { RewardsPage } from '@/features/rewards/RewardsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { SkillsPage } from '@/features/skills/SkillsPage';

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
            : pathname === '/skills'
              ? 'Skills'
              : pathname === '/dungeons'
                ? 'Dungeons'
                : pathname === '/achievements'
                  ? 'Achievements'
                  : pathname === '/rewards'
                    ? 'Rewards'
                    : pathname === '/reviews'
                      ? 'Reviews'
                      : pathname === '/calendar'
                        ? 'Calendar'
                        : pathname === '/progress'
                          ? 'Progress'
                          : pathname === '/history'
                            ? 'Timeline'
                            : pathname === '/settings'
                              ? 'Settings'
                              : 'Dashboard';

    document.title = `${titlePrefix} | ASCEND`;
  }, [pathname]);
}

interface AppRouterProps {
  snapshot: AscendSnapshot;
  isCloudMode?: boolean;
  onSignOut?: () => void | Promise<void>;
  topBanner?: ReactNode;
}

export function AppRouter({ snapshot, isCloudMode, onSignOut, topBanner }: AppRouterProps) {
  useRouteDocumentTitle();

  return (
    <AppShell
      snapshot={snapshot}
      isCloudMode={isCloudMode}
      onSignOut={onSignOut}
      topBanner={topBanner}
    >
      <Routes>
        <Route path="/" element={<DashboardPage snapshot={snapshot} />} />
        <Route path="/habits" element={<HabitsPage snapshot={snapshot} />} />
        <Route path="/habits/:id" element={<HabitDetailPage snapshot={snapshot} />} />
        <Route path="/quests" element={<QuestsPage snapshot={snapshot} />} />
        <Route path="/quests/:id" element={<QuestDetailPage snapshot={snapshot} />} />
        <Route path="/skills" element={<SkillsPage snapshot={snapshot} />} />
        <Route path="/dungeons" element={<DungeonsPage snapshot={snapshot} />} />
        <Route path="/achievements" element={<AchievementsPage snapshot={snapshot} />} />
        <Route path="/rewards" element={<RewardsPage snapshot={snapshot} />} />
        <Route path="/reviews" element={<ReviewsPage snapshot={snapshot} />} />
        <Route path="/calendar" element={<CalendarPage snapshot={snapshot} />} />
        <Route path="/progress" element={<ProgressPage snapshot={snapshot} />} />
        <Route path="/history" element={<HistoryPage snapshot={snapshot} />} />
        <Route path="/settings" element={<SettingsPage snapshot={snapshot} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
