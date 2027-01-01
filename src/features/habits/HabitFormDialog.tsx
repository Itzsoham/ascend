import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';

import { ascendClient } from '@/data/repositories/ascendClient';
import {
  ATTRIBUTE_DEFINITIONS,
  DIFFICULTY_BASE_XP,
  DIFFICULTY_LABELS,
} from '@/domain/progression/progressionConfig';
import type { CategoryRecord, HabitRecord } from '@/domain/types';
import { HabitFormSchema } from '@/domain/validation/schemas';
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

type HabitFormValues = z.infer<typeof HabitFormSchema>;

const WEEKDAYS = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
];

interface HabitFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: CategoryRecord[];
  defaultStartDate: string;
  editingHabit?: HabitRecord | null;
}

export function HabitFormDialog({
  open,
  onOpenChange,
  categories,
  defaultStartDate,
  editingHabit,
}: HabitFormDialogProps) {
  const activeCategories = categories.filter((c) => c.status === 'active');
  const fallbackCategoryId = activeCategories[0]?.id ?? categories[0]?.id ?? 'cat-routine';

  const {
    register,
    control,
    watch,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<HabitFormValues>({
    resolver: zodResolver(HabitFormSchema),
    defaultValues: {
      name: '',
      description: '',
      categoryId: fallbackCategoryId,
      trackingType: 'binary',
      targetValue: 1,
      targetUnit: 'check-in',
      frequencyConfig: {
        type: 'daily',
        weekdays: [1, 3, 5],
        timesPerWeek: 3,
        weeklyTarget: 1,
        monthlyTarget: 4,
        intervalDays: 2,
      },
      difficulty: 'normal',
      primaryAttributeCode: 'DIS',
      secondaryAttributeCode: null,
      startDate: defaultStartDate,
      endDate: '',
    },
  });

  const editingHabitId = editingHabit?.id ?? null;

  useEffect(() => {
    if (!open) return;
    if (editingHabit) {
      reset({
        name: editingHabit.name,
        description: editingHabit.description,
        categoryId: editingHabit.categoryId,
        trackingType: editingHabit.trackingType,
        targetValue: editingHabit.targetValue,
        targetUnit: editingHabit.targetUnit,
        frequencyConfig: {
          type: editingHabit.frequencyConfig.type,
          weekdays: editingHabit.frequencyConfig.weekdays ?? [1, 3, 5],
          timesPerWeek: editingHabit.frequencyConfig.timesPerWeek ?? 3,
          weeklyTarget: editingHabit.frequencyConfig.weeklyTarget ?? 1,
          monthlyTarget: editingHabit.frequencyConfig.monthlyTarget ?? 4,
          intervalDays: editingHabit.frequencyConfig.intervalDays ?? 2,
        },
        difficulty: editingHabit.difficulty,
        primaryAttributeCode: editingHabit.primaryAttributeCode,
        secondaryAttributeCode: editingHabit.secondaryAttributeCode,
        startDate: editingHabit.startDate,
        endDate: editingHabit.endDate ?? '',
      });
    } else {
      reset({
        name: '',
        description: '',
        categoryId: fallbackCategoryId,
        trackingType: 'binary',
        targetValue: 1,
        targetUnit: 'check-in',
        frequencyConfig: {
          type: 'daily',
          weekdays: [1, 3, 5],
          timesPerWeek: 3,
          weeklyTarget: 1,
          monthlyTarget: 4,
          intervalDays: 2,
        },
        difficulty: 'normal',
        primaryAttributeCode: 'DIS',
        secondaryAttributeCode: null,
        startDate: defaultStartDate,
        endDate: '',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingHabitId]);

  const trackingType = watch('trackingType');
  const freqType = watch('frequencyConfig.type');
  const difficulty = watch('difficulty');

  const onSubmit = async (values: HabitFormValues) => {
    try {
      const payload = {
        name: values.name,
        description: values.description,
        categoryId: values.categoryId,
        trackingType: values.trackingType,
        targetValue: values.trackingType === 'binary' ? 1 : values.targetValue,
        targetUnit: values.trackingType === 'binary' ? 'check-in' : values.targetUnit,
        frequencyConfig: values.frequencyConfig,
        difficulty: values.difficulty,
        primaryAttributeCode: values.primaryAttributeCode,
        secondaryAttributeCode: values.secondaryAttributeCode || null,
        startDate: values.startDate,
        endDate: values.endDate || null,
      };

      if (editingHabit) {
        await ascendClient.updateHabit(editingHabit.id, payload);
        toast.success(`Updated habit "${values.name}". Historical completions preserved.`);
      } else {
        await ascendClient.createHabit(payload);
        toast.success(`Created habit "${values.name}".`);
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save habit.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editingHabit ? 'Edit Habit' : 'Create Habit'}</DialogTitle>
          <DialogDescription>
            {editingHabit
              ? 'Updating this definition affects future completions without rewriting past history.'
              : 'Define a repeatable habit with clear frequency, tracking type, and attribute focus.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="habit-name">Habit Name *</Label>
              <Input
                id="habit-name"
                placeholder="e.g. Morning Strength Session"
                {...register('name')}
              />
              {errors.name && (
                <p className="text-xs text-[var(--status-danger)]">{errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="habit-desc">Description</Label>
              <Textarea
                id="habit-desc"
                rows={2}
                placeholder="Optional note on criteria or routine"
                {...register('description')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="habit-category">Category</Label>
              <Select id="habit-category" {...register('categoryId')}>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} {cat.status === 'archived' ? '(Archived)' : ''}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="habit-difficulty">
                Difficulty ({DIFFICULTY_BASE_XP[difficulty]} XP)
              </Label>
              <Select id="habit-difficulty" {...register('difficulty')}>
                {Object.entries(DIFFICULTY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label} ({DIFFICULTY_BASE_XP[key as keyof typeof DIFFICULTY_BASE_XP]} XP)
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="habit-tracking">Tracking Type</Label>
              <Select id="habit-tracking" {...register('trackingType')}>
                <option value="binary">Binary (Done / Not Done)</option>
                <option value="count">Count (pages, reps, sessions)</option>
                <option value="duration">Duration (minutes)</option>
                <option value="quantity">Quantity (numeric with unit)</option>
              </Select>
            </div>

            {trackingType !== 'binary' && (
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="habit-target-val">Target Value</Label>
                  <Input
                    id="habit-target-val"
                    type="number"
                    min={1}
                    step="any"
                    {...register('targetValue')}
                  />
                  {errors.targetValue && (
                    <p className="text-xs text-[var(--status-danger)]">
                      {errors.targetValue.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="habit-target-unit">Unit</Label>
                  <Input
                    id="habit-target-unit"
                    placeholder={trackingType === 'duration' ? 'min' : 'pages'}
                    {...register('targetUnit')}
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="habit-freq">Frequency</Label>
              <Select id="habit-freq" {...register('frequencyConfig.type')}>
                <option value="daily">Daily</option>
                <option value="selected_weekdays">Selected Weekdays</option>
                <option value="times_per_week">Times per Week</option>
                <option value="weekly_target">Weekly Target</option>
                <option value="monthly_target">Monthly Target</option>
                <option value="custom_interval">Custom Interval (every N days)</option>
              </Select>
            </div>

            {freqType === 'selected_weekdays' && (
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Scheduled Weekdays</Label>
                <Controller
                  control={control}
                  name="frequencyConfig.weekdays"
                  render={({ field }) => {
                    const selected = field.value ?? [];
                    const toggle = (day: number) => {
                      const next = selected.includes(day)
                        ? selected.filter((d) => d !== day)
                        : [...selected, day].sort((a, b) => a - b);
                      field.onChange(next);
                    };
                    return (
                      <div className="flex flex-wrap gap-1.5">
                        {WEEKDAYS.map((wd) => {
                          const active = selected.includes(wd.value);
                          return (
                            <Button
                              key={wd.value}
                              type="button"
                              size="sm"
                              variant={active ? 'primary' : 'secondary'}
                              aria-pressed={active}
                              onClick={() => toggle(wd.value)}
                            >
                              {wd.label}
                            </Button>
                          );
                        })}
                      </div>
                    );
                  }}
                />
                {errors.frequencyConfig?.weekdays && (
                  <p className="text-xs text-[var(--status-danger)]">
                    {errors.frequencyConfig.weekdays.message}
                  </p>
                )}
              </div>
            )}

            {freqType === 'times_per_week' && (
              <div className="space-y-1.5">
                <Label htmlFor="habit-times-week">Times per Week (1–7)</Label>
                <Input
                  id="habit-times-week"
                  type="number"
                  min={1}
                  max={7}
                  {...register('frequencyConfig.timesPerWeek')}
                />
              </div>
            )}

            {freqType === 'weekly_target' && (
              <div className="space-y-1.5">
                <Label htmlFor="habit-weekly-target">Weekly Target Occurrences</Label>
                <Input
                  id="habit-weekly-target"
                  type="number"
                  min={1}
                  max={31}
                  {...register('frequencyConfig.weeklyTarget')}
                />
              </div>
            )}

            {freqType === 'monthly_target' && (
              <div className="space-y-1.5">
                <Label htmlFor="habit-monthly-target">Monthly Target Occurrences</Label>
                <Input
                  id="habit-monthly-target"
                  type="number"
                  min={1}
                  max={31}
                  {...register('frequencyConfig.monthlyTarget')}
                />
              </div>
            )}

            {freqType === 'custom_interval' && (
              <div className="space-y-1.5">
                <Label htmlFor="habit-interval">Repeat Every (Days)</Label>
                <Input
                  id="habit-interval"
                  type="number"
                  min={1}
                  max={90}
                  {...register('frequencyConfig.intervalDays')}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="habit-primary-attr">Primary Attribute</Label>
              <Select id="habit-primary-attr" {...register('primaryAttributeCode')}>
                {ATTRIBUTE_DEFINITIONS.map((attr) => (
                  <option key={attr.code} value={attr.code}>
                    {attr.code} — {attr.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="habit-secondary-attr">Secondary Attribute (Optional)</Label>
              <Controller
                control={control}
                name="secondaryAttributeCode"
                render={({ field }) => (
                  <Select
                    id="habit-secondary-attr"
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

            <div className="space-y-1.5">
              <Label htmlFor="habit-start-date">Start Date</Label>
              <Input id="habit-start-date" type="date" {...register('startDate')} />
              {errors.startDate && (
                <p className="text-xs text-[var(--status-danger)]">{errors.startDate.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="habit-end-date">End Date (Optional)</Label>
              <Input id="habit-end-date" type="date" {...register('endDate')} />
              {errors.endDate && (
                <p className="text-xs text-[var(--status-danger)]">{errors.endDate.message}</p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingHabit ? 'Save Changes' : 'Create Habit'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
