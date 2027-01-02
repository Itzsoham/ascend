import { Hono } from 'hono';
import { z } from 'zod';
import {
  AscendExportBundleSchema,
  CategoryFormSchema,
  DailyReviewFormSchema,
  DayKeySchema,
  EntityStatusSchema,
  HabitFormSchema,
  QuestFormSchema,
  QuestGroupFormSchema,
  QuestStatusSchema,
  SettingsFormSchema,
} from '@/domain/validation/schemas';
import type { AscendApiVariables } from '../auth/middleware';
import type { CloudDataStore } from '../db/txContext';
import { ValidationError } from '../lib/errors';
import {
  adoptLocalBundleCloud,
  changeHabitStatusCloud,
  changeQuestGroupStatusCloud,
  changeQuestStatusCloud,
  completeHabitCloud,
  completeQuestCloud,
  createCategoryCloud,
  createHabitCloud,
  createQuestCloud,
  createQuestGroupCloud,
  exportCloudBundle,
  getBootstrapSnapshot,
  getCloudHistory,
  reverseHabitCompletionCloud,
  reverseQuestCompletionCloud,
  saveDailyReviewCloud,
  toggleQuestChecklistItemCloud,
  toggleRestDayCloud,
  updateCategoryCloud,
  updateHabitCloud,
  updateProfileAndSettingsCloud,
  updateQuestCloud,
  updateQuestGroupCloud,
} from '../services/coreDomainService';

function getActionIdFromRequest(
  headerVal: string | undefined,
  bodyVal: unknown
): string | undefined {
  if (typeof bodyVal === 'string' && bodyVal.trim().length > 0) return bodyVal.trim();
  if (headerVal && headerVal.trim().length > 0) return headerVal.trim();
  return undefined;
}

async function parseJsonBody<S extends z.ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ValidationError('Invalid JSON request body.');
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issueMsg = parsed.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
      .join(' | ');
    throw new ValidationError(`Validation failed: ${issueMsg}`, parsed.error.issues);
  }
  return parsed.data as z.infer<S>;
}

const ProfileSettingsBodySchema = SettingsFormSchema.extend({
  actionId: z.string().optional(),
  avatarAccent: z.string().optional(),
  onboardingCompleted: z.boolean().optional(),
  activityManagementMode: z.enum(['manual', 'hybrid', 'automatic']).optional(),
  accountabilityMode: z.enum(['gentle', 'balanced', 'strict']).optional(),
  weeklyReviewMode: z.enum(['automatic', 'manual', 'both']).optional(),
  focusDomains: z.array(z.string()).optional(),
  preservedJourneyStartDate: DayKeySchema.nullable().optional(),
  expectedProfileVersion: z.number().int().min(1).optional(),
  expectedSettingsVersion: z.number().int().min(1).optional(),
});

const CategoryCreateBodySchema = CategoryFormSchema.extend({
  id: z.string().min(1).optional(),
  actionId: z.string().optional(),
});

const CategoryUpdateBodySchema = z.object({
  actionId: z.string().optional(),
  name: CategoryFormSchema.shape.name.optional(),
  color: CategoryFormSchema.shape.color.optional(),
  status: z.enum(['active', 'archived']).optional(),
  expectedVersion: z.number().int().min(1).optional(),
});

const HabitBodySchema = HabitFormSchema.and(
  z.object({
    id: z.string().min(1).optional(),
    actionId: z.string().optional(),
    expectedVersion: z.number().int().min(1).optional(),
  })
);

const HabitStatusBodySchema = z.object({
  actionId: z.string().optional(),
  status: EntityStatusSchema,
  expectedVersion: z.number().int().min(1).optional(),
});

const HabitCompleteBodySchema = z.object({
  actionId: z.string().optional(),
  dayKey: DayKeySchema.optional(),
  value: z.number().positive().optional(),
  note: z.string().max(400).optional(),
  occurredAt: z.string().optional(),
});

const ReversalBodySchema = z.object({
  actionId: z.string().optional(),
  reasonNote: z.string().max(400).optional(),
});

const QuestBodySchema = QuestFormSchema.and(
  z.object({
    id: z.string().min(1).optional(),
    actionId: z.string().optional(),
    attachmentMeta: z
      .object({
        label: z.string().max(60),
        referenceNote: z.string().max(240),
      })
      .nullable()
      .optional(),
    expectedVersion: z.number().int().min(1).optional(),
  })
);

