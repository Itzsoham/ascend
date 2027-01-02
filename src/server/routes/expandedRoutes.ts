import { Hono } from 'hono';
import { z } from 'zod';
import {
  AttributeCodeSchema,
  BoundaryTimeSchema,
  DayKeySchema,
  TimezoneSchema,
} from '@/domain/validation/schemas';
import type { AscendApiVariables } from '../auth/middleware';
import type { CloudDataStore } from '../db/txContext';
import { ValidationError } from '../lib/errors';
import {
  advanceDungeonCheckpointCloud,
  changeDungeonStatusCloud,
  completeSkillStageCloud,
  createRewardCloud,
  createSkillCloud,
  linkSkillStageActivityCloud,
  startDungeonCloud,
  toggleSkillCustomTaskCloud,
  updateRewardStatusCloud,
  updateSkillStatusCloud,
} from '../services/expandedDomainService';
import {
  createReminderCloud,
  deleteReminderCloud,
  recordNotificationEventCloud,
  saveWeeklyReviewCloud,
  updateReminderCloud,
} from '../services/weeklyAndReminderService';

async function parseJson<S extends z.ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S>> {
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

function resolveActionId(headerVal: string | undefined, bodyVal: unknown): string | undefined {
  if (typeof bodyVal === 'string' && bodyVal.trim()) return bodyVal.trim();
  if (headerVal && headerVal.trim()) return headerVal.trim();
  return undefined;
}

const CreateSkillSchema = z.object({
  actionId: z.string().optional(),
  templateKey: z.string().optional(),
  name: z.string().trim().max(80).optional(),
  description: z.string().trim().max(400).optional(),
  icon: z.string().max(40).optional(),
  categoryId: z.string().optional(),
  primaryAttributeCode: AttributeCodeSchema.optional(),
  secondaryAttributeCode: AttributeCodeSchema.nullable().optional(),
  notes: z.string().max(1000).optional(),
  stages: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(80),
        description: z.string().trim().max(300).default(''),
        milestoneBonusXp: z.number().int().min(0).max(100).default(25),
        tasks: z
          .array(
            z.object({
              title: z.string().trim().min(1).max(120),
              isRequired: z.boolean().default(true),
            })
          )
          .default([]),
      })
    )
    .optional(),
});

const SkillStatusBodySchema = z.object({
  actionId: z.string().optional(),
  status: z.enum(['locked', 'available', 'active', 'completed', 'paused']),
  expectedVersion: z.number().int().min(1).optional(),
});

const LinkSkillActivitySchema = z.object({
  actionId: z.string().optional(),
  activityType: z.enum(['habit', 'quest', 'custom_task']),
  activityId: z.string().optional(),
  title: z.string().trim().min(1).max(120),
  isRequired: z.boolean().default(true),
});

const StartDungeonSchema = z.object({
  actionId: z.string().optional(),
  templateId: z.string().optional(),
  name: z.string().trim().max(90).optional(),
  description: z.string().trim().max(500).optional(),
  categoryId: z.string().optional(),
  difficulty: z.enum(['normal', 'challenging', 'hard', 'extreme']).optional(),
  durationDays: z.number().int().min(1).max(90).optional(),
  primaryAttributeCode: AttributeCodeSchema.optional(),
  secondaryAttributeCode: AttributeCodeSchema.nullable().optional(),
  checkpoints: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(90),
        description: z.string().trim().max(300).default(''),
        requiredCount: z.number().int().min(1).max(100).default(1),
      })
    )
    .optional(),
  linkedActivities: z
    .array(
      z.object({
        activityType: z.enum(['habit', 'quest']),
        activityId: z.string().min(1),
      })
    )
    .optional(),
});

const DungeonStatusBodySchema = z.object({
  actionId: z.string().optional(),
  status: z.enum(['available', 'active', 'completed', 'failed', 'abandoned', 'paused']),
  abandonReason: z.string().max(400).optional(),
  expectedVersion: z.number().int().min(1).optional(),
});

const CreateRewardBodySchema = z.object({
  actionId: z.string().optional(),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(400).default(''),
  icon: z.string().max(40).optional(),
  rarity: z.enum(['Common', 'Rare', 'Epic', 'Legendary', 'Champion']).default('Common'),
  estimatedCost: z.string().trim().max(40).nullable().optional(),
  linkedMilestoneId: z.string().nullable().optional(),
});

