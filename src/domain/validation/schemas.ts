import { z } from 'zod';

import { isValidBoundaryTime, isValidDayKey, isValidIanaTimezone } from '../dates/ascendDates';

export const AttributeCodeSchema = z.enum(['STR', 'VIT', 'INT', 'DIS', 'CRT', 'SOC', 'WIS']);

export const DifficultySchema = z.enum(['easy', 'normal', 'challenging', 'hard']);

export const ThemePreferenceSchema = z.enum(['dark', 'light', 'system']);

export const QualifyingDayRuleSchema = z.enum([
  'at_least_one_completion',
  'at_least_two_completions',
  'minimum_xp',
]);

export const EntityStatusSchema = z.enum(['active', 'paused', 'archived']);
export const QuestStatusSchema = z.enum(['active', 'completed', 'paused', 'archived']);
export const CompletionStatusSchema = z.enum(['valid', 'reversed']);

export const DayKeySchema = z
  .string()
  .refine(isValidDayKey, 'Must be a valid YYYY-MM-DD calendar date');

export const BoundaryTimeSchema = z
  .string()
  .refine(isValidBoundaryTime, 'Must be a valid 24-hour time (HH:MM)');

export const TimezoneSchema = z
  .string()
  .min(1, 'Timezone is required')
  .refine(isValidIanaTimezone, 'Must be a valid IANA timezone (e.g. Asia/Kolkata)');

export const OnboardingFormSchema = z.object({
  displayName: z.string().trim().max(60, 'Display name must be 60 characters or fewer'),
  timezone: TimezoneSchema,
  dayBoundaryTime: BoundaryTimeSchema,
  theme: ThemePreferenceSchema,
});

export const SettingsFormSchema = z.object({
  displayName: z.string().trim().max(60, 'Display name must be 60 characters or fewer'),
  timezone: TimezoneSchema,
  dayBoundaryTime: BoundaryTimeSchema,
  qualifyingDayRule: QualifyingDayRuleSchema,
  qualifyingMinXp: z.coerce
    .number()
    .int('Must be a whole number')
    .min(1, 'Minimum XP must be at least 1')
    .max(500, 'Minimum XP cannot exceed 500'),
  theme: ThemePreferenceSchema,
  soundEnabled: z.boolean(),
});

export const CategoryFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Category name is required')
    .max(32, 'Category name must be 32 characters or fewer'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex color'),
});

export const HabitFrequencyConfigSchema = z
  .object({
    type: z.enum([
      'daily',
      'selected_weekdays',
      'times_per_week',
      'weekly_target',
      'monthly_target',
      'custom_interval',
    ]),
    weekdays: z.array(z.number().int().min(0).max(6)).optional(),
    timesPerWeek: z.coerce.number().int().min(1).max(7).optional(),
    weeklyTarget: z.coerce.number().int().min(1).max(31).optional(),
    monthlyTarget: z.coerce.number().int().min(1).max(31).optional(),
    intervalDays: z.coerce.number().int().min(1).max(90).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.type === 'selected_weekdays' && (!val.weekdays || val.weekdays.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Select at least one weekday',
        path: ['weekdays'],
      });
    }
    if (val.type === 'times_per_week' && !val.timesPerWeek) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter weekly frequency (1-7)',
        path: ['timesPerWeek'],
      });
    }
    if (val.type === 'custom_interval' && (!val.intervalDays || val.intervalDays < 1)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Interval must be at least 1 day',
        path: ['intervalDays'],
      });
    }
  });

export const HabitFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Habit name is required')
      .max(80, 'Habit name must be 80 characters or fewer'),
    description: z.string().trim().max(400, 'Description must be 400 characters or fewer'),
    categoryId: z.string().min(1, 'Select a category'),
    trackingType: z.enum(['binary', 'count', 'duration', 'quantity']),
    targetValue: z.coerce
      .number()
      .positive('Target must be greater than 0')
      .max(10000, 'Target is too large'),
    targetUnit: z.string().trim().max(24, 'Unit must be 24 characters or fewer'),
    frequencyConfig: HabitFrequencyConfigSchema,
    difficulty: DifficultySchema,
    primaryAttributeCode: AttributeCodeSchema,
    secondaryAttributeCode: AttributeCodeSchema.nullable().optional(),
    startDate: DayKeySchema,
    endDate: z.string().optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (val.secondaryAttributeCode && val.secondaryAttributeCode === val.primaryAttributeCode) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Secondary attribute must differ from primary attribute',
        path: ['secondaryAttributeCode'],
      });
    }
    if (val.endDate && val.endDate.trim() !== '') {
      if (!isValidDayKey(val.endDate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'End date must be YYYY-MM-DD',
          path: ['endDate'],
        });
      } else if (val.endDate < val.startDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'End date cannot be earlier than start date',
          path: ['endDate'],
        });
      }
    }
  });

