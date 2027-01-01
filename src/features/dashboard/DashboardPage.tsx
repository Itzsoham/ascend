import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Flame,
  Moon,
  Plus,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';

import { ascendClient, type AscendSnapshot } from '@/data/repositories/ascendClient';
import {
  formatDayKeyHuman,
  formatTimestampInZone,
  getJourneyDayNumber,
} from '@/domain/dates/ascendDates';
import { isHabitScheduledOnDay } from '@/domain/rules/habitRules';
import { computeQuestGroupProgress, isQuestCompletedForDay } from '@/domain/rules/questRules';
import { formatEventSummary } from '@/lib/formatters';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/primitives';
import { HabitCompletionControl } from '@/features/habits/HabitCompletionControl';
import { HabitFormDialog } from '@/features/habits/HabitFormDialog';
import { QuestCard } from '@/features/quests/QuestCard';
import { QuestFormDialog } from '@/features/quests/QuestFormDialog';
import { QuestGroupCard } from '@/features/quests/QuestGroupCard';
import { DailyReviewDialog } from '@/features/reviews/DailyReviewDialog';

interface DashboardPageProps {
  snapshot: AscendSnapshot;
}

export function DashboardPage({ snapshot }: DashboardPageProps) {
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [questModalOpen, setQuestModalOpen] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [restPending, setRestPending] = useState(false);

  const { profile, settings, currentDayKey, levelProgress, streaks } = snapshot;

  const journeyDay = profile ? getJourneyDayNumber(currentDayKey, profile.journeyStartDate) : 1;

  const todayRecord = snapshot.dailyRecords.find((r) => r.dayKey === currentDayKey);
  const todayReview = snapshot.dailyReviews.find((r) => r.dayKey === currentDayKey);
  const todayXp = todayRecord?.xpEarned ?? 0;

  const categoriesById = useMemo(
    () => new Map(snapshot.categories.map((c) => [c.id, c])),
    [snapshot.categories]
  );

  const questsById = useMemo(
    () => new Map(snapshot.quests.map((q) => [q.id, q])),
    [snapshot.quests]
  );

  const dueHabits = useMemo(
    () =>
      snapshot.habits
        .filter((h) => h.status === 'active' && isHabitScheduledOnDay(h, currentDayKey))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [snapshot.habits, currentDayKey]
  );

  const completedHabitsTodayCount = useMemo(
    () =>
      dueHabits.filter((h) =>
        snapshot.habitCompletions.some(
          (c) => c.habitId === h.id && c.ascensionDayKey === currentDayKey && c.status === 'valid'
        )
      ).length,
    [dueHabits, snapshot.habitCompletions, currentDayKey]
  );

  const activeQuests = useMemo(
    () =>
      snapshot.quests
        .filter((q) => q.status === 'active')
        .sort((a, b) => {
          if (a.type !== b.type) return a.type === 'daily' ? -1 : 1;
          return a.title.localeCompare(b.title);
        }),
    [snapshot.quests]
  );

  const completedQuestsTodayCount = useMemo(
    () =>
      snapshot.questCompletions.filter(
        (c) => c.ascensionDayKey === currentDayKey && c.status === 'valid'
      ).length,
    [snapshot.questCompletions, currentDayKey]
  );

  const remainingQuestsTodayCount = useMemo(
    () =>
      activeQuests.filter(
        (q) => !isQuestCompletedForDay(q, snapshot.questCompletions, currentDayKey)
      ).length,
    [activeQuests, snapshot.questCompletions, currentDayKey]
  );

  const activeGroups = useMemo(
    () => snapshot.questGroups.filter((g) => g.status === 'active'),
    [snapshot.questGroups]
  );

  const recentEvents = useMemo(
    () =>
      snapshot.activityEvents
        .slice()
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
        .slice(0, 6),
    [snapshot.activityEvents]
  );

  const handleToggleRestDay = async () => {
    setRestPending(true);
    try {
      const updated = await ascendClient.toggleRestDay(currentDayKey);
      toast.info(
        updated.isRestDay
          ? `Marked ${currentDayKey} as a planned rest day.`
          : `Cleared rest day status for ${currentDayKey}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update rest day.');
    } finally {
      setRestPending(false);
    }
  };

  const greetingName = profile?.displayName ? `, ${profile.displayName}` : '';

  return (
    <div className="space-y-6">
      {/* Top Status & Quick Actions */}
      <header className="ascend-panel p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[var(--text-primary)]">
              Welcome back{greetingName}
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              {formatDayKeyHuman(currentDayKey)} ·{' '}
              <span className="font-mono-tabular">
                {journeyDay > 0 ? `Journey Day ${journeyDay}` : 'Pre-journey'}
              </span>{' '}
              · Boundary {settings.dayBoundaryTime} ({settings.timezone})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setHabitModalOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Habit
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setQuestModalOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Quest
            </Button>
            <Button size="sm" onClick={() => setReviewModalOpen(true)}>
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              {todayReview ? 'Edit Daily Review' : 'Daily Review'}
            </Button>
          </div>
        </div>

        {/* Character Progression Bar */}
        <div className="ascend-panel-elevated p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent">Level {levelProgress.level}</Badge>
              <Badge variant="accent">{levelProgress.rank}-Rank</Badge>
              <span className="font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
                {levelProgress.totalXp} Total XP
              </span>
            </div>
            <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
              {levelProgress.isMaxLevel
                ? 'Maximum V1 Level Reached (100)'
                : `${levelProgress.xpIntoCurrentLevel} / ${levelProgress.xpRequiredForNextLevel} XP to Level ${levelProgress.level + 1} (${levelProgress.progressPercent}%)`}
            </span>
          </div>
          <Progress
            value={levelProgress.progressPercent}
            aria-label="Character level XP progress"
          />
        </div>

        {/* Today Metrics Strip */}
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="ascend-panel-elevated p-3.5 space-y-1">
            <div className="text-xs text-[var(--text-muted)]">Today's XP</div>
            <div className="font-mono-tabular text-xl font-bold text-[var(--accent-primary)]">
              {todayXp} XP
            </div>
          </div>

          <div className="ascend-panel-elevated p-3.5 space-y-1">
            <div className="text-xs text-[var(--text-muted)]">Habits Today</div>
            <div className="font-mono-tabular text-xl font-bold text-[var(--text-primary)]">
              {completedHabitsTodayCount} / {dueHabits.length}
            </div>
          </div>

          <div className="ascend-panel-elevated p-3.5 space-y-1">
            <div className="text-xs text-[var(--text-muted)]">Quests Today</div>
            <div className="font-mono-tabular text-xl font-bold text-[var(--text-primary)]">
              {completedQuestsTodayCount} done · {remainingQuestsTodayCount} left
            </div>
          </div>

          <div className="ascend-panel-elevated p-3.5 flex items-center justify-between gap-2">
            <div className="space-y-1">
              <div className="text-xs text-[var(--text-muted)]">Overall Streak</div>
              <div className="font-mono-tabular text-xl font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                {streaks.currentStreak}d
              </div>
            </div>
            <Button
              variant={todayRecord?.isRestDay ? 'primary' : 'outline'}
              size="sm"
              disabled={restPending}
              onClick={() => void handleToggleRestDay()}
              title="Planned rest days preserve streaks without fabricating completions"
            >
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              {todayRecord?.isRestDay ? 'Rest: ON' : 'Rest Day'}
            </Button>
          </div>
        </div>

        {/* Today's Qualifying Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-2">
            {todayRecord?.qualifiesForStreak ? (
              <Badge variant="success">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Today Qualifies for Streak
              </Badge>
            ) : todayRecord?.isRestDay ? (
              <Badge variant="rest">
                <Moon className="h-3 w-3" aria-hidden="true" />
                Planned Rest Day Active
              </Badge>
            ) : (
              <Badge>In Progress — Complete an activity to qualify today</Badge>
            )}
          </div>
          <Link
            to="/calendar"
            className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline underline-offset-4"
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            Open Calendar
          </Link>
        </div>
      </header>

      {/* Empty State Onboarding Guide when no habits/quests exist yet */}
      {snapshot.habits.length === 0 && snapshot.quests.length === 0 ? (
        <section className="ascend-panel p-8 text-center space-y-4">
          <Sparkles className="h-8 w-8 text-[var(--accent-primary)] mx-auto" aria-hidden="true" />
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Your 2027 progression starts with your first real action
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              ASCEND never invents sample stats or fake history. Add a repeatable habit (like
              reading, strength training, or sleep discipline) or create a quest to begin earning
              verified XP and building your streak.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Button onClick={() => setHabitModalOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add First Habit
            </Button>
            <Button variant="secondary" onClick={() => setQuestModalOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add First Quest
            </Button>
          </div>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Today's Due Habits */}
          <section className="space-y-3" aria-labelledby="dash-habits-heading">
            <div className="flex items-center justify-between">
              <h2
                id="dash-habits-heading"
                className="text-base font-semibold text-[var(--text-primary)]"
              >
                Today's Habits ({dueHabits.length})
              </h2>
              <Link
                to="/habits"
                className="text-xs text-[var(--accent-primary)] hover:underline underline-offset-4"
              >
                Manage Habits
              </Link>
            </div>

            {dueHabits.length === 0 ? (
              <div className="ascend-panel p-4 text-sm text-[var(--text-secondary)]">
                No active habits scheduled for today.
              </div>
            ) : (
              <ul className="space-y-2.5">
                {dueHabits.map((habit) => {
                  const cat = categoriesById.get(habit.categoryId);
                  return (
                    <li key={habit.id} className="ascend-panel p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/habits/${habit.id}`}
                            className="text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] hover:underline underline-offset-4"
                          >
                            {habit.name}
                          </Link>
                          {cat && <Badge>{cat.name}</Badge>}
                          <Badge variant="accent">{habit.primaryAttributeCode}</Badge>
                        </div>
                        {habit.trackingType !== 'binary' && (
                          <span className="text-xs font-mono-tabular text-[var(--text-muted)]">
                            Target: {habit.targetValue} {habit.targetUnit}
                          </span>
                        )}
                      </div>
                      <HabitCompletionControl
                        habit={habit}
                        completions={snapshot.habitCompletions}
                        dayKey={currentDayKey}
                        soundEnabled={settings.soundEnabled}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Active Quests */}
          <section className="space-y-3" aria-labelledby="dash-quests-heading">
            <div className="flex items-center justify-between">
              <h2
                id="dash-quests-heading"
                className="text-base font-semibold text-[var(--text-primary)]"
              >
                Active Quests ({activeQuests.length})
              </h2>
              <Link
                to="/quests"
                className="text-xs text-[var(--accent-primary)] hover:underline underline-offset-4"
              >
                Manage Quests
              </Link>
            </div>

            {activeQuests.length === 0 ? (
              <div className="ascend-panel p-4 text-sm text-[var(--text-secondary)]">
                No active quests right now.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeQuests.slice(0, 6).map((quest) => {
                  const dailyProg = snapshot.questDailyChecklistProgress.find(
                    (p) => p.questId === quest.id && p.ascensionDayKey === currentDayKey
                  );
                  return (
                    <QuestCard
                      key={quest.id}
                      quest={quest}
                      category={categoriesById.get(quest.categoryId)}
                      checklistItems={snapshot.questChecklistItems}
                      dailyChecklistProgress={dailyProg}
                      completions={snapshot.questCompletions}
                      dayKey={currentDayKey}
                      soundEnabled={settings.soundEnabled}
                      compact
                    />
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Active Quest Groups */}
      {activeGroups.length > 0 && (
        <section className="space-y-3" aria-labelledby="dash-groups-heading">
          <div className="flex items-center justify-between">
            <h2
              id="dash-groups-heading"
              className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2"
            >
              <Award className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
              Quest Groups
            </h2>
            <Link
              to="/quests"
              className="text-xs text-[var(--accent-primary)] hover:underline underline-offset-4"
            >
              View All Groups
            </Link>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {activeGroups.map((group) => (
              <QuestGroupCard
                key={group.id}
                group={group}
                category={categoriesById.get(group.categoryId)}
                progress={computeQuestGroupProgress(
                  group,
                  snapshot.questGroupItems,
                  questsById,
                  snapshot.questCompletions,
                  snapshot.questGroupBonusAwards,
                  currentDayKey
                )}
              />
            ))}
          </div>
        </section>
      )}

      {/* Recent Essential Activity */}
      <section className="ascend-panel p-4 space-y-3" aria-labelledby="dash-recent-heading">
        <div className="flex items-center justify-between">
          <h2
            id="dash-recent-heading"
            className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2"
          >
            <Activity className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            Recent Activity
          </h2>
          <Link
            to="/history"
            className="text-xs text-[var(--accent-primary)] hover:underline underline-offset-4"
          >
            Full Event Log
          </Link>
        </div>

        {recentEvents.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No recorded events yet.</p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {recentEvents.map((ev) => (
              <li
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
              >
                <span className="text-[var(--text-primary)] font-medium">
                  {formatEventSummary(ev)}
                </span>
                <span className="font-mono-tabular text-[var(--text-muted)]">
                  {ev.ascensionDayKey ? `${ev.ascensionDayKey} · ` : ''}
                  {formatTimestampInZone(ev.occurredAt, ev.timezone, ev.exactTimeKnown !== false)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <HabitFormDialog
        open={habitModalOpen}
        onOpenChange={setHabitModalOpen}
        categories={snapshot.categories}
        defaultStartDate={currentDayKey}
      />

      <QuestFormDialog
        open={questModalOpen}
        onOpenChange={setQuestModalOpen}
        categories={snapshot.categories}
      />

      <DailyReviewDialog
        open={reviewModalOpen}
        onOpenChange={setReviewModalOpen}
        dayKey={currentDayKey}
        snapshot={snapshot}
      />
    </div>
  );
}
