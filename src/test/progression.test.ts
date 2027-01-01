import { describe, expect, it } from 'vitest';

import {
  computeAttributePointsAllocation,
  computeTotalXpFromLedger,
  deriveAttributeProgress,
  deriveLevelProgress,
  getCumulativeXpForLevel,
  getDefaultXpForDifficulty,
  getRankForLevel,
} from '@/domain/progression/progression';
import {
  MAX_CHARACTER_LEVEL,
  getXpToAdvanceFromLevel,
} from '@/domain/progression/progressionConfig';
import type { AttributeTransactionRecord, XpTransactionRecord } from '@/domain/types';

describe('Progression XP, Level Curve, Ranks, and Reversals', () => {
  it('computes default difficulty XP rewards from central config', () => {
    expect(getDefaultXpForDifficulty('easy')).toBe(10);
    expect(getDefaultXpForDifficulty('normal')).toBe(20);
    expect(getDefaultXpForDifficulty('challenging')).toBe(35);
    expect(getDefaultXpForDifficulty('hard')).toBe(50);
  });

  it('implements cumulative XP formula 100 + 25 * (L - 1) and level transitions', () => {
    expect(getXpToAdvanceFromLevel(1)).toBe(100);
    expect(getXpToAdvanceFromLevel(2)).toBe(125);
    expect(getXpToAdvanceFromLevel(3)).toBe(150);

    expect(getCumulativeXpForLevel(1)).toBe(0);
    expect(getCumulativeXpForLevel(2)).toBe(100);
    expect(getCumulativeXpForLevel(3)).toBe(225);

    const lvl1 = deriveLevelProgress(99);
    expect(lvl1.level).toBe(1);
    expect(lvl1.xpIntoCurrentLevel).toBe(99);
    expect(lvl1.xpRequiredForNextLevel).toBe(100);

    const lvl2 = deriveLevelProgress(100);
    expect(lvl2.level).toBe(2);
    expect(lvl2.xpIntoCurrentLevel).toBe(0);
    expect(lvl2.xpRequiredForNextLevel).toBe(125);
  });

  it('maps ranks accurately across all level tiers', () => {
    expect(getRankForLevel(1)).toBe('E');
    expect(getRankForLevel(10)).toBe('E');
    expect(getRankForLevel(11)).toBe('D');
    expect(getRankForLevel(20)).toBe('D');
    expect(getRankForLevel(21)).toBe('C');
    expect(getRankForLevel(30)).toBe('C');
    expect(getRankForLevel(31)).toBe('B');
    expect(getRankForLevel(40)).toBe('B');
    expect(getRankForLevel(41)).toBe('A');
    expect(getRankForLevel(50)).toBe('A');
    expect(getRankForLevel(51)).toBe('S');
    expect(getRankForLevel(75)).toBe('S');
    expect(getRankForLevel(76)).toBe('Monarch');
    expect(getRankForLevel(100)).toBe('Monarch');
  });

  it('caps character level at 100 while continuing to track total XP', () => {
    const capXp = getCumulativeXpForLevel(MAX_CHARACTER_LEVEL);
    const overCap = deriveLevelProgress(capXp + 5000);

    expect(overCap.level).toBe(100);
    expect(overCap.rank).toBe('Monarch');
    expect(overCap.isMaxLevel).toBe(true);
    expect(overCap.xpRequiredForNextLevel).toBeNull();
    expect(overCap.nextLevelThresholdXp).toBeNull();
    expect(overCap.totalXp).toBe(capXp + 5000);
    expect(overCap.progressPercent).toBe(100);
  });

  it('recalculates total XP and drops level/rank cleanly after a ledger reversal', () => {
    const txs: XpTransactionRecord[] = [
      {
        id: 'tx-1',
        amount: 110,
        reason: 'Quest A',
        sourceType: 'quest_completion',
        sourceId: 'c1',
        occurredAt: '2027-01-01T10:00:00.000Z',
        exactTimeKnown: true,
        recordedAt: '2027-01-01T10:00:00.000Z',
        ascensionDayKey: '2027-01-01',
        reversalOfTransactionId: null,
        isReversal: false,
      },
      {
        id: 'tx-2',
        amount: -110,
        reason: 'Reversal of Quest A',
        sourceType: 'reversal',
        sourceId: 'c1',
        occurredAt: '2027-01-01T11:00:00.000Z',
        exactTimeKnown: true,
        recordedAt: '2027-01-01T11:00:00.000Z',
        ascensionDayKey: '2027-01-01',
        reversalOfTransactionId: 'tx-1',
        isReversal: true,
      },
    ];

    const beforeReversal = deriveLevelProgress(computeTotalXpFromLedger([txs[0]]));
    expect(beforeReversal.level).toBe(2);

    const afterReversal = deriveLevelProgress(computeTotalXpFromLedger(txs));
    expect(afterReversal.totalXp).toBe(0);
    expect(afterReversal.level).toBe(1);
    expect(afterReversal.rank).toBe('E');
  });

  it('allocates and reverses primary and secondary attribute points cleanly', () => {
    const alloc = computeAttributePointsAllocation(35, 'INT', 'DIS');
    expect(alloc).toEqual([
      { code: 'INT', amount: 35 },
      { code: 'DIS', amount: 18 },
    ]);

    const attrTxs: AttributeTransactionRecord[] = [
      {
        id: 'a1',
        attributeCode: 'INT',
        amount: 60,
        reason: 'Study',
        sourceType: 'habit_completion',
        sourceId: 'h1',
        xpTransactionId: 'tx1',
        occurredAt: '2027-01-01T10:00:00Z',
        exactTimeKnown: true,
        recordedAt: '2027-01-01T10:00:00Z',
        ascensionDayKey: '2027-01-01',
        reversalOfTransactionId: null,
        isReversal: false,
      },
      {
        id: 'a2',
        attributeCode: 'INT',
        amount: -20,
        reason: 'Reversal',
        sourceType: 'reversal',
        sourceId: 'h1',
        xpTransactionId: 'tx2',
        occurredAt: '2027-01-01T11:00:00Z',
        exactTimeKnown: true,
        recordedAt: '2027-01-01T11:00:00Z',
        ascensionDayKey: '2027-01-01',
        reversalOfTransactionId: 'a1',
        isReversal: true,
      },
    ];

    const intState = deriveAttributeProgress('INT', attrTxs);
    expect(intState.totalPoints).toBe(40);
    expect(intState.level).toBe(1);
  });
});
