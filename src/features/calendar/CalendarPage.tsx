import { useMemo, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Moon, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';

import { ascendClient, type AscendSnapshot } from '@/data/repositories/ascendClient';
import {
  formatDayKeyHuman,
  formatDayKeyFromParts,
  formatTimestampInZone,
  getCalendarWeekday,
  getDaysInCalendarMonth,
} from '@/domain/dates/ascendDates';
import type { HabitCompletionRecord, QuestCompletionRecord } from '@/domain/types';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { formatEventSummary } from '@/lib/formatters';
import { DailyReviewDialog } from '@/features/reviews/DailyReviewDialog';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface CalendarPageProps {
  snapshot: AscendSnapshot;
}

export function CalendarPage({ snapshot }: CalendarPageProps) {
  const [initYear, initMonth] = snapshot.currentDayKey.split('-').map(Number);
  const [viewYear, setViewYear] = useState(initYear);
  const [viewMonth1, setViewMonth1] = useState(initMonth);
  const [selectedDayKey, setSelectedDayKey] = useState(snapshot.currentDayKey);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reverseHabit, setReverseHabit] = useState<HabitCompletionRecord | null>(null);
  const [reverseQuest, setReverseQuest] = useState<QuestCompletionRecord | null>(null);
  const { playCue } = useSoundEffects(snapshot.settings.soundEnabled);

  const dailyRecordsByDay = useMemo(
    () => new Map(snapshot.dailyRecords.map((r) => [r.dayKey, r])),
    [snapshot.dailyRecords]
  );

  const firstWeekday = getCalendarWeekday(formatDayKeyFromParts(viewYear, viewMonth1, 1));
  const daysInMonth = getDaysInCalendarMonth(viewYear, viewMonth1 - 1);

  const monthCells = useMemo(() => {
    const items: Array<string | null> = [];
    for (let i = 0; i < firstWeekday; i++) items.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      items.push(formatDayKeyFromParts(viewYear, viewMonth1, d));
    }
    return items;
  }, [firstWeekday, daysInMonth, viewYear, viewMonth1]);

  const prevMonth = () => {
    if (viewMonth1 === 1) {
      setViewYear((y) => y - 1);
      setViewMonth1(12);
    } else {
      setViewMonth1((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth1 === 12) {
      setViewYear((y) => y + 1);
      setViewMonth1(1);
    } else {
      setViewMonth1((m) => m + 1);
    }
  };

  const jumpToToday = () => {
    const [y, m] = snapshot.currentDayKey.split('-').map(Number);
    setViewYear(y);
    setViewMonth1(m);
    setSelectedDayKey(snapshot.currentDayKey);
  };

  const selectedRecord = dailyRecordsByDay.get(selectedDayKey);
  const selectedReview = snapshot.dailyReviews.find((r) => r.dayKey === selectedDayKey);

  const selectedHabitCompletions = useMemo(
    () =>
      snapshot.habitCompletions
        .filter((c) => c.ascensionDayKey === selectedDayKey)
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)),
    [snapshot.habitCompletions, selectedDayKey]
  );

  const selectedQuestCompletions = useMemo(
    () =>
      snapshot.questCompletions
        .filter((c) => c.ascensionDayKey === selectedDayKey)
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)),
    [snapshot.questCompletions, selectedDayKey]
  );

  const selectedDayEvents = useMemo(
    () =>
      snapshot.activityEvents
        .filter((e) => e.ascensionDayKey === selectedDayKey)
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)),
    [snapshot.activityEvents, selectedDayKey]
  );

  const handleToggleRest = async () => {
    try {
      const updated = await ascendClient.toggleRestDay(selectedDayKey);
      toast.info(
        updated.isRestDay
          ? `Marked ${selectedDayKey} as planned rest day.`
          : `Cleared rest day status on ${selectedDayKey}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to toggle rest day.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
            Calendar
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Logical ASCEND days based on your stored completions, XP, and daily reviews.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={prevMonth} aria-label="Previous month">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Prev
          </Button>
          <Button variant="secondary" size="sm" onClick={jumpToToday}>
            Today
          </Button>
          <Button variant="secondary" size="sm" onClick={nextMonth} aria-label="Next month">
            Next
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Month Grid */}
        <section
          className="ascend-panel p-4 space-y-4 lg:col-span-2"
          aria-labelledby="cal-month-heading"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="cal-month-heading" className="text-lg font-semibold text-[var(--text-primary)]">
              {MONTH_NAMES[viewMonth1 - 1]} {viewYear}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--status-success)]" />
                Qualified
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--status-rest)]" />
                Rest Day
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm border border-[var(--border-strong)]" />
                Empty
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAY_SHORT.map((wd) => (
              <div
                key={wd}
                className="py-1 text-center text-xs font-medium text-[var(--text-muted)]"
              >
                {wd}
              </div>
            ))}

            {monthCells.map((dayKey, idx) => {
              if (!dayKey) {
                return <div key={`empty-${idx}`} className="min-h-16" aria-hidden="true" />;
              }

              const rec = dailyRecordsByDay.get(dayKey);
              const dayNum = Number(dayKey.slice(-2));
              const isSelected = dayKey === selectedDayKey;
              const isToday = dayKey === snapshot.currentDayKey;
              const qualified = Boolean(rec?.qualifiesForStreak);
              const isRest = Boolean(rec?.isRestDay);
              const totalCount = (rec?.completedHabitCount ?? 0) + (rec?.completedQuestCount ?? 0);

              const statusDesc = qualified
                ? `Qualified, ${rec?.xpEarned ?? 0} XP`
                : isRest
                  ? 'Planned rest day'
                  : totalCount > 0
                    ? `${totalCount} completions`
                    : 'No qualifying activity';

              return (
                <button
                  key={dayKey}
                  type="button"
                  onClick={() => setSelectedDayKey(dayKey)}
                  aria-label={`${formatDayKeyHuman(dayKey)} — ${statusDesc}`}
                  aria-pressed={isSelected}
                  className={cn(
                    'min-h-16 rounded-md border p-1.5 text-left flex flex-col justify-between transition-colors cursor-pointer',
                    qualified
                      ? 'border-[var(--status-success)] bg-[var(--status-success-bg)]'
                      : isRest
                        ? 'border-[var(--status-rest)] bg-[var(--status-rest-bg)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]',
                    isSelected && 'ring-2 ring-[var(--accent-primary)]',
                    isToday && !isSelected && 'border-[var(--accent-primary)]'
                  )}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
                      {dayNum}
                    </span>
                    {isToday && (
                      <span className="text-[10px] font-semibold text-[var(--accent-primary)]">
                        Now
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                    {rec && rec.xpEarned > 0 ? `+${rec.xpEarned} XP` : isRest ? 'REST' : '—'}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Day Detail Panel */}
        <aside className="ascend-panel p-4 space-y-4" aria-label="Selected day details">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                {formatDayKeyHuman(selectedDayKey)}
              </h2>
              <p className="text-xs font-mono-tabular text-[var(--text-muted)]">{selectedDayKey}</p>
            </div>
            <div className="flex items-center gap-1.5">
              {selectedRecord?.qualifiesForStreak ? (
                <Badge variant="success">Qualified</Badge>
              ) : selectedRecord?.isRestDay ? (
                <Badge variant="rest">Rest Day</Badge>
              ) : (
                <Badge>No Activity</Badge>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="ascend-panel-elevated p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">XP Earned</div>
              <div className="font-mono-tabular text-sm font-bold text-[var(--accent-primary)]">
                {selectedRecord?.xpEarned ?? 0}
              </div>
            </div>
            <div className="ascend-panel-elevated p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">Habits</div>
              <div className="font-mono-tabular text-sm font-bold text-[var(--text-primary)]">
                {selectedRecord?.completedHabitCount ?? 0}
              </div>
            </div>
            <div className="ascend-panel-elevated p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">Quests</div>
              <div className="font-mono-tabular text-sm font-bold text-[var(--text-primary)]">
                {selectedRecord?.completedQuestCount ?? 0}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant={selectedRecord?.isRestDay ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => void handleToggleRest()}
            >
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              {selectedRecord?.isRestDay ? 'Rest Day: ON' : 'Mark Rest Day'}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setReviewOpen(true)}>
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              {selectedReview ? 'Edit Review' : 'Add Review'}
            </Button>
          </div>

          {/* Completed Habits & Quests */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Completed Activities
            </h3>
            {selectedHabitCompletions.length === 0 && selectedQuestCompletions.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                No habit or quest completions recorded on this date.
              </p>
            ) : (
              <ul className="space-y-2">
                {selectedHabitCompletions.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2 text-xs"
                  >
                    <div>
                      <div className="font-medium text-[var(--text-primary)]">
                        {c.habitNameSnapshot}{' '}
                        {c.status === 'reversed' && <Badge variant="danger">Reversed</Badge>}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {formatTimestampInZone(c.occurredAt, c.timezone, c.exactTimeKnown)}
                      </div>
                    </div>
                    {c.status === 'valid' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Reverse ${c.habitNameSnapshot}`}
                        onClick={() => setReverseHabit(c)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    )}
                  </li>
                ))}
                {selectedQuestCompletions.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2 text-xs"
                  >
                    <div>
                      <div className="font-medium text-[var(--text-primary)]">
                        {c.questTitleSnapshot}{' '}
                        {c.status === 'reversed' && <Badge variant="danger">Reversed</Badge>}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {formatTimestampInZone(c.occurredAt, c.timezone, c.exactTimeKnown)}
                      </div>
                    </div>
                    {c.status === 'valid' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Reverse ${c.questTitleSnapshot}`}
                        onClick={() => setReverseQuest(c)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Daily Review Preview */}
          {selectedReview && (
            <div className="space-y-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-xs">
              <div className="font-semibold text-[var(--text-primary)]">Daily Review</div>
              {selectedReview.wentWell && (
                <p className="text-[var(--text-secondary)]">
                  <strong>Went well:</strong> {selectedReview.wentWell}
                </p>
              )}
              {selectedReview.learned && (
                <p className="text-[var(--text-secondary)]">
                  <strong>Learned:</strong> {selectedReview.learned}
                </p>
              )}
              {selectedReview.tomorrowFocus && (
                <p className="text-[var(--text-secondary)]">
                  <strong>Next focus:</strong> {selectedReview.tomorrowFocus}
                </p>
              )}
              {(selectedReview.mood || selectedReview.energy) && (
                <p className="text-[var(--text-muted)]">
                  Mood: {selectedReview.mood || '—'} · Energy: {selectedReview.energy || '—'}
                </p>
              )}
            </div>
          )}

          {/* Day Events */}
          {selectedDayEvents.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Day Events ({selectedDayEvents.length})
              </h3>
              <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                {selectedDayEvents.slice(0, 8).map((ev) => (
                  <li key={ev.id} className="truncate">
                    • {formatEventSummary(ev)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      <DailyReviewDialog
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        dayKey={selectedDayKey}
        snapshot={snapshot}
      />

      <ConfirmDialog
        open={Boolean(reverseHabit)}
        onOpenChange={(o) => !o && setReverseHabit(null)}
        title="Reverse Habit Completion"
        description={
          reverseHabit
            ? `Reverse "${reverseHabit.habitNameSnapshot}" on ${selectedDayKey} (-${reverseHabit.xpAwardedSnapshot} XP)?`
            : ''
        }
        confirmLabel="Reverse"
        destructive
        onConfirm={async () => {
          if (!reverseHabit) return;
          const res = await ascendClient.reverseHabitCompletion(reverseHabit.id);
          playCue('reverse');
          toast.info(`Reversed (-${res.reversedAmount} XP).`);
        }}
      />

      <ConfirmDialog
        open={Boolean(reverseQuest)}
        onOpenChange={(o) => !o && setReverseQuest(null)}
        title="Reverse Quest Completion"
        description={
          reverseQuest
            ? `Reverse "${reverseQuest.questTitleSnapshot}" on ${selectedDayKey} (-${reverseQuest.xpAwardedSnapshot} XP)?`
            : ''
        }
        confirmLabel="Reverse"
        destructive
        onConfirm={async () => {
          if (!reverseQuest) return;
          const res = await ascendClient.reverseQuestCompletion(reverseQuest.id);
          playCue('reverse');
          toast.info(`Reversed (-${res.reversedAmount} XP).`);
        }}
      />
    </div>
  );
}