const UpdateRewardStatusSchema = z.object({
  actionId: z.string().optional(),
  status: z.enum(['planned', 'unlocked', 'redeemed', 'archived']),
  expectedVersion: z.number().int().min(1).optional(),
});

const WeeklyReviewBodySchema = z.object({
  actionId: z.string().optional(),
  weekStartDayKey: DayKeySchema,
  mode: z.enum(['automatic', 'manual', 'both']).optional(),
  wentWell: z.string().max(1500).default(''),
  progressOverlooked: z.string().max(1500).default(''),
  learned: z.string().max(1500).default(''),
  difficulties: z.string().max(1500).default(''),
  needsAttention: z.string().max(1500).default(''),
  nextWeekFocus: z.string().max(1500).default(''),
  status: z.enum(['draft', 'completed']).optional(),
  expectedVersion: z.number().int().min(1).optional(),
});

const CreateReminderBodySchema = z.object({
  actionId: z.string().optional(),
  entityType: z.enum(['habit', 'quest', 'daily_review', 'weekly_review', 'streak_summary']),
  entityId: z.string().nullable().optional(),
  title: z.string().trim().min(1).max(80),
  enabled: z.boolean().default(true),
  time: BoundaryTimeSchema,
  timezone: TimezoneSchema.optional(),
  repeatConfig: z.object({ days: z.array(z.number().int().min(0).max(6)).optional() }).optional(),
});

const UpdateReminderBodySchema = z.object({
  actionId: z.string().optional(),
  title: z.string().trim().min(1).max(80).optional(),
  enabled: z.boolean().optional(),
  time: BoundaryTimeSchema.optional(),
  timezone: TimezoneSchema.optional(),
  repeatConfig: z.object({ days: z.array(z.number().int().min(0).max(6)).optional() }).optional(),
  expectedVersion: z.number().int().min(1).optional(),
});

const NotificationEventBodySchema = z.object({
  actionId: z.string().optional(),
  status: z.enum(['triggered', 'dismissed', 'failed']),
  scheduledAt: z.string().optional(),
  errorMessage: z.string().nullable().optional(),
});

