import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, CalendarClock, Check, Flame, Pause, Pencil, Play, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';

import { ascendClient } from '@/data/repositories/ascendClient';
import {
  computeDailyQuestStreak,
  isQuestCompletedForDay,
  validateQuestCompletion,
} from '@/domain/rules/questRules';
import type {
  CategoryRecord,
  QuestChecklistItemRecord,
  QuestCompletionRecord,
  QuestDailyChecklistProgressRecord,
  QuestRecord,
} from '@/domain/types';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { useUiStore } from '@/stores/uiStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';

interface QuestCardProps {
  quest: QuestRecord;
  category?: CategoryRecord;
  checklistItems: QuestChecklistItemRecord[];
  dailyChecklistProgress?: QuestDailyChecklistProgressRecord;
  completions: QuestCompletionRecord[];
  dayKey: string;
  soundEnabled: boolean;
  onEdit?: (quest: QuestRecord) => void;
  compact?: boolean;
}

export function QuestCard({
  quest,
  category,
  checklistItems,
  dailyChecklistProgress,
  completions,
  dayKey,
  soundEnabled,
  onEdit,
  compact = false,
}: QuestCardProps) {
  const [pending, setPending] = useState(false);
  const [confirmReverseOpen, setConfirmReverseOpen] = useState(false);
  const showLevelUpBanner = useUiStore((s) => s.showLevelUpBanner);
  const { playCue } = useSoundEffects(soundEnabled);

  const items = checklistItems
    .filter((i) => i.questId === quest.id)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const checkedIds =
    quest.type === 'goal'
      ? items.filter((i) => i.completedAt !== null).map((i) => i.id)
      : (dailyChecklistProgress?.checkedItemIds ?? []);

  const isCompleted = isQuestCompletedForDay(quest, completions, dayKey);
  const activeCompletion =
    quest.type === 'daily'
      ? completions.find(
          (c) => c.questId === quest.id && c.ascensionDayKey === dayKey && c.status === 'valid'
        )
      : completions.find((c) => c.questId === quest.id && c.status === 'valid');

  const dailyStreak = computeDailyQuestStreak(quest, completions, dayKey);
  const validation = validateQuestCompletion(
    quest,
    checklistItems,
    checkedIds,
    completions,
    dayKey
  );

  const handleToggleChecklist = async (itemId: string) => {
    try {
      await ascendClient.toggleChecklistItem(quest.id, itemId, dayKey);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update checklist item.');
    }
  };

  const handleComplete = async () => {
    setPending(true);
    try {
      const res = await ascendClient.completeQuest({
        questId: quest.id,
        dayKey,
      });

      if (res.progression.leveledUp || res.progression.rankedUp) {
        playCue('levelUp');
        showLevelUpBanner({
          id: res.completion.id,
          previousLevel: res.progression.previousLevel,
          newLevel: res.progression.newLevel,
          previousRank: res.progression.previousRank,
          newRank: res.progression.newRank,
          rankedUp: res.progression.rankedUp,
        });
      } else {
        playCue('complete');
      }

      if (res.groupBonusesAwarded.length > 0) {
        const bonusSummary = res.groupBonusesAwarded
          .map((g) => `${g.groupTitle} (+${g.bonusXp} XP)`)
          .join(', ');
        toast.success(
          `Completed "${quest.title}" (+${quest.xpReward} XP) & Group Bonus: ${bonusSummary}`
        );
      } else {
        toast.success(`Completed "${quest.title}" (+${quest.xpReward} XP)`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to complete quest.');
    } finally {
      setPending(false);
    }
  };

  const handleReverse = async () => {
    if (!activeCompletion) return;
    const res = await ascendClient.reverseQuestCompletion(
      activeCompletion.id,
      'Corrected accidental quest completion'
    );
    playCue('reverse');
    if (res.progression.levelDecreased || res.progression.rankDecreased) {
      toast.warning(
        `Reversed (-${res.reversedAmount} XP). Level adjusted from ${res.progression.previousLevel} (${res.progression.previousRank}) to ${res.progression.newLevel} (${res.progression.newRank}).`
      );
    } else {
      toast.info(`Reversed "${quest.title}" (-${res.reversedAmount} XP).`);
    }
  };

  return (
    <article className="ascend-panel p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/quests/${quest.id}`}
              className="text-base font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] underline-offset-4 hover:underline"
            >
              {quest.title}
            </Link>
            <Badge variant={quest.type === 'daily' ? 'accent' : 'default'}>
              {quest.type === 'daily' ? 'Daily' : 'Goal'}
            </Badge>
            {category && <Badge>{category.name}</Badge>}
            <Badge>
              {quest.primaryAttributeCode}
              {quest.secondaryAttributeCode ? ` + ${quest.secondaryAttributeCode}` : ''}
            </Badge>
          </div>
          {quest.description && !compact && (
            <p className="text-xs text-[var(--text-secondary)]">{quest.description}</p>
          )}
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)] font-mono-tabular">
            <span>+{quest.xpReward} XP</span>
            {dailyStreak && (
              <span className="inline-flex items-center gap-1">
                <Flame className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                Streak: {dailyStreak.currentStreak}d (Best {dailyStreak.bestStreak}d)
              </span>
            )}
            {quest.dueDate && (
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                Due {quest.dueDate}
              </span>
            )}
          </div>
        </div>

        {!compact && (
          <div className="flex flex-wrap items-center gap-1">
            {onEdit && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onEdit(quest)}
                aria-label={`Edit ${quest.title}`}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </Button>
            )}
            {quest.status === 'active' && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void ascendClient.changeQuestStatus(quest.id, 'paused')}
                aria-label={`Pause ${quest.title}`}
              >
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                Pause
              </Button>
            )}
            {(quest.status === 'paused' || quest.status === 'archived') && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void ascendClient.changeQuestStatus(quest.id, 'active')}
                aria-label={`Activate ${quest.title}`}
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Activate
              </Button>
            )}
            {quest.status !== 'archived' && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void ascendClient.changeQuestStatus(quest.id, 'archived')}
                aria-label={`Archive ${quest.title}`}
              >
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                Archive
              </Button>
            )}
          </div>
        )}
      </div>

      {items.length > 0 && (
        <ul className="space-y-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5">
          {items.map((item) => {
            const isChecked = checkedIds.includes(item.id);
            return (
              <li key={item.id} className="flex items-center justify-between gap-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    disabled={isCompleted || quest.status !== 'active'}
                    onChange={() => void handleToggleChecklist(item.id)}
                    className="h-4 w-4 accent-[var(--accent-primary)]"
                  />
                  <span className={isChecked ? 'line-through text-[var(--text-muted)]' : ''}>
                    {item.title}
                  </span>
                </label>
                {item.isRequired && (
                  <span className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                    Required
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {isCompleted ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">
              <Check className="h-3 w-3" aria-hidden="true" />
              Completed
            </Badge>
            {activeCompletion && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmReverseOpen(true)}
                aria-label={`Undo completion for ${quest.title}`}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Undo
              </Button>
            )}
          </div>
        ) : quest.status === 'active' ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              disabled={pending || !validation.ok}
              onClick={() => void handleComplete()}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              {pending ? 'Completing...' : `Complete (+${quest.xpReward} XP)`}
            </Button>
            {!validation.ok && validation.reason && (
              <span className="text-xs text-[var(--text-muted)]">{validation.reason}</span>
            )}
          </div>
        ) : (
          <Badge>{quest.status}</Badge>
        )}
      </div>

      <ConfirmDialog
        open={confirmReverseOpen}
        onOpenChange={setConfirmReverseOpen}
        title="Reverse Quest Completion"
        description={`Reverse "${quest.title}" completion (-${activeCompletion?.xpAwardedSnapshot ?? quest.xpReward} XP)? Any group bonus unlocked solely by this completion will also be reversed cleanly in the ledger.`}
        confirmLabel="Reverse Completion"
        destructive
        onConfirm={handleReverse}
      />
    </article>
  );
}
