import { useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';

import { ascendClient } from '@/data/repositories/ascendClient';
import { validateHabitCompletion } from '@/domain/rules/habitRules';
import type { HabitCompletionRecord, HabitRecord } from '@/domain/types';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import { useUiStore } from '@/stores/uiStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form-controls';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';

interface HabitCompletionControlProps {
  habit: HabitRecord;
  completions: HabitCompletionRecord[];
  dayKey: string;
  soundEnabled: boolean;
}

export function HabitCompletionControl({
  habit,
  completions,
  dayKey,
  soundEnabled,
}: HabitCompletionControlProps) {
  const [valueInput, setValueInput] = useState<string>(String(habit.targetValue));
  const [pending, setPending] = useState(false);
  const [confirmReverseOpen, setConfirmReverseOpen] = useState(false);
  const showLevelUpBanner = useUiStore((s) => s.showLevelUpBanner);
  const { playCue } = useSoundEffects(soundEnabled);

  const todayCompletion = completions.find(
    (c) => c.habitId === habit.id && c.ascensionDayKey === dayKey && c.status === 'valid'
  );

  const validation = validateHabitCompletion(
    habit,
    completions,
    dayKey,
    habit.trackingType === 'binary' ? 1 : Number(valueInput)
  );

  const handleComplete = async () => {
    setPending(true);
    try {
      const numeric = habit.trackingType === 'binary' ? 1 : Number(valueInput);
      const res = await ascendClient.completeHabit({
        habitId: habit.id,
        dayKey,
        value: numeric,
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

      toast.success(`Completed "${habit.name}" (+${res.progression.xpDelta} XP)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to record habit completion.');
    } finally {
      setPending(false);
    }
  };

  const handleReverse = async () => {
    if (!todayCompletion) return;
    const res = await ascendClient.reverseHabitCompletion(
      todayCompletion.id,
      'Corrected accidental habit completion'
    );
    playCue('reverse');
    if (res.progression.levelDecreased || res.progression.rankDecreased) {
      toast.warning(
        `Completion reversed (-${res.reversedAmount} XP). Correction adjusted progression from LVL ${res.progression.previousLevel} (${res.progression.previousRank}) to LVL ${res.progression.newLevel} (${res.progression.newRank}).`
      );
    } else {
      toast.info(
        `Reversed "${habit.name}" (-${res.reversedAmount} XP). Original audit record preserved.`
      );
    }
  };

  if (todayCompletion) {
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded border border-[var(--status-success)] bg-[var(--status-success-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--status-success)]">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Done
            {habit.trackingType !== 'binary'
              ? ` (${todayCompletion.value} ${todayCompletion.unitSnapshot})`
              : ''}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setConfirmReverseOpen(true)}
            aria-label={`Undo completion for ${habit.name}`}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Undo
          </Button>
        </div>

        <ConfirmDialog
          open={confirmReverseOpen}
          onOpenChange={setConfirmReverseOpen}
          title="Reverse Habit Completion"
          description={`This will record a compensating reversal (-${todayCompletion.xpAwardedSnapshot} XP) for "${habit.name}" on ${dayKey} while preserving the original audit record.`}
          confirmLabel="Reverse Completion"
          destructive
          onConfirm={handleReverse}
        />
      </>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {habit.trackingType !== 'binary' && (
        <div className="flex items-center gap-1.5">
          <Input
            type="number"
            min={1}
            step="any"
            value={valueInput}
            onChange={(e) => setValueInput(e.target.value)}
            aria-label={`${habit.name} ${habit.targetUnit || 'value'}`}
            className="w-20 min-h-8 h-8 px-2 text-xs font-mono-tabular"
          />
          <span className="text-xs text-[var(--text-muted)]">{habit.targetUnit}</span>
        </div>
      )}
      <Button
        size="sm"
        onClick={() => void handleComplete()}
        disabled={pending || !validation.ok}
        title={validation.ok ? undefined : validation.reason}
      >
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
        {pending ? 'Saving...' : `Complete (+${habit.xpReward} XP)`}
      </Button>
      {!validation.ok && validation.reason && (
        <span className="text-xs text-[var(--text-muted)]">{validation.reason}</span>
      )}
    </div>
  );
}
