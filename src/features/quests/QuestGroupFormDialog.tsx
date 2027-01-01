import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { toast } from 'sonner';
import type { z } from 'zod';

import { ascendClient } from '@/data/repositories/ascendClient';
import type {
  CategoryRecord,
  QuestGroupItemRecord,
  QuestGroupRecord,
  QuestRecord,
} from '@/domain/types';
import { QuestGroupFormSchema } from '@/domain/validation/schemas';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/form-controls';

type GroupFormValues = z.infer<typeof QuestGroupFormSchema>;

interface QuestGroupFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: CategoryRecord[];
  quests: QuestRecord[];
  editingGroup?: QuestGroupRecord | null;
  editingGroupItems?: QuestGroupItemRecord[];
}

const EMPTY_GROUP_ITEMS: QuestGroupItemRecord[] = [];

export function QuestGroupFormDialog({
  open,
  onOpenChange,
  categories,
  quests,
  editingGroup,
  editingGroupItems = EMPTY_GROUP_ITEMS,
}: QuestGroupFormDialogProps) {
  const activeCategories = categories.filter((c) => c.status === 'active');
  const fallbackCategoryId = activeCategories[0]?.id ?? categories[0]?.id ?? 'cat-routine';
  const eligibleQuests = quests.filter((q) => q.status !== 'archived');

  const {
    register,
    control,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<GroupFormValues>({
    resolver: zodResolver(QuestGroupFormSchema),
    defaultValues: {
      title: '',
      description: '',
      categoryId: fallbackCategoryId,
      bonusXp: 15,
      questIds: [],
    },
  });

  const editingGroupId = editingGroup?.id ?? null;

  useEffect(() => {
    if (!open) return;
    if (editingGroup) {
      const orderedQuestIds = editingGroupItems
        .filter((i) => i.groupId === editingGroup.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((i) => i.questId);

      reset({
        title: editingGroup.title,
        description: editingGroup.description,
        categoryId: editingGroup.categoryId,
        bonusXp: editingGroup.bonusXp,
        questIds: orderedQuestIds,
      });
    } else {
      reset({
        title: '',
        description: '',
        categoryId: fallbackCategoryId,
        bonusXp: 15,
        questIds: [],
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingGroupId]);

  const onSubmit = async (values: GroupFormValues) => {
    try {
      if (editingGroup) {
        await ascendClient.updateQuestGroup(editingGroup.id, values);
        toast.success(`Updated quest group "${values.title}".`);
      } else {
        await ascendClient.createQuestGroup(values);
        toast.success(`Created quest group "${values.title}".`);
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save quest group.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{editingGroup ? 'Edit Quest Group' : 'Create Quest Group'}</DialogTitle>
          <DialogDescription>
            Group related quests (such as a Morning Routine). Completing all active items awards the
            group bonus once per occurrence.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="group-title">Group Title *</Label>
            <Input id="group-title" placeholder="e.g. Morning Routine" {...register('title')} />
            {errors.title && (
              <p className="text-xs text-[var(--status-danger)]">{errors.title.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="group-desc">Description</Label>
            <Textarea id="group-desc" rows={2} {...register('description')} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="group-category">Category</Label>
              <Select id="group-category" {...register('categoryId')}>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="group-bonus">Completion Bonus XP</Label>
              <Input id="group-bonus" type="number" min={0} max={200} {...register('bonusXp')} />
              {errors.bonusXp && (
                <p className="text-xs text-[var(--status-danger)]">{errors.bonusXp.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Member Quests (Ordered)</Label>
            <Controller
              control={control}
              name="questIds"
              render={({ field }) => {
                const selectedIds = field.value;
                const questsById = new Map(eligibleQuests.map((q) => [q.id, q]));

                const toggleQuest = (qId: string) => {
                  if (selectedIds.includes(qId)) {
                    field.onChange(selectedIds.filter((id) => id !== qId));
                  } else {
                    field.onChange([...selectedIds, qId]);
                  }
                };

                const move = (index: number, delta: number) => {
                  const next = [...selectedIds];
                  const target = index + delta;
                  if (target < 0 || target >= next.length) return;
                  [next[index], next[target]] = [next[target], next[index]];
                  field.onChange(next);
                };

                return (
                  <div className="space-y-3">
                    {eligibleQuests.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        Create quests first before building a quest group.
                      </p>
                    ) : (
                      <div className="max-h-40 overflow-y-auto rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2 space-y-1">
                        {eligibleQuests.map((q) => {
                          const checked = selectedIds.includes(q.id);
                          return (
                            <label
                              key={q.id}
                              className="flex items-center justify-between gap-2 rounded px-2 py-1.5 text-sm hover:bg-[var(--surface-elevated)] cursor-pointer"
                            >
                              <span className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleQuest(q.id)}
                                  className="h-4 w-4 accent-[var(--accent-primary)]"
                                />
                                <span>{q.title}</span>
                              </span>
                              <span className="text-xs text-[var(--text-muted)] font-mono-tabular">
                                {q.type} · +{q.xpReward} XP
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {selectedIds.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-xs font-medium text-[var(--text-secondary)]">
                          Selected Order ({selectedIds.length})
                        </span>
                        <ul className="space-y-1">
                          {selectedIds.map((qId, idx) => {
                            const q = questsById.get(qId);
                            if (!q) return null;
                            return (
                              <li
                                key={qId}
                                className="flex items-center justify-between rounded border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-2.5 py-1.5 text-xs"
                              >
                                <span>
                                  {idx + 1}. {q.title}
                                </span>
                                <div className="flex items-center gap-1">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7"
                                    disabled={idx === 0}
                                    aria-label={`Move ${q.title} up`}
                                    onClick={() => move(idx, -1)}
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7"
                                    disabled={idx === selectedIds.length - 1}
                                    aria-label={`Move ${q.title} down`}
                                    onClick={() => move(idx, 1)}
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                                  </Button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              }}
            />
            {errors.questIds && (
              <p className="text-xs text-[var(--status-danger)]">{errors.questIds.message}</p>
            )}
          </div>

          <DialogFooter>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || eligibleQuests.length === 0}>
              {isSubmitting ? 'Saving...' : editingGroup ? 'Save Group' : 'Create Group'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