export const QuestFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Quest title is required')
      .max(100, 'Quest title must be 100 characters or fewer'),
    description: z.string().trim().max(500, 'Description must be 500 characters or fewer'),
    type: z.enum(['daily', 'goal']),
    categoryId: z.string().min(1, 'Select a category'),
    difficulty: DifficultySchema,
    primaryAttributeCode: AttributeCodeSchema,
    secondaryAttributeCode: AttributeCodeSchema.nullable().optional(),
    dueDate: z.string().optional().nullable(),
    attachmentLabel: z.string().trim().max(60).optional(),
    attachmentReferenceNote: z.string().trim().max(240).optional(),
    checklistItems: z
      .array(
        z.object({
          id: z.string().optional(),
          title: z.string().trim().min(1, 'Checklist item cannot be empty').max(120),
          isRequired: z.boolean(),
        })
      )
      .max(30),
  })
  .superRefine((val, ctx) => {
    if (val.secondaryAttributeCode && val.secondaryAttributeCode === val.primaryAttributeCode) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Secondary attribute must differ from primary attribute',
        path: ['secondaryAttributeCode'],
      });
    }
    if (val.dueDate && val.dueDate.trim() !== '' && !isValidDayKey(val.dueDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Due date must be YYYY-MM-DD',
        path: ['dueDate'],
      });
    }
  });

export const QuestGroupFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Group title is required')
    .max(80, 'Group title must be 80 characters or fewer'),
  description: z.string().trim().max(300),
  categoryId: z.string().min(1, 'Select a category'),
  bonusXp: z.coerce.number().int().min(0).max(200),
  questIds: z.array(z.string()).min(1, 'Select at least one quest'),
});

export const DailyReviewFormSchema = z.object({
  dayKey: DayKeySchema,
  completedSummary: z.string().trim().max(1000),
  wentWell: z.string().trim().max(1000),
  learned: z.string().trim().max(1000),
  needsAttention: z.string().trim().max(1000),
  tomorrowFocus: z.string().trim().max(1000),
  mood: z.string().trim().max(40),
  energy: z.string().trim().max(40),
});

// Legacy localStorage schema (`ascend_khata_v1`)
export const LegacyTargetsSnapshotSchema = z.object({
  wakeMax: z.string(),
  napMax: z.number(),
  runMin: z.number(),
  studyMin: z.number(),
});

export const LegacyDayEntrySchema = z.object({
  date: DayKeySchema,
  wake: z.string(),
  nap: z.number().nullable(),
  run: z.number().nullable(),
  study: z.number().nullable(),
  isRest: z.boolean(),
  targetsSnapshot: LegacyTargetsSnapshotSchema.optional(),
});

export const LegacyKhataDatabaseSchema = z.object({
  version: z.literal(1),
  config: z.object({
    wakeMax: z.string(),
    napMax: z.number(),
    runMin: z.number(),
    studyBaseMin: z.number(),
    restDays: z.array(z.number().int().min(0).max(6)),
  }),
  days: z.record(DayKeySchema, LegacyDayEntrySchema),
});

// Full persisted record schemas for Export/Import validation
export const ProfileRecordSchema = z.object({
  id: z.string().min(1),
  displayName: z.string(),
  avatarAccent: z.string().optional(),
  createdAt: z.string().min(1),
  journeyStartAt: z.string().min(1),
  journeyStartDate: DayKeySchema,
  timezone: TimezoneSchema,
  createdWithAppVersion: z.string(),
  onboardingCompleted: z.boolean().optional(),
  activityManagementMode: z.enum(['manual', 'hybrid', 'automatic']).optional(),
  accountabilityMode: z.enum(['gentle', 'balanced', 'strict']).optional(),
  weeklyReviewMode: z.enum(['automatic', 'manual', 'both']).optional(),
  focusDomains: z.array(z.string()).optional(),
  version: z.number().int().min(1).optional(),
  updatedAt: z.string().min(1),
});

export const SettingsRecordSchema = z.object({
  id: z.string().min(1),
  timezone: TimezoneSchema,
  dayBoundaryTime: BoundaryTimeSchema,
  qualifyingDayRule: QualifyingDayRuleSchema,
  qualifyingMinXp: z.number().int().min(1),
  theme: ThemePreferenceSchema,
  soundEnabled: z.boolean(),
  version: z.number().int().min(1).optional(),
  updatedAt: z.string().min(1),
});

export const CategoryRecordSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  color: z.string().min(1),
  isDefault: z.boolean(),
  status: z.enum(['active', 'archived']),
  sortOrder: z.number().int(),
  version: z.number().int().min(1).optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const AttributeRecordSchema = z.object({
  id: z.string().min(1),
  code: AttributeCodeSchema,
  name: z.string().min(1),
  description: z.string(),
  currentXp: z.number(),
  currentLevel: z.number().int().min(1),
  updatedAt: z.string().min(1),
});

