import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';

import { ascendClient, type AscendSnapshot } from '@/data/repositories/ascendClient';
import { DailyReviewFormSchema } from '@/domain/validation/schemas';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Label, Textarea } from '@/components/ui/form-controls';

type ReviewFormValues = z.infer<typeof DailyReviewFormSchema>;

interface DailyReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dayKey: string;
  snapshot: AscendSnapshot;
}

export function DailyReviewDialog({
  open,
  onOpenChange,
  dayKey,
  snapshot,
}: DailyReviewDialogProps) {
  const existing = snapshot.dailyReviews.find((r) => r.dayKey === dayKey);

  const {
    register,
    reset,
    setValue,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<ReviewFormValues>({
    resolver: zodResolver(DailyReviewFormSchema),
    defaultValues: {
      dayKey,
      completedSummary: '',
      wentWell: '',
      learned: '',
      needsAttention: '',
      tomorrowFocus: '',
      mood: '',
      energy: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      dayKey,
      completedSummary: existing?.completedSummary ?? '',
      wentWell: existing?.wentWell ?? '',
      learned: existing?.learned ?? '',
      needsAttention: existing?.needsAttention ?? '',
      tomorrowFocus: existing?.tomorrowFocus ?? '',
      mood: existing?.mood ?? '',
      energy: existing?.energy ?? '',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dayKey]);

  const handlePullStoredSummary = () => {
    const dayHabits = snapshot.habitCompletions
      .filter((c) => c.ascensionDayKey === dayKey && c.status === 'valid')
      .map((c) => c.habitNameSnapshot);
    const dayQuests = snapshot.questCompletions
      .filter((c) => c.ascensionDayKey === dayKey && c.status === 'valid')
      .map((c) => c.questTitleSnapshot);
    const combined = [...dayHabits, ...dayQuests];
    setValue(
      'completedSummary',
      combined.length > 0 ? combined.join(', ') : 'No habits or quests completed on this day.'
    );
  };

  const onSubmit = async (values: ReviewFormValues) => {
    try {
      await ascendClient.saveDailyReview(values);
      toast.success(`Saved daily review for ${dayKey}.`);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save daily review.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Daily Review — {dayKey}</DialogTitle>
          <DialogDescription>
            Honest reflection on what moved forward today. Reviews save to your log without awarding
            artificial XP.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="review-completed">What did I complete?</Label>
              <Button type="button" variant="ghost" size="sm" onClick={handlePullStoredSummary}>
                Fill from stored logs
              </Button>
            </div>
            <Textarea
              id="review-completed"
              rows={2}
              placeholder="Summarize key completed commitments..."
              {...register('completedSummary')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="review-went-well">What went well?</Label>
            <Textarea
              id="review-went-well"
              rows={2}
              placeholder="Wins, steady habits, good decisions..."
              {...register('wentWell')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="review-learned">What did I learn?</Label>
            <Textarea
              id="review-learned"
              rows={2}
              placeholder="Insights, friction points, adjustments..."
              {...register('learned')}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="review-attention">What needs attention tomorrow?</Label>
              <Textarea
                id="review-attention"
                rows={2}
                placeholder="Open loops or blockers..."
                {...register('needsAttention')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="review-tomorrow">Tomorrow's primary focus</Label>
              <Textarea
                id="review-tomorrow"
                rows={2}
                placeholder="Top priority for tomorrow..."
                {...register('tomorrowFocus')}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="review-mood">Mood (Optional)</Label>
              <Input id="review-mood" placeholder="e.g. Steady, Focused" {...register('mood')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="review-energy">Energy (Optional)</Label>
              <Input
                id="review-energy"
                placeholder="e.g. High, Moderate, Recovering"
                {...register('energy')}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Save Review'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
