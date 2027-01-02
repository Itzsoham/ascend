import type {
  AchievementRecord,
  AttributeCode,
  DungeonTemplateRecord,
  MilestoneRecord,
  SkillStageCompletionConfig,
  SkillStageUnlockConfig,
} from '../types';

export interface SkillTemplateSeed {
  templateKey: string;
  name: string;
  description: string;
  icon: string;
  categoryId: string;
  primaryAttributeCode: AttributeCode;
  secondaryAttributeCode: AttributeCode | null;
  stages: Array<{
    title: string;
    description: string;
    unlockConfig: SkillStageUnlockConfig;
    completionConfig: SkillStageCompletionConfig;
    milestoneBonusXp: number;
    recommendedTasks: Array<{ title: string; isRequired: boolean }>;
  }>;
}

export const STARTER_SKILL_TEMPLATES: readonly SkillTemplateSeed[] = [
  {
    templateKey: 'skill-tpl-sleep-discipline',
    name: 'Sleep & Recovery Discipline',
    description: 'Build consistent wind-down and wake rhythms without extreme protocols.',
    icon: 'Moon',
    categoryId: 'cat-routine',
    primaryAttributeCode: 'VIT',
    secondaryAttributeCode: 'DIS',
    stages: [
      {
        title: 'Stage 1 — Establish a baseline',
        description: 'Anchor a repeatable morning wake target and wind-down habit.',
        unlockConfig: {},
        completionConfig: { minRequiredActivitiesCompleted: 2, minQualifyingDays: 3 },
        milestoneBonusXp: 25,
        recommendedTasks: [
          { title: 'Choose sustainable wake & wind-down target', isRequired: true },
          { title: 'Keep charger away from bed for 3 evenings', isRequired: true },
          { title: 'Review sleep energy in Daily Review', isRequired: false },
        ],
      },
      {
        title: 'Stage 2 — Strengthen consistency',
        description: 'Link daily movement or screen-curfew habits and track weekly patterns.',
        unlockConfig: { requirePreviousStageCompleted: true },
        completionConfig: { minRequiredActivitiesCompleted: 2, minQualifyingDays: 7 },
        milestoneBonusXp: 35,
        recommendedTasks: [
          { title: 'Practice 20-minute screen-free wind-down', isRequired: true },
          { title: 'Log morning energy notes across a full week', isRequired: true },
        ],
      },
      {
        title: 'Stage 3 — Sustainable autonomy',
        description: 'Adapt cleanly around busy schedules and protect recovery days.',
        unlockConfig: { requirePreviousStageCompleted: true },
        completionConfig: { minRequiredActivitiesCompleted: 1, minQualifyingDays: 14 },
        milestoneBonusXp: 50,
        recommendedTasks: [
          { title: 'Complete a Weekly Review examining recovery triggers', isRequired: true },
        ],
      },
    ],
  },
  {
    templateKey: 'skill-tpl-deep-work',
    name: 'Deep Work & Cognitive Craft',
    description: 'Strengthen uninterrupted concentration on complex problems and learning.',
    icon: 'Brain',
    categoryId: 'cat-learning',
    primaryAttributeCode: 'INT',
    secondaryAttributeCode: 'DIS',
    stages: [
      {
        title: 'Stage 1 — Eliminate friction',
        description: 'Complete short distraction-free focus sprints with defined deliverables.',
        unlockConfig: {},
        completionConfig: { minRequiredActivitiesCompleted: 2, minQualifyingDays: 2 },
        milestoneBonusXp: 25,
        recommendedTasks: [
          { title: 'Complete two 45-minute single-task blocks', isRequired: true },
          { title: 'Write session output note on completion', isRequired: true },
        ],
      },
      {
        title: 'Stage 2 — Structured synthesis',
        description: 'Pair active study habits with concrete weekly quest deliverables.',
        unlockConfig: { requirePreviousStageCompleted: true },
        completionConfig: { minRequiredActivitiesCompleted: 2, minQualifyingDays: 7 },
        milestoneBonusXp: 40,
        recommendedTasks: [
          { title: 'Ship a tracked learning quest milestone', isRequired: true },
          { title: 'Summarize key concepts learned this week', isRequired: true },
        ],
      },
    ],
  },
  {
    templateKey: 'skill-tpl-strength',
    name: 'Strength & Conditioning',
    description: 'Progressive physical training balanced with planned rest and mobility.',
    icon: 'Dumbbell',
    categoryId: 'cat-physical',
    primaryAttributeCode: 'STR',
    secondaryAttributeCode: 'VIT',
    stages: [
      {
        title: 'Stage 1 — Form & baseline',
        description: 'Establish a safe 2-3x/week routine with warm-up and recovery.',
        unlockConfig: {},
        completionConfig: { minRequiredActivitiesCompleted: 2, minQualifyingDays: 3 },
        milestoneBonusXp: 25,
        recommendedTasks: [
          { title: 'Complete 3 controlled training or mobility sessions', isRequired: true },
          { title: 'Plan at least 1 dedicated rest day per week', isRequired: true },
        ],
      },
      {
        title: 'Stage 2 — Progressive load',
        description: 'Increase reps, distance, or time gradually while logging fatigue.',
        unlockConfig: { requirePreviousStageCompleted: true },
        completionConfig: { minRequiredActivitiesCompleted: 2, minQualifyingDays: 10 },
        milestoneBonusXp: 40,
        recommendedTasks: [
          { title: 'Record progressive workout volume across 4 sessions', isRequired: true },
          { title: 'Maintain recovery hydration & mobility check-ins', isRequired: true },
        ],
      },
    ],
  },
  {
    templateKey: 'skill-tpl-communication',
    name: 'Communication & Presence',
    description: 'Cultivate thoughtful listening, clear writing, and genuine social engagement.',
    icon: 'MessageSquare',
    categoryId: 'cat-social',
    primaryAttributeCode: 'SOC',
    secondaryAttributeCode: 'WIS',
    stages: [
      {
        title: 'Stage 1 — Intentional outreach',
        description: 'Initiate meaningful check-ins and practice concise, active listening.',
        unlockConfig: {},
        completionConfig: { minRequiredActivitiesCompleted: 2 },
        milestoneBonusXp: 25,
        recommendedTasks: [
          { title: 'Have two unhurried conversations with friends or peers', isRequired: true },
          { title: 'Capture one key takeaway in Daily Review', isRequired: true },
        ],
      },
      {
        title: 'Stage 2 — Clear articulation',
        description: 'Synthesize ideas clearly in discussions, presentations, or structured notes.',
        unlockConfig: { requirePreviousStageCompleted: true },
        completionConfig: { minRequiredActivitiesCompleted: 2, minQualifyingDays: 5 },
        milestoneBonusXp: 35,
        recommendedTasks: [
          { title: 'Deliver structured feedback or presentation note', isRequired: true },
          { title: 'Follow up thoughtfully on an open conversation', isRequired: true },
        ],
      },
    ],
  },
];