export const HabitRecordSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  categoryId: z.string().min(1),
  trackingType: z.enum(['binary', 'count', 'duration', 'quantity']),
  targetValue: z.number().positive(),
  targetUnit: z.string(),
  frequencyConfig: HabitFrequencyConfigSchema,
  difficulty: DifficultySchema,
  xpReward: z.number().int().min(0),
  primaryAttributeCode: AttributeCodeSchema,
  secondaryAttributeCode: AttributeCodeSchema.nullable(),
  status: EntityStatusSchema,
  startDate: DayKeySchema,
  endDate: DayKeySchema.nullable(),
  legacySource: z.string().nullable().optional(),
  version: z.number().int().min(1).optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const HabitCompletionRecordSchema = z.object({
  id: z.string().min(1),
  habitId: z.string().min(1),
  habitNameSnapshot: z.string(),
  categoryIdSnapshot: z.string(),
  primaryAttributeSnapshot: AttributeCodeSchema,
  secondaryAttributeSnapshot: AttributeCodeSchema.nullable(),
  xpAwardedSnapshot: z.number().int().min(0),
  occurredAt: z.string().nullable(),
  exactTimeKnown: z.boolean(),
  recordedAt: z.string().min(1),
  ascensionDayKey: DayKeySchema,
  timezone: z.string().min(1),
  value: z.number(),
  unitSnapshot: z.string(),
  note: z.string(),
  status: CompletionStatusSchema,
  reversedByEventId: z.string().nullable(),
  xpTransactionId: z.string().min(1),
  legacyMetadata: z.record(z.unknown()).nullable().optional(),
});

export const QuestRecordSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  type: z.enum(['daily', 'goal']),
  categoryId: z.string().min(1),
  difficulty: DifficultySchema,
  xpReward: z.number().int().min(0),
  primaryAttributeCode: AttributeCodeSchema,
  secondaryAttributeCode: AttributeCodeSchema.nullable(),
  dueDate: DayKeySchema.nullable(),
  recurrenceConfig: z.object({ frequency: z.literal('daily') }).nullable(),
  attachmentMeta: z
    .object({
      label: z.string(),
      referenceNote: z.string(),
    })
    .nullable(),
  status: QuestStatusSchema,
  version: z.number().int().min(1).optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const QuestChecklistItemRecordSchema = z.object({
  id: z.string().min(1),
  questId: z.string().min(1),
  title: z.string().min(1),
  sortOrder: z.number().int(),
  isRequired: z.boolean(),
  completedAt: z.string().nullable(),
});

export const QuestDailyChecklistProgressRecordSchema = z.object({
  id: z.string().min(1),
  questId: z.string().min(1),
  ascensionDayKey: DayKeySchema,
  checkedItemIds: z.array(z.string()),
  updatedAt: z.string().min(1),
});

export const QuestCompletionRecordSchema = z.object({
  id: z.string().min(1),
  questId: z.string().min(1),
  questTitleSnapshot: z.string(),
  questTypeSnapshot: z.enum(['daily', 'goal']),
  categoryIdSnapshot: z.string(),
  primaryAttributeSnapshot: AttributeCodeSchema,
  secondaryAttributeSnapshot: AttributeCodeSchema.nullable(),
  xpAwardedSnapshot: z.number().int().min(0),
  occurredAt: z.string().min(1),
  exactTimeKnown: z.boolean(),
  recordedAt: z.string().min(1),
  ascensionDayKey: DayKeySchema,
  timezone: z.string().min(1),
  note: z.string(),
  checklistSnapshot: z
    .array(
      z.object({
        title: z.string(),
        completed: z.boolean(),
        isRequired: z.boolean(),
      })
    )
    .optional()
    .default([]),
  status: CompletionStatusSchema,
  reversedByEventId: z.string().nullable(),
  xpTransactionId: z.string().min(1),
});

export const QuestGroupRecordSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  categoryId: z.string().min(1),
  bonusXp: z.number().int().min(0),
  status: EntityStatusSchema,
  version: z.number().int().min(1).optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const QuestGroupItemRecordSchema = z.object({
  id: z.string().min(1),
  groupId: z.string().min(1),
  questId: z.string().min(1),
  sortOrder: z.number().int(),
});

export const QuestGroupBonusAwardRecordSchema = z.object({
  id: z.string().min(1),
  groupId: z.string().min(1),
  occurrenceKey: z.string().min(1),
  ascensionDayKey: DayKeySchema,
  bonusXp: z.number().int().min(0),
  status: CompletionStatusSchema,
  xpTransactionId: z.string().min(1),
  reversedByEventId: z.string().nullable(),
  occurredAt: z.string().min(1),
  recordedAt: z.string().min(1),
});