const QuestStatusBodySchema = z.object({
  actionId: z.string().optional(),
  status: QuestStatusSchema,
  expectedVersion: z.number().int().min(1).optional(),
});

const QuestChecklistToggleBodySchema = z.object({
  actionId: z.string().optional(),
  itemId: z.string().min(1),
  dayKey: DayKeySchema.optional(),
});

const QuestCompleteBodySchema = z.object({
  actionId: z.string().optional(),
  dayKey: DayKeySchema.optional(),
  note: z.string().max(400).optional(),
  occurredAt: z.string().optional(),
});

const QuestGroupBodySchema = QuestGroupFormSchema.extend({
  id: z.string().min(1).optional(),
  actionId: z.string().optional(),
  expectedVersion: z.number().int().min(1).optional(),
});

const DailyReviewBodySchema = DailyReviewFormSchema.omit({ dayKey: true }).extend({
  actionId: z.string().optional(),
  expectedVersion: z.number().int().min(1).optional(),
});

const AdoptLocalBodySchema = z.object({
  actionId: z.string().optional(),
  sourceLabel: z.string().optional(),
  bundle: AscendExportBundleSchema,
});

export function createCoreRoutes(store: CloudDataStore) {
  const router = new Hono<{ Variables: AscendApiVariables }>();

  router.get('/bootstrap', async (c) => {
    const user = c.get('authUser');
    const snapshot = await getBootstrapSnapshot(store, user.id);
    return c.json(snapshot);
  });

  router.put('/profile/settings', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, ProfileSettingsBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await updateProfileAndSettingsCloud(store, user.id, actionId, body);
    return c.json({ ...result.data, deduplicated: result.deduplicated });
  });

  router.post('/categories', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, CategoryCreateBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await createCategoryCloud(store, user.id, actionId, body);
    return c.json({ category: result.data, deduplicated: result.deduplicated }, 201);
  });

  router.patch('/categories/:id', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, CategoryUpdateBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await updateCategoryCloud(store, user.id, actionId, c.req.param('id'), body);
    return c.json({ category: result.data, deduplicated: result.deduplicated });
  });

  router.post('/habits', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, HabitBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await createHabitCloud(store, user.id, actionId, body);
    return c.json({ habit: result.data, deduplicated: result.deduplicated }, 201);
  });

  router.put('/habits/:id', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, HabitBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await updateHabitCloud(store, user.id, actionId, c.req.param('id'), body);
    return c.json({ habit: result.data, deduplicated: result.deduplicated });
  });

  router.patch('/habits/:id/status', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, HabitStatusBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await changeHabitStatusCloud(
      store,
      user.id,
      actionId,
      c.req.param('id'),
      body.status,
      body.expectedVersion
    );
    return c.json({ habit: result.data, deduplicated: result.deduplicated });
  });

  router.post('/habits/:id/complete', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, HabitCompleteBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await completeHabitCloud(store, user.id, actionId, {
      habitId: c.req.param('id'),
      dayKey: body.dayKey,
      value: body.value,
      note: body.note,
      occurredAt: body.occurredAt,
    });
    return c.json({ ...result.data, deduplicated: result.deduplicated });
  });

  router.post('/habit-completions/:id/reverse', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, ReversalBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await reverseHabitCompletionCloud(
      store,
      user.id,
      actionId,
      c.req.param('id'),
      body.reasonNote
    );
    return c.json({ ...result.data, deduplicated: result.deduplicated });
  });

  router.post('/quests', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, QuestBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const attachmentMeta =
      body.attachmentMeta !== undefined
        ? body.attachmentMeta
        : body.attachmentLabel
          ? { label: body.attachmentLabel, referenceNote: body.attachmentReferenceNote ?? '' }
          : null;
    const result = await createQuestCloud(store, user.id, actionId, {
      ...body,
      attachmentMeta,
    });
    return c.json({ quest: result.data, deduplicated: result.deduplicated }, 201);
  });

  router.put('/quests/:id', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, QuestBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const attachmentMeta =
      body.attachmentMeta !== undefined
        ? body.attachmentMeta
        : body.attachmentLabel
          ? { label: body.attachmentLabel, referenceNote: body.attachmentReferenceNote ?? '' }
          : null;
    const result = await updateQuestCloud(store, user.id, actionId, c.req.param('id'), {
      ...body,
      attachmentMeta,
    });
    return c.json({ quest: result.data, deduplicated: result.deduplicated });
  });

  router.patch('/quests/:id/status', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, QuestStatusBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await changeQuestStatusCloud(
      store,
      user.id,
      actionId,
      c.req.param('id'),
      body.status,
      body.expectedVersion
    );
    return c.json({ quest: result.data, deduplicated: result.deduplicated });
  });

  router.post('/quests/:id/checklist/toggle', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, QuestChecklistToggleBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await toggleQuestChecklistItemCloud(store, user.id, actionId, {
      questId: c.req.param('id'),
      itemId: body.itemId,
      dayKey: body.dayKey,
    });
    return c.json({ ...result.data, deduplicated: result.deduplicated });
  });

  router.post('/quests/:id/complete', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, QuestCompleteBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await completeQuestCloud(store, user.id, actionId, {
      questId: c.req.param('id'),
      dayKey: body.dayKey,
      note: body.note,
      occurredAt: body.occurredAt,
    });
    return c.json({ ...result.data, deduplicated: result.deduplicated });
  });

  router.post('/quest-completions/:id/reverse', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, ReversalBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await reverseQuestCompletionCloud(
      store,
      user.id,
      actionId,
      c.req.param('id'),
      body.reasonNote
    );
    return c.json({ ...result.data, deduplicated: result.deduplicated });
  });

  router.post('/quest-groups', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, QuestGroupBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await createQuestGroupCloud(store, user.id, actionId, body);
    return c.json({ group: result.data, deduplicated: result.deduplicated }, 201);
  });

  router.put('/quest-groups/:id', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, QuestGroupBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await updateQuestGroupCloud(store, user.id, actionId, c.req.param('id'), body);
    return c.json({ group: result.data, deduplicated: result.deduplicated });
  });

  router.patch('/quest-groups/:id/status', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, HabitStatusBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await changeQuestGroupStatusCloud(
      store,
      user.id,
      actionId,
      c.req.param('id'),
      body.status,
      body.expectedVersion
    );
    return c.json({ group: result.data, deduplicated: result.deduplicated });
  });

  router.post('/days/:dayKey/rest-toggle', async (c) => {
    const user = c.get('authUser');
    const dayKey = DayKeySchema.safeParse(c.req.param('dayKey'));
    if (!dayKey.success) throw new ValidationError('Invalid dayKey (expected YYYY-MM-DD).');
    const actionId = c.req.header('X-Action-Id') ?? undefined;
    const result = await toggleRestDayCloud(store, user.id, actionId, dayKey.data);
    return c.json({ dailyRecord: result.data, deduplicated: result.deduplicated });
  });

  router.put('/days/:dayKey/review', async (c) => {
    const user = c.get('authUser');
    const dayKey = DayKeySchema.safeParse(c.req.param('dayKey'));
    if (!dayKey.success) throw new ValidationError('Invalid dayKey (expected YYYY-MM-DD).');
    const body = await parseJsonBody(c.req.raw, DailyReviewBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await saveDailyReviewCloud(store, user.id, actionId, {
      ...body,
      dayKey: dayKey.data,
    });
    return c.json({ review: result.data, deduplicated: result.deduplicated });
  });

  router.get('/history', async (c) => {
    const user = c.get('authUser');
    const limitParam = c.req.query('limit');
    const limit = limitParam ? Math.min(500, Math.max(1, Number(limitParam))) : undefined;
    const history = await getCloudHistory(store, user.id, {
      dayKey: c.req.query('dayKey'),
      type: c.req.query('type'),
      entityType: c.req.query('entityType'),
      limit: Number.isFinite(limit) ? limit : undefined,
    });
    return c.json(history);
  });

  router.get('/export', async (c) => {
    const user = c.get('authUser');
    const bundle = await exportCloudBundle(store, user.id);
    return c.json(bundle);
  });

  router.post('/migration/adopt-local', async (c) => {
    const user = c.get('authUser');
    const body = await parseJsonBody(c.req.raw, AdoptLocalBodySchema);
    const actionId = getActionIdFromRequest(c.req.header('X-Action-Id'), body.actionId);
    const result = await adoptLocalBundleCloud(store, user.id, actionId, {
      bundle: body.bundle,
      sourceLabel: body.sourceLabel,
    });
    return c.json({ ...result.data, deduplicated: result.deduplicated });
  });

  return router;
}
