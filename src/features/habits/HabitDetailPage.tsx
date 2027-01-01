import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Archive, Flame, Pause, Pencil, Play, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';

import { ascendClient, type AscendSnapshot } from '@/data/repositories/ascendClient';
import {
  addCalendarDays,
  formatDayKeyCompact,
  formatTimestampInZone,
} from '@/domain/dates/ascendDates';
import { computeHabitStreak } from '@/domain/rules/habitRules';
import type { HabitCompletionRecord } from '@/domain/types';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { formatHabitFrequency } from '@/lib/formatters';
import { HabitCompletionControl } from './HabitCompletionControl';
import { HabitFormDialog } from './HabitFormDialog';

interface HabitDetailPageProps {
  snapshot: AscendSnapshot;
}

export function HabitDetailPage({ snapshot }: HabitDetailPageProps) {
  const { id } = useParams<{ id: string }>();
  const [editOpen, setEditOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<HabitCompletionRecord | null>(null);
  const { playCue } = useSoundEffects(snapshot.settings.soundEnabled);

  const habit = snapshot.habits.find((h) => h.id === id);

  const completionsForHabit = useMemo(
    () =>
      snapshot.habitCompletions
        .filter((c) => c.habitId === id)
        .sort(
          (a, b) =>
            b.ascensionDayKey.localeCompare(a.ascensionDayKey) ||
            b.recordedAt.localeCompare(a.recordedAt)
        ),
    [snapshot.habitCompletions, id]
  );

  const validDaySet = useMemo(
    () =>
      new Set(
        completionsForHabit.filter((c) => c.status === 'valid').map((c) => c.ascensionDayKey)
      ),
    [completionsForHabit]
  );

  // Last 56 days calendar history strip
  const historyDays = useMemo(() => {
    const days: string[] = [];
    for (let i = 55; i >= 0; i--) {
      days.push(addCalendarDays(snapshot.currentDayKey, -i));
    }
    return days;
  }, [snapshot.currentDayKey]);

  if (!habit) {
    return (
      <div className="ascend-panel p-6 space-y-3">
        <h1 className="text-lg font-semibold text-[var(--text-primary)]">Habit Not Found</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          This habit ID does not exist in your local database.
        </p>
        <Button asChild variant="secondary">
          <Link to="/habits">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Habits
          </Link>
        </Button>
      </div>
    );
  }

  const category = snapshot.categories.find((c) => c.id === habit.categoryId);
  const streak = computeHabitStreak(habit, snapshot.habitCompletions, snapshot.currentDayKey);

  const handleReverse = async () => {
    if (!reverseTarget) return;
    const res = await ascendClient.reverseHabitCompletion(
      reverseTarget.id,
      'Reversed from habit detail'
    );
    playCue('reverse');
    toast.info(`Reversed completion on ${res.correctedDayKey} (-${res.reversedAmount} XP).`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            to="/habits"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All Habits
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              {habit.name}
            </h1>
            <Badge variant={habit.status === 'active' ? 'success' : 'default'}>
              {habit.status}
            </Badge>
            {category && <Badge>{category.name}</Badge>}
          </div>
          {habit.description && (
            <p className="text-sm text-[var(--text-secondary)]">{habit.description}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
          {habit.status === 'active' ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void ascendClient.changeHabitStatus(habit.id, 'paused')}
            >
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              Pause
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void ascendClient.changeHabitStatus(habit.id, 'active')}
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Activate
            </Button>
          )}
          {habit.status !== 'archived' && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void ascendClient.changeHabitStatus(habit.id, 'archived')}
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              Archive
            </Button>
          )}
        </div>
      </div>

      {habit.status === 'active' && (
        <section className="ascend-panel p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Today ({snapshot.currentDayKey})
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {formatHabitFrequency(habit)} ·{' '}
              {habit.trackingType === 'binary'
                ? 'Binary check-in'
                : `Target: ${habit.targetValue} ${habit.targetUnit}`}
            </p>
          </div>
          <HabitCompletionControl
            habit={habit}
            completions={snapshot.habitCompletions}
            dayKey={snapshot.currentDayKey}
            soundEnabled={snapshot.settings.soundEnabled}
          />
        </section>
      )}

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="ascend-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)]">Current Streak</div>
          <div className="font-mono-tabular text-2xl font-bold text-[var(--text-primary)] flex items-center gap-1.5">
            <Flame className="h-5 w-5 text-[var(--accent-primary)]" aria-hidden="true" />
            {streak.currentStreak} {streak.unitLabel}
          </div>
        </div>
        <div className="ascend-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)]">Best Streak</div>
          <div className="font-mono-tabular text-2xl font-bold text-[var(--text-primary)]">
            {streak.bestStreak} {streak.unitLabel}
          </div>
        </div>
        <div className="ascend-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)]">Total Completions</div>
          <div className="font-mono-tabular text-2xl font-bold text-[var(--text-primary)]">
            {streak.totalCompletions}
          </div>
        </div>
        <div className="ascend-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)]">Reward &amp; Attributes</div>
          <div className="font-mono-tabular text-sm font-semibold text-[var(--accent-primary)]">
            +{habit.xpReward} XP · {habit.primaryAttributeCode}
            {habit.secondaryAttributeCode ? ` + ${habit.secondaryAttributeCode}` : ''}
          </div>
        </div>
      </div>

      <section className="ascend-panel p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            8-Week Completion History
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            {formatDayKeyCompact(historyDays[0])} –{' '}
            {formatDayKeyCompact(historyDays[historyDays.length - 1])}
          </span>
        </div>
        <div
          className="grid grid-cols-14 sm:grid-cols-28 gap-1.5"
          role="list"
          aria-label="Last 56 days habit completion grid"
        >
          {historyDays.map((day) => {
            const done = validDaySet.has(day);
            const isToday = day === snapshot.currentDayKey;
            return (
              <div
                key={day}
                role="listitem"
                title={`${day}: ${done ? 'Completed' : 'No completion'}`}
                aria-label={`${day}: ${done ? 'Completed' : 'No completion'}`}
                className={`h-5 rounded-sm border ${
                  done
                    ? 'bg-[var(--status-success)] border-[var(--status-success)]'
                    : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)]'
                } ${isToday ? 'ring-1 ring-[var(--accent-primary)]' : ''}`}
              />
            );
          })}
        </div>
      </section>

      <section className="ascend-panel p-4 space-y-3">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          Completion Records ({completionsForHabit.length})
        </h2>
        {completionsForHabit.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            No completions recorded for this habit yet.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {completionsForHabit.map((comp) => (
              <li
                key={comp.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                      {comp.ascensionDayKey}
                    </span>
                    <Badge variant={comp.status === 'valid' ? 'success' : 'danger'}>
                      {comp.status === 'valid' ? `+${comp.xpAwardedSnapshot} XP` : 'Reversed'}
                    </Badge>
                    {comp.unitSnapshot && (
                      <span className="text-xs text-[var(--text-secondary)] font-mono-tabular">
                        {comp.value} {comp.unitSnapshot}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    Occurred:{' '}
                    {formatTimestampInZone(comp.occurredAt, comp.timezone, comp.exactTimeKnown)}
                    {comp.note ? ` · ${comp.note}` : ''}
                  </p>
                </div>

                {comp.status === 'valid' && (
                  <Button variant="ghost" size="sm" onClick={() => setReverseTarget(comp)}>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reverse
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <HabitFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        categories={snapshot.categories}
        defaultStartDate={snapshot.currentDayKey}
        editingHabit={habit}
      />

      <ConfirmDialog
        open={Boolean(reverseTarget)}
        onOpenChange={(open) => {
          if (!open) setReverseTarget(null);
        }}
        title="Reverse Habit Completion"
        description={
          reverseTarget
            ? `Reverse completion on ${reverseTarget.ascensionDayKey} (-${reverseTarget.xpAwardedSnapshot} XP)? The original entry stays in your audit history.`
            : ''
        }
        confirmLabel="Reverse Completion"
        destructive
        onConfirm={handleReverse}
      />
    </div>
  );
}
