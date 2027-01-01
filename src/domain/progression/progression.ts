import type {
  AttributeCode,
  AttributeProgressState,
  AttributeTransactionRecord,
  Difficulty,
  LevelProgressState,
  RankTier,
  XpTransactionRecord,
} from '../types';
import {
  ATTRIBUTE_DEFINITIONS,
  ATTRIBUTE_PROGRESSION_CONFIG,
  DIFFICULTY_BASE_XP,
  MAX_CHARACTER_LEVEL,
  RANK_RANGES,
  getAttributeXpToAdvanceFromLevel,
  getXpToAdvanceFromLevel,
} from './progressionConfig';

export function getDefaultXpForDifficulty(difficulty: Difficulty): number {
  return DIFFICULTY_BASE_XP[difficulty];
}

export function getRankForLevel(level: number): RankTier {
  const clamped = Math.max(1, Math.min(MAX_CHARACTER_LEVEL, Math.floor(level)));
  for (const range of RANK_RANGES) {
    if (clamped >= range.minLevel && clamped <= range.maxLevel) {
      return range.rank;
    }
  }
  return 'Monarch';
}

/**
 * Cumulative XP threshold required to reach `targetLevel` (1..100).
 * Level 1 begins at 0 total XP.
 */
export function getCumulativeXpForLevel(targetLevel: number): number {
  const clamped = Math.max(1, Math.min(MAX_CHARACTER_LEVEL, Math.floor(targetLevel)));
  let total = 0;
  for (let lvl = 1; lvl < clamped; lvl++) {
    total += getXpToAdvanceFromLevel(lvl);
  }
  return total;
}

/**
 * Derives character level, rank tier, and XP progress toward the next level
 * from total ledger XP using the centralized 100 + 25 * (L - 1) curve capped at Level 100.
 */
export function deriveLevelProgress(totalXp: number): LevelProgressState {
  const effectiveXp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let floorXp = 0;

  while (level < MAX_CHARACTER_LEVEL) {
    const needed = getXpToAdvanceFromLevel(level);
    if (effectiveXp >= floorXp + needed) {
      floorXp += needed;
      level++;
    } else {
      break;
    }
  }

  const isMaxLevel = level >= MAX_CHARACTER_LEVEL;
  const xpRequiredForNextLevel = isMaxLevel ? null : getXpToAdvanceFromLevel(level);
  const xpIntoCurrentLevel = effectiveXp - floorXp;
  const nextLevelThresholdXp =
    xpRequiredForNextLevel !== null ? floorXp + xpRequiredForNextLevel : null;
  const progressPercent =
    isMaxLevel || !xpRequiredForNextLevel
      ? 100
      : Math.min(100, Math.max(0, Math.round((xpIntoCurrentLevel / xpRequiredForNextLevel) * 100)));

  return {
    totalXp,
    effectiveXp,
    level,
    rank: getRankForLevel(level),
    isMaxLevel,
    xpIntoCurrentLevel,
    xpRequiredForNextLevel,
    progressPercent,
    currentLevelFloorXp: floorXp,
    nextLevelThresholdXp,
  };
}

export function computeTotalXpFromLedger(transactions: readonly XpTransactionRecord[]): number {
  return transactions.reduce((sum, tx) => sum + tx.amount, 0);
}

/**
 * Allocates primary (100%) and optional secondary (50%) attribute points from an activity's XP.
 */
export function computeAttributePointsAllocation(
  baseXp: number,
  primaryAttributeCode: AttributeCode,
  secondaryAttributeCode?: AttributeCode | null
): Array<{ code: AttributeCode; amount: number }> {
  if (baseXp <= 0) return [];
  const primaryAmount = Math.max(
    1,
    Math.round(baseXp * ATTRIBUTE_PROGRESSION_CONFIG.primaryMultiplier)
  );
  const allocations: Array<{ code: AttributeCode; amount: number }> = [
    { code: primaryAttributeCode, amount: primaryAmount },
  ];

  if (secondaryAttributeCode && secondaryAttributeCode !== primaryAttributeCode) {
    const secondaryAmount = Math.max(
      1,
      Math.round(baseXp * ATTRIBUTE_PROGRESSION_CONFIG.secondaryMultiplier)
    );
    allocations.push({ code: secondaryAttributeCode, amount: secondaryAmount });
  }
  return allocations;
}

export function deriveAttributeProgress(
  code: AttributeCode,
  transactions: readonly AttributeTransactionRecord[]
): AttributeProgressState {
  const def = ATTRIBUTE_DEFINITIONS.find((a) => a.code === code) ?? ATTRIBUTE_DEFINITIONS[0];
  const rawPoints = transactions
    .filter((tx) => tx.attributeCode === code)
    .reduce((sum, tx) => sum + tx.amount, 0);
  const totalPoints = Math.max(0, rawPoints);

  let level = 1;
  let remaining = totalPoints;
  let needed = getAttributeXpToAdvanceFromLevel(level);

  while (remaining >= needed && level < MAX_CHARACTER_LEVEL) {
    remaining -= needed;
    level++;
    needed = getAttributeXpToAdvanceFromLevel(level);
  }

  const progressPercent =
    level >= MAX_CHARACTER_LEVEL
      ? 100
      : Math.min(100, Math.max(0, Math.round((remaining / needed) * 100)));

  return {
    code: def.code,
    name: def.name,
    description: def.description,
    totalPoints,
    level,
    pointsIntoLevel: remaining,
    pointsForNextLevel: needed,
    progressPercent,
  };
}

export function deriveAllAttributesProgress(
  transactions: readonly AttributeTransactionRecord[]
): AttributeProgressState[] {
  return ATTRIBUTE_DEFINITIONS.map((def) => deriveAttributeProgress(def.code, transactions));
}
