import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Flame, Paperclip, Pencil, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';

import { ascendClient, type AscendSnapshot } from '@/data/repositories/ascendClient';
import {
  addCalendarDays,
  formatDayKeyCompact,
  formatTimestampInZone,
} from '@/domain/dates/ascendDates';
import { computeDailyQuestStreak } from '@/domain/rules/questRules';
import type { QuestCompletionRecord } from '@/domain/types';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { QuestCard } from './QuestCard';
import { QuestFormDialog } from './QuestFormDialog';

interface QuestDetailPageProps {
  snapshot: AscendSnapshot;
}

export function QuestDetailPage({ snapshot }: QuestDetailPageProps) {
  const { id } = useParams<{ id: string }>();
  const [editOpen, setEditOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<QuestCompletionRecord | null>(null);
  const { playCue } = useSoundEffects(snapshot.settings.soundEnabled);

  const quest = snapshot.quests.find((q) => q.id === id);

  const completionsForQuest = useMemo(
    () =>
      snapshot.questCompletions
        .filter((c) => c.questId === id)
        .sort(
          (a, b) =>
            b.ascensionDayKey.localeCompare(a.ascensionDayKey) ||
            b.recordedAt.localeCompare(a.recordedAt)
        ),
    [snapshot.questCompletions, id]
  );

  const validDaySet = useMemo(
    () =>
      new Set(
        completionsForQuest.filter((c) => c.status === 'valid').map((c) => c.ascensionDayKey)
      ),
    [completionsForQuest]
  );

  const historyDays = useMemo(() => {
    const days: string[] = [];
    for (let i = 55; i >= 0; i--) {
      days.push(addCalendarDays(snapshot.currentDayKey, -i));
    }
    return days;
  }, [snapshot.currentDayKey]);

  if (!quest) {
    return (
      <div className="ascend-panel p-6 space-y-3">
        <h1 className="text-lg font-semibold text-[var(--text-primary)]">Quest Not Found</h1>
        <Button asChild variant="secondary">
          <Link to="/quests">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Quests
          </Link>
        </Button>
      </div>
    );
  }

  const category = snapshot.categories.find((c) => c.id === quest.categoryId);
  const checklistItems = snapshot.questChecklistItems.filter((i) => i.questId === quest.id);
  const dailyProg = snapshot.questDailyChecklistProgress.find(
    (p) => p.questId === quest.id && p.ascensionDayKey === snapshot.currentDayKey
  );
  const streak = computeDailyQuestStreak(quest, snapshot.questCompletions, snapshot.currentDayKey);
  const validCount = completionsForQuest.filter((c) => c.status === 'valid').length;

  const handleReverse = async () => {
    if (!reverseTarget) return;
    const res = await ascendClient.reverseQuestCompletion(
      reverseTarget.id,
      'Reversed from quest detail'
    );
    playCue('reverse');
    toast.info(`Reversed completion on ${res.correctedDayKey} (-${res.reversedAmount} XP).`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            to="/quests"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All Quests
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
              {quest.title}
            </h1>
            <Badge variant={quest.type === 'daily' ? 'accent' : 'default'}>
              {quest.type === 'daily' ? 'Daily Quest' : 'Goal Quest'}
            </Badge>
            {category && <Badge>{category.name}</Badge>}
          </div>
        </div>

        <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          Edit Quest
        </Button>
      </div>

      <QuestCard
        quest={quest}
        category={category}
        checklistItems={snapshot.questChecklistItems}
        dailyChecklistProgress={dailyProg}
        completions={snapshot.questCompletions}
        dayKey={snapshot.currentDayKey}
        soundEnabled={snapshot.settings.soundEnabled}
        onEdit={() => setEditOpen(true)}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="ascend-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)]">Completion Count</div>
          <div className="font-mono-tabular text-2xl font-bold text-[var(--text-primary)]">
            {validCount}
          </div>
        </div>

        <div className="ascend-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)]">
            {streak ? 'Daily Recurrence Streak' : 'Streak Tracking'}
          </div>
          {streak ? (
            <div className="font-mono-tabular text-2xl font-bold text-[var(--text-primary)] flex items-center gap-1.5">
              <Flame className="h-5 w-5 text-[var(--accent-primary)]" aria-hidden="true" />
              {streak.currentStreak}d (Best {streak.bestStreak}d)
            </div>
          ) : (
            <div className="text-sm text-[var(--text-secondary)]">
              Not applicable for one-off goal quests
            </div>
          )}
        </div>

        <div className="ascend-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)]">Reward &amp; Attributes</div>
          <div className="font-mono-tabular text-sm font-semibold text-[var(--accent-primary)]">
            +{quest.xpReward} XP · {quest.primaryAttributeCode}
            {quest.secondaryAttributeCode ? ` + ${quest.secondaryAttributeCode}` : ''}
          </div>
        </div>
      </div>

      {quest.attachmentMeta && (
        <section className="ascend-panel p-4 space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Paperclip className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Reference: {quest.attachmentMeta.label}</span>
          </div>
          {quest.attachmentMeta.referenceNote && (
            <p className="text-xs text-[var(--text-secondary)]">
              {quest.attachmentMeta.referenceNote}
            </p>
          )}
        </section>
      )}

      {quest.type === 'daily' && (
        <section className="ascend-panel p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              8-Week Completion Calendar
            </h2>
            <span className="text-xs text-[var(--text-muted)]">
              {formatDayKeyCompact(historyDays[0])} –{' '}
              {formatDayKeyCompact(historyDays[historyDays.length - 1])}
            </span>
          </div>
          <div
            className="grid grid-cols-14 sm:grid-cols-28 gap-1.5"
            role="list"
            aria-label="Quest 56-day completion grid"
          >
            {historyDays.map((day) => {
              const done = validDaySet.has(day);
              return (
                <div
                  key={day}
                  role="listitem"
                  title={`${day}: ${done ? 'Completed' : 'Not completed'}`}
                  aria-label={`${day}: ${done ? 'Completed' : 'Not completed'}`}
                  className={`h-5 rounded-sm border ${
                    done
                      ? 'bg-[var(--status-success)] border-[var(--status-success)]'
                      : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)]'
                  }`}
                />
              );
            })}
          </div>
        </section>
      )}

      <section className="ascend-panel p-4 space-y-3">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          Completion History ({completionsForQuest.length})
        </h2>
        {completionsForQuest.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            No completions recorded yet for this quest.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {completionsForQuest.map((comp) => (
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

      <QuestFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        categories={snapshot.categories}
        editingQuest={quest}
        editingChecklistItems={checklistItems}
      />

      <ConfirmDialog
        open={Boolean(reverseTarget)}
        onOpenChange={(open) => {
          if (!open) setReverseTarget(null);
        }}
        title="Reverse Quest Completion"
        description={
          reverseTarget
            ? `Reverse completion on ${reverseTarget.ascensionDayKey} (-${reverseTarget.xpAwardedSnapshot} XP)?`
            : ''
        }
        confirmLabel="Reverse Completion"
        destructive
        onConfirm={handleReverse}
      />
    </div>
  );
}