export function createExpandedRoutes(store: CloudDataStore) {
  const router = new Hono<{ Variables: AscendApiVariables }>();

  // Skills & Stages
  router.post('/skills', async (c) => {
    const user = c.get('authUser');
    const body = await parseJson(c.req.raw, CreateSkillSchema);
    const actionId = resolveActionId(c.req.header('X-Action-Id'), body.actionId);
    const res = await createSkillCloud(store, user.id, actionId, body);
    return c.json({ skill: res.data, deduplicated: res.deduplicated }, 201);
  });

  router.patch('/skills/:id/status', async (c) => {
    const user = c.get('authUser');
    const body = await parseJson(c.req.raw, SkillStatusBodySchema);
    const actionId = resolveActionId(c.req.header('X-Action-Id'), body.actionId);
    const res = await updateSkillStatusCloud(
      store,
      user.id,
      actionId,
      c.req.param('id'),
      body.status,
      body.expectedVersion
    );
    return c.json({ skill: res.data, deduplicated: res.deduplicated });
  });

  router.post('/skill-stages/:stageId/activities', async (c) => {
    const user = c.get('authUser');
    const body = await parseJson(c.req.raw, LinkSkillActivitySchema);
    const actionId = resolveActionId(c.req.header('X-Action-Id'), body.actionId);
    const res = await linkSkillStageActivityCloud(store, user.id, actionId, {
      stageId: c.req.param('stageId'),
      ...body,
    });
    return c.json({ activity: res.data, deduplicated: res.deduplicated }, 201);
  });

  router.post('/skill-stages/:stageId/tasks/:itemId/toggle', async (c) => {
    const user = c.get('authUser');
    const actionId = c.req.header('X-Action-Id') ?? undefined;
    const res = await toggleSkillCustomTaskCloud(
      store,
      user.id,
      actionId,
      c.req.param('stageId'),
      c.req.param('itemId')
    );
    return c.json({ ...res.data, deduplicated: res.deduplicated });
  });

  router.post('/skill-stages/:stageId/complete', async (c) => {
    const user = c.get('authUser');
    const actionId = c.req.header('X-Action-Id') ?? undefined;
    const res = await completeSkillStageCloud(store, user.id, actionId, c.req.param('stageId'));
    return c.json({ ...res.data, deduplicated: res.deduplicated });
  });

  // Dungeons & Checkpoints
  router.post('/dungeons', async (c) => {
    const user = c.get('authUser');
    const body = await parseJson(c.req.raw, StartDungeonSchema);
    const actionId = resolveActionId(c.req.header('X-Action-Id'), body.actionId);
    const res = await startDungeonCloud(store, user.id, actionId, body);
    return c.json({ ...res.data, deduplicated: res.deduplicated }, 201);
  });

  router.post('/dungeon-checkpoints/:id/advance', async (c) => {
    const user = c.get('authUser');
    const actionId = c.req.header('X-Action-Id') ?? undefined;
    const res = await advanceDungeonCheckpointCloud(store, user.id, actionId, c.req.param('id'));
    return c.json({ ...res.data, deduplicated: res.deduplicated });
  });

  router.patch('/dungeons/:id/status', async (c) => {
    const user = c.get('authUser');
    const body = await parseJson(c.req.raw, DungeonStatusBodySchema);
    const actionId = resolveActionId(c.req.header('X-Action-Id'), body.actionId);
    const res = await changeDungeonStatusCloud(
      store,
      user.id,
      actionId,
      c.req.param('id'),
      body.status,
      body.abandonReason,
      body.expectedVersion
    );
    return c.json({ dungeon: res.data, deduplicated: res.deduplicated });
  });

  // Rewards
  router.post('/rewards', async (c) => {
    const user = c.get('authUser');
    const body = await parseJson(c.req.raw, CreateRewardBodySchema);
    const actionId = resolveActionId(c.req.header('X-Action-Id'), body.actionId);
    const res = await createRewardCloud(store, user.id, actionId, body);
    return c.json({ reward: res.data, deduplicated: res.deduplicated }, 201);
  });

  router.patch('/rewards/:id/status', async (c) => {
    const user = c.get('authUser');
    const body = await parseJson(c.req.raw, UpdateRewardStatusSchema);
    const actionId = resolveActionId(c.req.header('X-Action-Id'), body.actionId);
    const res = await updateRewardStatusCloud(
      store,
      user.id,
      actionId,
      c.req.param('id'),
      body.status,
      body.expectedVersion
    );
    return c.json({ reward: res.data, deduplicated: res.deduplicated });
  });

  // Weekly Reviews
  router.put('/weekly-reviews', async (c) => {
    const user = c.get('authUser');
    const body = await parseJson(c.req.raw, WeeklyReviewBodySchema);
    const actionId = resolveActionId(c.req.header('X-Action-Id'), body.actionId);
    const res = await saveWeeklyReviewCloud(store, user.id, actionId, body);
    return c.json({ weeklyReview: res.data, deduplicated: res.deduplicated });
  });

  // Reminders & Notifications
  router.post('/reminders', async (c) => {
    const user = c.get('authUser');
    const body = await parseJson(c.req.raw, CreateReminderBodySchema);
    const actionId = resolveActionId(c.req.header('X-Action-Id'), body.actionId);
    const res = await createReminderCloud(store, user.id, actionId, body);
    return c.json({ reminder: res.data, deduplicated: res.deduplicated }, 201);
  });

  router.patch('/reminders/:id', async (c) => {
    const user = c.get('authUser');
    const body = await parseJson(c.req.raw, UpdateReminderBodySchema);
    const actionId = resolveActionId(c.req.header('X-Action-Id'), body.actionId);
    const res = await updateReminderCloud(store, user.id, actionId, c.req.param('id'), body);
    return c.json({ reminder: res.data, deduplicated: res.deduplicated });
  });

  router.delete('/reminders/:id', async (c) => {
    const user = c.get('authUser');
    const actionId = c.req.header('X-Action-Id') ?? undefined;
    const res = await deleteReminderCloud(store, user.id, actionId, c.req.param('id'));
    return c.json({ ...res.data, deduplicated: res.deduplicated });
  });

  router.post('/reminders/:id/events', async (c) => {
    const user = c.get('authUser');
    const body = await parseJson(c.req.raw, NotificationEventBodySchema);
    const actionId = resolveActionId(c.req.header('X-Action-Id'), body.actionId);
    const res = await recordNotificationEventCloud(store, user.id, actionId, {
      reminderId: c.req.param('id'),
      ...body,
    });
    return c.json({ event: res.data, deduplicated: res.deduplicated }, 201);
  });

  return router;
}