export const XpTransactionRecordSchema = z.object({
  id: z.string().min(1),
  amount: z.number().int(),
  reason: z.string(),
  sourceType: z.enum([
    'habit_completion',
    'quest_completion',
    'quest_group_bonus',
    'skill_stage_bonus',
    'dungeon_completion',
    'achievement_bonus',
    'reversal',
    'legacy_migration',
  ]),
  sourceId: z.string().min(1),
  occurredAt: z.string().nullable(),
  exactTimeKnown: z.boolean(),
  recordedAt: z.string().min(1),
  ascensionDayKey: DayKeySchema,
  reversalOfTransactionId: z.string().nullable(),
  isReversal: z.boolean(),
});

export const AttributeTransactionRecordSchema = z.object({
  id: z.string().min(1),
  attributeCode: AttributeCodeSchema,
  amount: z.number().int(),
  reason: z.string(),
  sourceType: z.enum([
    'habit_completion',
    'quest_completion',
    'quest_group_bonus',
    'skill_stage_bonus',
    'dungeon_completion',
    'achievement_bonus',
    'reversal',
    'legacy_migration',
  ]),
  sourceId: z.string().min(1),
  xpTransactionId: z.string().min(1),
  occurredAt: z.string().nullable(),
  exactTimeKnown: z.boolean(),
  recordedAt: z.string().min(1),
  ascensionDayKey: DayKeySchema,
  reversalOfTransactionId: z.string().nullable(),
  isReversal: z.boolean(),
});

export const ActivityEventRecordSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  entityType: z.string().optional(),
  entityId: z.string().optional(),
  occurredAt: z.string().nullable(),
  exactTimeKnown: z.boolean().optional(),
  recordedAt: z.string().min(1),
  ascensionDayKey: DayKeySchema.optional(),
  timezone: z.string().min(1),
  data: z.record(z.unknown()),
  schemaVersion: z.number().int().min(1),
});

export const DailyRecordSchema = z.object({
  id: z.string().min(1),
  dayKey: DayKeySchema,
  timezone: z.string().min(1),
  qualifiesForStreak: z.boolean(),
  xpEarned: z.number().int(),
  completedHabitCount: z.number().int().min(0),
  completedQuestCount: z.number().int().min(0),
  isRestDay: z.boolean(),
  reflection: z.string(),
  legacyMetadata: z.record(z.unknown()).nullable().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const DailyReviewRecordSchema = z.object({
  id: z.string().min(1),
  dayKey: DayKeySchema,
  completedSummary: z.string(),
  wentWell: z.string(),
  learned: z.string(),
  needsAttention: z.string(),
  tomorrowFocus: z.string(),
  mood: z.string(),
  energy: z.string(),
  version: z.number().int().min(1).optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const MigrationArchiveRecordSchema = z.object({
  id: z.string().min(1),
  sourceKey: z.string().min(1),
  rawPayload: z.string(),
  migratedAt: z.string().min(1),
  schemaVersion: z.number().int(),
  summary: z.object({
    totalLegacyDays: z.number().int().min(0),
    migratedHabits: z.number().int().min(0),
    migratedCompletions: z.number().int().min(0),
    migratedRestDays: z.number().int().min(0),
    earliestDate: DayKeySchema.nullable(),
  }),
});

export const AscendExportBundleSchema = z.object({
  formatVersion: z.literal(1),
  exportedAt: z.string().min(1),
  appVersion: z.string().min(1),
  payload: z.object({
    profiles: z.array(ProfileRecordSchema),
    settings: z.array(SettingsRecordSchema),
    categories: z.array(CategoryRecordSchema),
    attributes: z.array(AttributeRecordSchema),
    habits: z.array(HabitRecordSchema),
    habitCompletions: z.array(HabitCompletionRecordSchema),
    quests: z.array(QuestRecordSchema),
    questChecklistItems: z.array(QuestChecklistItemRecordSchema),
    questDailyChecklistProgress: z
      .array(QuestDailyChecklistProgressRecordSchema)
      .optional()
      .default([]),
    questCompletions: z.array(QuestCompletionRecordSchema),
    questGroups: z.array(QuestGroupRecordSchema),
    questGroupItems: z.array(QuestGroupItemRecordSchema),
    questGroupBonusAwards: z.array(QuestGroupBonusAwardRecordSchema).optional().default([]),
    xpTransactions: z.array(XpTransactionRecordSchema),
    attributeTransactions: z.array(AttributeTransactionRecordSchema).optional().default([]),
    activityEvents: z.array(ActivityEventRecordSchema),
    dailyRecords: z.array(DailyRecordSchema),
    dailyReviews: z.array(DailyReviewRecordSchema),
    migrationArchives: z.array(MigrationArchiveRecordSchema).optional().default([]),
  }),
});

export type AscendExportBundle = z.infer<typeof AscendExportBundleSchema>;
