import type { AttributeCode, Difficulty, RankTier } from '../types';

export const APP_VERSION = '1.0.0';
export const EVENT_SCHEMA_VERSION = 1;
export const EXPORT_FORMAT_VERSION = 1;

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
export const DEFAULT_DAY_BOUNDARY_TIME = '04:00';
export const DEFAULT_QUALIFYING_MIN_XP = 20;

export const MAX_CHARACTER_LEVEL = 100;

export const DIFFICULTY_BASE_XP: Record<Difficulty, number> = {
  easy: 10,
  normal: 20,
  challenging: 35,
  hard: 50,
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Easy',
  normal: 'Normal',
  challenging: 'Challenging',
  hard: 'Hard',
};

export interface RankRange {
  rank: RankTier;
  minLevel: number;
  maxLevel: number;
  title: string;
}

export const RANK_RANGES: readonly RankRange[] = [
  { rank: 'E', minLevel: 1, maxLevel: 10, title: 'E-Rank' },
  { rank: 'D', minLevel: 11, maxLevel: 20, title: 'D-Rank' },
  { rank: 'C', minLevel: 21, maxLevel: 30, title: 'C-Rank' },
  { rank: 'B', minLevel: 31, maxLevel: 40, title: 'B-Rank' },
  { rank: 'A', minLevel: 41, maxLevel: 50, title: 'A-Rank' },
  { rank: 'S', minLevel: 51, maxLevel: 75, title: 'S-Rank' },
  { rank: 'Monarch', minLevel: 76, maxLevel: 100, title: 'Monarch' },
] as const;

export interface AttributeDefinition {
  code: AttributeCode;
  name: string;
  description: string;
  examples: string;
}

export const ATTRIBUTE_DEFINITIONS: readonly AttributeDefinition[] = [
  {
    code: 'STR',
    name: 'Strength',
    description: 'Physical strength and capability',
    examples: 'Strength training, progressive resistance workouts',
  },
  {
    code: 'VIT',
    name: 'Vitality',
    description: 'Health, energy and recovery',
    examples: 'Sleep routine, walking, recovery, nutrition-related healthy actions',
  },
  {
    code: 'INT',
    name: 'Intelligence',
    description: 'Learning and knowledge',
    examples: 'Technical study, reading, courses',
  },
  {
    code: 'DIS',
    name: 'Discipline',
    description: 'Consistency and self-control',
    examples: 'Completing planned commitments, routine consistency',
  },
  {
    code: 'CRT',
    name: 'Creativity',
    description: 'Creative thinking and expression',
    examples: 'Writing, music, design, creating content',
  },
  {
    code: 'SOC',
    name: 'Social',
    description: 'Communication and relationships',
    examples: 'Meaningful conversations, social activities, communication practice',
  },
  {
    code: 'WIS',
    name: 'Wisdom',
    description: 'Reflection and sound judgement',
    examples: 'Journaling, reflection, deliberate decision-making',
  },
] as const;

export const ATTRIBUTE_PROGRESSION_CONFIG = {
  primaryMultiplier: 1.0,
  secondaryMultiplier: 0.5,
  baseXpPerAttributeLevel: 50,
  stepXpPerAttributeLevel: 15,
} as const;

export interface DefaultCategorySeed {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategorySeed[] = [
  { id: 'cat-physical', name: 'Physical', color: '#38bdf8', sortOrder: 1 },
  { id: 'cat-mind', name: 'Mind', color: '#a78bfa', sortOrder: 2 },
  { id: 'cat-learning', name: 'Learning', color: '#60a5fa', sortOrder: 3 },
  { id: 'cat-routine', name: 'Routine', color: '#34d399', sortOrder: 4 },
  { id: 'cat-social', name: 'Social', color: '#f472b6', sortOrder: 5 },
  { id: 'cat-detox', name: 'Detox', color: '#fbbf24', sortOrder: 6 },
  { id: 'cat-finance', name: 'Finance', color: '#2dd4bf', sortOrder: 7 },
] as const;

export function getXpToAdvanceFromLevel(level: number): number {
  if (level < 1) return 100;
  if (level >= MAX_CHARACTER_LEVEL) return 0;
  return 100 + 25 * (level - 1);
}

export function getAttributeXpToAdvanceFromLevel(level: number): number {
  if (level < 1) return ATTRIBUTE_PROGRESSION_CONFIG.baseXpPerAttributeLevel;
  return (
    ATTRIBUTE_PROGRESSION_CONFIG.baseXpPerAttributeLevel +
    ATTRIBUTE_PROGRESSION_CONFIG.stepXpPerAttributeLevel * (level - 1)
  );
}
