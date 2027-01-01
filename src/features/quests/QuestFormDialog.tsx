import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { z } from 'zod';

import { ascendClient } from '@/data/repositories/ascendClient';
import {
  ATTRIBUTE_DEFINITIONS,
  DIFFICULTY_BASE_XP,
  DIFFICULTY_LABELS,
} from '@/domain/progression/progressionConfig';
import type { CategoryRecord, QuestChecklistItemRecord, QuestRecord } from '@/domain/types';
import { QuestFormSchema } from '@/domain/validation/schemas';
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

type QuestFormValues = z.infer<typeof QuestFormSchema>;

interface QuestFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: CategoryRecord[];
  editingQuest?: QuestRecord | null;
  editingChecklistItems?: QuestChecklistItemRecord[];
}

const EMPTY_CHECKLIST_ITEMS: QuestChecklistItemRecord[] = [];

export function QuestFormDialog({
  open,
  onOpenChange,
  categories,
  editingQuest,
  editingChecklistItems = EMPTY_CHECKLIST_ITEMS,
}: QuestFormDialogProps) {
  const activeCategories = categories.filter((c) => c.status === 'active');
  const fallbackCategoryId = activeCategories[0]?.id ?? categories[0]?.id ?? 'cat-learning';

  const {
    register,
    control,
    watch,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<QuestFormValues>({
    resolver: zodResolver(QuestFormSchema),
    defaultValues: {
      title: '',
      description: '',
      type: 'daily',
      categoryId: fallbackCategoryId,
      difficulty: 'normal',
      primaryAttributeCode: 'DIS',
      secondaryAttributeCode: null,
      dueDate: '',
      attachmentLabel: '',
      attachmentReferenceNote: '',
      checklistItems: [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'checklistItems',
  });

  const editingQuestId = editingQuest?.id ?? null;

  useEffect(() => {
    if (!open) return;
    if (editingQuest) {
      reset({
        title: editingQuest.title,
        description: editingQuest.description,
        type: editingQuest.type,
        categoryId: editingQuest.categoryId,
        difficulty: editingQuest.difficulty,
        primaryAttributeCode: editingQuest.primaryAttributeCode,
        secondaryAttributeCode: editingQuest.secondaryAttributeCode,
        dueDate: editingQuest.dueDate ?? '',
        attachmentLabel: editingQuest.attachmentMeta?.label ?? '',
        attachmentReferenceNote: editingQuest.attachmentMeta?.referenceNote ?? '',
        checklistItems: editingChecklistItems
          .slice()
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((item) => ({
            id: item.id,
            title: item.title,
            isRequired: item.isRequired,
          })),
      });
    } else {
      reset({
        title: '',
        description: '',
        type: 'daily',
        categoryId: fallbackCategoryId,
        difficulty: 'normal',
        primaryAttributeCode: 'DIS',
        secondaryAttributeCode: null,
        dueDate: '',
        attachmentLabel: '',
        attachmentReferenceNote: '',
        checklistItems: [],
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingQuestId]);

  const difficulty = watch('difficulty');
  const questType = watch('type');

  const onSubmit = async (values: QuestFormValues) => {
    try {
      const payload = {
        title: values.title,
        description: values.description,
        type: values.type,
        categoryId: values.categoryId,
        difficulty: values.difficulty,
        primaryAttributeCode: values.primaryAttributeCode,
        secondaryAttributeCode: values.secondaryAttributeCode || null,
        dueDate: values.dueDate || null,
        attachmentMeta: values.attachmentLabel?.trim()
          ? {
              label: values.attachmentLabel.trim(),
              referenceNote: values.attachmentReferenceNote?.trim() || '',
            }
          : null,
        checklistItems: values.checklistItems.map((i) => ({
          id: i.id,
          title: i.title,
          isRequired: i.isRequired,
        })),
      };

      if (editingQuest) {
        await ascendClient.updateQuest(editingQuest.id, payload);
        toast.success(`Updated quest "${values.title}".`);
      } else {
        await ascendClient.createQuest(payload);
        toast.success(`Created ${values.type} quest "${values.title}".`);
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save quest.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editingQuest ? 'Edit Quest' : 'Create Quest'}</DialogTitle>
          <DialogDescription>
            Daily quests repeat every ASCEND day and track streaks; Goal quests represent one-off
            milestones.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="quest-title">Quest Title *</Label>
              <Input
                id="quest-title"
                placeholder="e.g. Complete System Design Chapter 3"
                {...register('title')}
              />
              {errors.title && (
                <p className="text-xs text-[var(--status-danger)]">{errors.title.message}</p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="quest-desc">Description</Label>
              <Textarea
                id="quest-desc"
                rows={2}
                placeholder="Definition of done or context"
                {...register('description')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="quest-type">Quest Type</Label>
              <Select id="quest-type" {...register('type')}>
                <option value="daily">Daily Quest (Recurring)</option>
                <option value="goal">Goal Quest (One-off Outcome)</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="quest-category">Category</Label>
              <Select id="quest-category" {...register('categoryId')}>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} {cat.status === 'archived' ? '(Archived)' : ''}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="quest-difficulty">
                Difficulty ({DIFFICULTY_BASE_XP[difficulty]} XP)
              </Label>
              <Select id="quest-difficulty" {...register('difficulty')}>
                {Object.entries(DIFFICULTY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label} ({DIFFICULTY_BASE_XP[key as keyof typeof DIFFICULTY_BASE_XP]} XP)
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="quest-due-date">
                {questType === 'goal' ? 'Target Due Date (Optional)' : 'Optional Deadline Date'}
              </Label>
              <Input id="quest-due-date" type="date" {...register('dueDate')} />
              {errors.dueDate && (
                <p className="text-xs text-[var(--status-danger)]">{errors.dueDate.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="quest-primary-attr">Primary Attribute</Label>
              <Select id="quest-primary-attr" {...register('primaryAttributeCode')}>
                {ATTRIBUTE_DEFINITIONS.map((attr) => (
                  <option key={attr.code} value={attr.code}>
                    {attr.code} — {attr.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="quest-secondary-attr">Secondary Attribute (Optional)</Label>
              <Controller
                control={control}
                name="secondaryAttributeCode"
                render={({ field }) => (
                  <Select
                    id="quest-secondary-attr"
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(e.target.value === '' ? null : e.target.value)}
                  >
                    <option value="">None</option>
                    {ATTRIBUTE_DEFINITIONS.map((attr) => (
                      <option key={attr.code} value={attr.code}>
                        {attr.code} — {attr.name}
                      </option>
                    ))}
                  </Select>
                )}
              />
              {errors.secondaryAttributeCode && (
                <p className="text-xs text-[var(--status-danger)]">
                  {errors.secondaryAttributeCode.message}
                </p>
              )}
            </div>
          </div>

          {/* Checklist Items */}
          <div className="space-y-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--text-primary)]">
                Checklist Steps ({fields.length})
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => append({ title: '', isRequired: true })}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Step
              </Button>
            </div>

            {fields.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Optional: break this quest into verifiable checklist steps.
              </p>
            ) : (
              <ul className="space-y-2">
                {fields.map((field, index) => (
                  <li key={field.id} className="flex flex-wrap items-center gap-2">
                    <Input
                      aria-label={`Checklist step ${index + 1}`}
                      placeholder={`Step ${index + 1}`}
                      className="flex-1 min-w-[180px] min-h-9 h-9"
                      {...register(`checklistItems.${index}.title`)}
                    />
                    <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[var(--accent-primary)]"
                        {...register(`checklistItems.${index}.isRequired`)}
                      />
                      Required
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove step ${index + 1}`}
                      onClick={() => remove(index)}
                    >
                      <Trash2 className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Attachment Reference Metadata */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="quest-attach-label">Reference Label (Optional)</Label>
              <Input
                id="quest-attach-label"
                placeholder="e.g. Spec doc / Workout log"
                {...register('attachmentLabel')}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quest-attach-note">Reference Note / Link (Optional)</Label>
              <Input
                id="quest-attach-note"
                placeholder="Optional note or reference identifier"
                {...register('attachmentReferenceNote')}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingQuest ? 'Save Changes' : 'Create Quest'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