export function buildBuiltInDungeonTemplates(nowIso: string): DungeonTemplateRecord[] {
  return [
    {
      id: 'dng-tpl-focus-sprint',
      name: '7-Day Focus Sprint',
      description:
        'Maintain daily single-task focus blocks and intentional rest across one steady week.',
      categoryId: 'cat-learning',
      difficulty: 'normal',
      durationDays: 7,
      checkpointTemplate: [
        {
          title: 'Checkpoint 1 — Day 2 Momentum',
          description: 'Log 2 focused work or study completions without multitasking.',
          requiredCount: 2,
        },
        {
          title: 'Checkpoint 2 — Day 5 Midpoint Review',
          description: 'Reach 5 qualifying completions and note friction points.',
          requiredCount: 3,
        },
        {
          title: 'Checkpoint 3 — Sprint Synthesis',
          description: 'Wrap up your weekly target and record key takeaways.',
          requiredCount: 2,
        },
      ],
      completionConfig: { requireAllCheckpoints: true },
      safetyNotes:
        'General productivity template only. Take breaks, honor planned rest days, and adapt targets whenever fatigued.',
      isBuiltIn: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'dng-tpl-morning-rhythm',
      name: '14-Day Balanced Morning Rhythm',
      description:
        'Build calm morning consistency through hydration, sunlight, and unhurried planning.',
      categoryId: 'cat-routine',
      difficulty: 'challenging',
      durationDays: 14,
      checkpointTemplate: [
        {
          title: 'Checkpoint 1 — First 4 Mornings',
          description: 'Check in with your morning anchor habit 4 times.',
          requiredCount: 4,
        },
        {
          title: 'Checkpoint 2 — Mid-Cycle Check-in',
          description: 'Complete 4 additional mornings including planned recovery days.',
          requiredCount: 4,
        },
        {
          title: 'Checkpoint 3 — Sustainable Rhythm Lock',
          description: 'Finish 4 closing morning check-ins cleanly.',
          requiredCount: 4,
        },
      ],
      completionConfig: { requireAllCheckpoints: true },
      safetyNotes:
        'Wellness routine guide, not medical or sleep therapy advice. Skip or adjust freely when unwell or traveling.',
      isBuiltIn: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'dng-tpl-digital-boundary',
      name: '7-Day Mindful Tech Boundary',
      description:
        'Replace passive late-night scrolling with reading, reflection, or unhurried rest.',
      categoryId: 'cat-detox',
      difficulty: 'normal',
      durationDays: 7,
      checkpointTemplate: [
        {
          title: 'Checkpoint 1 — Evening Curfew Baseline',
          description: 'Put distracting feeds away 30 minutes before bed twice.',
          requiredCount: 2,
        },
        {
          title: 'Checkpoint 2 — Mindful Replacement',
          description: 'Swap evening scrolling for reading, journaling, or conversation 3 times.',
          requiredCount: 3,
        },
      ],
      completionConfig: { requireAllCheckpoints: true },
      safetyNotes:
        'Flexible digital mindfulness challenge. Ordinary social communication, calls, and leisure are encouraged.',
      isBuiltIn: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function buildBuiltInAchievements(): AchievementRecord[] {
  return [
    {
      id: 'ach-first-step',
      code: 'first_completion',
      name: 'First Step',
      description: 'Record your very first valid habit or quest completion.',
      icon: 'Sparkles',
      category: 'Consistency',
      rarity: 'Common',
      unlockConfig: { metric: 'total_completions', threshold: 1 },
      xpReward: 0,
      isBuiltIn: true,
    },
    {
      id: 'ach-ten-completions',
      code: 'ten_completions',
      name: 'Steady Builder',
      description: 'Complete 10 habits or quests cleanly.',
      icon: 'CheckCircle2',
      category: 'Consistency',
      rarity: 'Common',
      unlockConfig: { metric: 'total_completions', threshold: 10 },
      xpReward: 0,
      isBuiltIn: true,
    },
    {
      id: 'ach-fifty-completions',
      code: 'fifty_completions',
      name: 'System Forged',
      description: 'Reach 50 recorded habit and quest completions.',
      icon: 'Shield',
      category: 'Consistency',
      rarity: 'Rare',
      unlockConfig: { metric: 'total_completions', threshold: 50 },
      xpReward: 0,
      isBuiltIn: true,
    },
    {
      id: 'ach-streak-3',
      code: 'streak_3',
      name: 'Three-Day Ignition',
      description: 'Build an overall streak of at least 3 qualifying days.',
      icon: 'Flame',
      category: 'Streaks',
      rarity: 'Common',
      unlockConfig: { metric: 'longest_streak', threshold: 3 },
      xpReward: 0,
      isBuiltIn: true,
    },
    {
      id: 'ach-streak-7',
      code: 'streak_7',
      name: 'Full Week Cadence',
      description: 'Sustain a 7-day qualifying cadence.',
      icon: 'Flame',
      category: 'Streaks',
      rarity: 'Rare',
      unlockConfig: { metric: 'longest_streak', threshold: 7 },
      xpReward: 0,
      isBuiltIn: true,
    },
    {
      id: 'ach-streak-30',
      code: 'streak_30',
      name: 'Thirty-Day Unbroken',
      description: 'Reach a 30-day longest qualifying streak.',
      icon: 'Crown',
      category: 'Streaks',
      rarity: 'Epic',
      unlockConfig: { metric: 'longest_streak', threshold: 30 },
      xpReward: 0,
      isBuiltIn: true,
    },
    {
      id: 'ach-xp-500',
      code: 'xp_500',
      name: 'Rising Surge',
      description: 'Accumulate 500 net Total XP.',
      icon: 'Zap',
      category: 'Progression',
      rarity: 'Rare',
      unlockConfig: { metric: 'total_xp', threshold: 500 },
      xpReward: 0,
      isBuiltIn: true,
    },
    {
      id: 'ach-level-10',
      code: 'level_10',
      name: 'E-Rank Capstone',
      description: 'Reach Character Level 10.',
      icon: 'Award',
      category: 'Level',
      rarity: 'Rare',
      unlockConfig: { metric: 'character_level', threshold: 10 },
      xpReward: 0,
      isBuiltIn: true,
    },
    {
      id: 'ach-level-25',
      code: 'level_25',
      name: 'C-Rank Ascendant',
      description: 'Reach Character Level 25.',
      icon: 'Trophy',
      category: 'Level',
      rarity: 'Epic',
      unlockConfig: { metric: 'character_level', threshold: 25 },
      xpReward: 0,
      isBuiltIn: true,
    },
    {
      id: 'ach-first-skill-stage',
      code: 'first_skill_stage',
      name: 'Craft Apprentice',
      description: 'Complete your first skill progression stage.',
      icon: 'Layers',
      category: 'Skills',
      rarity: 'Rare',
      unlockConfig: { metric: 'skill_stages_completed', threshold: 1 },
      xpReward: 0,
      isBuiltIn: true,
    },
    {
      id: 'ach-first-dungeon',
      code: 'first_dungeon',
      name: 'Gate Clearer',
      description: 'Complete your first bounded dungeon challenge.',
      icon: 'Swords',
      category: 'Dungeons',
      rarity: 'Epic',
      unlockConfig: { metric: 'dungeons_completed', threshold: 1 },
      xpReward: 0,
      isBuiltIn: true,
    },
  ];
}

export function buildBuiltInMilestones(nowIso: string): MilestoneRecord[] {
  return [
    {
      id: 'ms-first-day',
      code: 'first_completed_day',
      name: 'First Qualifying Day',
      description: 'Complete your first qualifying day of activity.',
      unlockConfig: { metric: 'total_completions', threshold: 1 },
      rewardId: null,
      createdAt: nowIso,
    },
    {
      id: 'ms-seven-days',
      code: 'seven_qualifying_days',
      name: '7-Day Momentum Milestone',
      description: 'Reach a 7-day qualifying streak.',
      unlockConfig: { metric: 'longest_streak', threshold: 7 },
      rewardId: null,
      createdAt: nowIso,
    },
    {
      id: 'ms-thirty-days',
      code: 'thirty_day_consistency',
      name: '30-Day Mastery Milestone',
      description: 'Reach a 30-day qualifying streak.',
      unlockConfig: { metric: 'longest_streak', threshold: 30 },
      rewardId: null,
      createdAt: nowIso,
    },
    {
      id: 'ms-first-skill-stage',
      code: 'first_skill_stage',
      name: 'First Skill Stage Completed',
      description: 'Advance through your first structured skill stage.',
      unlockConfig: { metric: 'skill_stages_completed', threshold: 1 },
      rewardId: null,
      createdAt: nowIso,
    },
    {
      id: 'ms-first-dungeon',
      code: 'first_dungeon_cleared',
      name: 'First Dungeon Completed',
      description: 'Clear every checkpoint in a structured dungeon challenge.',
      unlockConfig: { metric: 'dungeons_completed', threshold: 1 },
      rewardId: null,
      createdAt: nowIso,
    },
    {
      id: 'ms-level-10',
      code: 'level_10_milestone',
      name: 'Reach Level 10',
      description: 'Advance your character progression to Level 10.',
      unlockConfig: { metric: 'character_level', threshold: 10 },
      rewardId: null,
      createdAt: nowIso,
    },
  ];
}
