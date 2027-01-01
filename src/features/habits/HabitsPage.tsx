import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, Flame, Pause, Pencil, Play, Plus } from 'lucide-react';
import { toast } from 'sonner';

import { ascendClient, type AscendSnapshot } from '@/data/repositories/ascendClient';
import { ATTRIBUTE_DEFINITIONS } from '@/domain/progression/progressionConfig';
import { computeHabitStreak } from '@/domain/rules/habitRules';
import type { HabitRecord } from '@/domain/types';
import { formatHabitFrequency } from '@/lib/formatters';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/form-controls';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives';
import { HabitCompletionControl } from './HabitCompletionControl';
import { HabitFormDialog } from './HabitFormDialog';

interface HabitsPageProps {
  snapshot: AscendSnapshot;
}

export function HabitsPage({ snapshot }: HabitsPageProps) {
  const [statusTab, setStatusTab] = useState<'active' | 'paused' | 'archived'>('active');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [attrFilter, setAttrFilter] = useState<string>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<HabitRecord | null>(null);

  const categoriesById = useMemo(
    () => new Map(snapshot.categories.map((c) => [c.id, c])),
    [snapshot.categories]
  );

  const filteredHabits = useMemo(() => {
    return snapshot.habits
      .filter((h) => h.status === statusTab)
      .filter((h) => (categoryFilter === 'all' ? true : h.categoryId === categoryFilter))
      .filter((h) =>
        attrFilter === 'all'
          ? true
          : h.primaryAttributeCode === attrFilter || h.secondaryAttributeCode === attrFilter
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [snapshot.habits, statusTab, categoryFilter, attrFilter]);

  const handleStatusChange = async (
    habit: HabitRecord,
    nextStatus: 'active' | 'paused' | 'archived'
  ) => {
    try {
      await ascendClient.changeHabitStatus(habit.id, nextStatus);
      toast.success(`Habit "${habit.name}" marked ${nextStatus}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update habit status.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
            Habits
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Repeatable behaviours tracked by your configured frequency and target rules.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingHabit(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Habit
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={statusTab} onValueChange={(v) => setStatusTab(v as typeof statusTab)}>
          <TabsList>
            <TabsTrigger value="active">
              Active ({snapshot.habits.filter((h) => h.status === 'active').length})
            </TabsTrigger>
            <TabsTrigger value="paused">
              Paused ({snapshot.habits.filter((h) => h.status === 'paused').length})
            </TabsTrigger>
            <TabsTrigger value="archived">
              Archived ({snapshot.habits.filter((h) => h.status === 'archived').length})
            </TabsTrigger>
          </TabsList>
          <TabsContent value={statusTab} className="hidden" />
        </Tabs>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Filter habits by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-40 min-h-9 h-9 text-xs"
          >
            <option value="all">All Categories</option>
            {snapshot.categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter habits by attribute"
            value={attrFilter}
            onChange={(e) => setAttrFilter(e.target.value)}
            className="w-40 min-h-9 h-9 text-xs"
          >
            <option value="all">All Attributes</option>
            {ATTRIBUTE_DEFINITIONS.map((attr) => (
              <option key={attr.code} value={attr.code}>
                {attr.code} — {attr.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {filteredHabits.length === 0 ? (
        <section className="ascend-panel p-8 text-center space-y-3">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            No {statusTab} habits match these filters
          </h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            {statusTab === 'active'
              ? 'Create a daily, weekly, or interval habit to build consistent XP and streaks.'
              : `No habits are currently ${statusTab}.`}
          </p>
          {statusTab === 'active' && (
            <Button
              onClick={() => {
                setEditingHabit(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create First Habit
            </Button>
          )}
        </section>
      ) : (
        <ul className="space-y-3">
          {filteredHabits.map((habit) => {
            const cat = categoriesById.get(habit.categoryId);
            const streak = computeHabitStreak(
              habit,
              snapshot.habitCompletions,
              snapshot.currentDayKey
            );

            return (
              <li key={habit.id} className="ascend-panel p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/habits/${habit.id}`}
                        className="text-base font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] underline-offset-4 hover:underline"
                      >
                        {habit.name}
                      </Link>
                      {cat && <Badge>{cat.name}</Badge>}
                      <Badge variant="accent">
                        {habit.primaryAttributeCode}
                        {habit.secondaryAttributeCode ? ` + ${habit.secondaryAttributeCode}` : ''}
                      </Badge>
                      <Badge>
                        {formatHabitFrequency(habit)}
                        {habit.trackingType !== 'binary'
                          ? ` · ${habit.targetValue} ${habit.targetUnit}`
                          : ''}
                      </Badge>
                    </div>
                    {habit.description && (
                      <p className="text-xs text-[var(--text-secondary)]">{habit.description}</p>
                    )}
                    <p className="text-xs text-[var(--text-muted)] font-mono-tabular flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Flame
                          className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                          aria-hidden="true"
                        />
                        Streak: {streak.currentStreak} {streak.unitLabel} (Best {streak.bestStreak})
                      </span>
                      <span>Completions: {streak.totalCompletions}</span>
                      {(habit.frequencyConfig.type === 'times_per_week' ||
                        habit.frequencyConfig.type === 'weekly_target' ||
                        habit.frequencyConfig.type === 'monthly_target') && (
                        <span>
                          Current period: {streak.periodCompletedCount}/{streak.periodTargetCount}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Edit ${habit.name}`}
                      onClick={() => {
                        setEditingHabit(habit);
                        setFormOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>

                    {habit.status === 'active' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Pause ${habit.name}`}
                        onClick={() => void handleStatusChange(habit, 'paused')}
                      >
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        Pause
                      </Button>
                    )}

                    {habit.status !== 'active' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Resume ${habit.name}`}
                        onClick={() => void handleStatusChange(habit, 'active')}
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Activate
                      </Button>
                    )}

                    {habit.status !== 'archived' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Archive ${habit.name}`}
                        onClick={() => void handleStatusChange(habit, 'archived')}
                      >
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        Archive
                      </Button>
                    )}
                  </div>
                </div>

                {habit.status === 'active' && (
                  <div className="pt-2 border-t border-[var(--border-subtle)]">
                    <HabitCompletionControl
                      habit={habit}
                      completions={snapshot.habitCompletions}
                      dayKey={snapshot.currentDayKey}
                      soundEnabled={snapshot.settings.soundEnabled}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <HabitFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        categories={snapshot.categories}
        defaultStartDate={snapshot.currentDayKey}
        editingHabit={editingHabit}
      />
    </div>
  );
}
