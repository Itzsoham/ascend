import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Flame, Shield, TrendingUp } from 'lucide-react';

import type { AscendSnapshot } from '@/data/repositories/ascendClient';
import { addCalendarDays, formatDayKeyCompact } from '@/domain/dates/ascendDates';
import { deriveLevelProgress } from '@/domain/progression/progression';
import type { AttributeTransactionRecord } from '@/domain/types';
import { Badge } from '@/components/ui/badge';
import { Progress, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives';

type StatsRange = '7d' | '30d' | '90d' | 'all';

interface ProgressPageProps {
  snapshot: AscendSnapshot;
}

export function ProgressPage({ snapshot }: ProgressPageProps) {
  const [range, setRange] = useState<StatsRange>('30d');
  const { currentDayKey, levelProgress, streaks, attributeProgress } = snapshot;

  const rangeStartDay = useMemo(() => {
    if (range === '7d') return addCalendarDays(currentDayKey, -6);
    if (range === '30d') return addCalendarDays(currentDayKey, -29);
    if (range === '90d') return addCalendarDays(currentDayKey, -89);
    const earliestDay = [
      snapshot.profile?.journeyStartDate ?? currentDayKey,
      ...snapshot.dailyRecords.map((r) => r.dayKey),
    ].sort()[0];
    return earliestDay ?? currentDayKey;
  }, [range, currentDayKey, snapshot.profile?.journeyStartDate, snapshot.dailyRecords]);

  const rangeStats = useMemo(() => {
    const validHabitsInRange = snapshot.habitCompletions.filter(
      (c) =>
        c.status === 'valid' &&
        c.ascensionDayKey >= rangeStartDay &&
        c.ascensionDayKey <= currentDayKey
    );
    const validQuestsInRange = snapshot.questCompletions.filter(
      (c) =>
        c.status === 'valid' &&
        c.ascensionDayKey >= rangeStartDay &&
        c.ascensionDayKey <= currentDayKey
    );

    const xpBeforeRange = snapshot.xpTransactions
      .filter((tx) => tx.ascensionDayKey < rangeStartDay)
      .reduce((sum, tx) => sum + tx.amount, 0);

    const xpInRange = snapshot.xpTransactions
      .filter((tx) => tx.ascensionDayKey >= rangeStartDay && tx.ascensionDayKey <= currentDayKey)
      .reduce((sum, tx) => sum + tx.amount, 0);

    const startLevel = deriveLevelProgress(xpBeforeRange).level;
    const endLevel = deriveLevelProgress(xpBeforeRange + xpInRange).level;
    const levelsGained = Math.max(0, endLevel - startLevel);

    return {
      habitCount: validHabitsInRange.length,
      questCount: validQuestsInRange.length,
      xpInRange,
      levelsGained,
      validHabitsInRange,
      validQuestsInRange,
    };
  }, [
    snapshot.habitCompletions,
    snapshot.questCompletions,
    snapshot.xpTransactions,
    rangeStartDay,
    currentDayKey,
  ]);

  const xpOverTimeData = useMemo(() => {
    const xpByDay = new Map<string, number>();
    for (const tx of snapshot.xpTransactions) {
      if (tx.ascensionDayKey >= rangeStartDay && tx.ascensionDayKey <= currentDayKey) {
        xpByDay.set(tx.ascensionDayKey, (xpByDay.get(tx.ascensionDayKey) ?? 0) + tx.amount);
      }
    }

    const days: Array<{ dayKey: string; label: string; xp: number }> = [];
    let cursor = rangeStartDay;
    // Cap rendered all-time daily bars if huge while preserving accurate totals
    const maxDailyPoints = 120;
    const totalDaySpan =
      snapshot.dailyRecords.length > 0 && range === 'all'
        ? Math.max(1, snapshot.dailyRecords.length)
        : 90;

    if (range === 'all' && totalDaySpan > maxDailyPoints) {
      // Group by month when all-time span exceeds 120 days
      const xpByMonth = new Map<string, number>();
      for (const [dk, val] of xpByDay.entries()) {
        const mk = dk.slice(0, 7);
        xpByMonth.set(mk, (xpByMonth.get(mk) ?? 0) + val);
      }
      return Array.from(xpByMonth.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([mk, xp]) => ({ dayKey: mk, label: mk, xp }));
    }

    let safety = 0;
    while (cursor <= currentDayKey && safety < 180) {
      days.push({
        dayKey: cursor,
        label: formatDayKeyCompact(cursor),
        xp: Math.max(0, xpByDay.get(cursor) ?? 0),
      });
      cursor = addCalendarDays(cursor, 1);
      safety++;
    }
    return days;
  }, [snapshot.xpTransactions, snapshot.dailyRecords.length, rangeStartDay, currentDayKey, range]);

  const categoryActivityData = useMemo(() => {
    const categoriesById = new Map(snapshot.categories.map((c) => [c.id, c]));
    const buckets = new Map<string, { name: string; completions: number; xp: number }>();

    for (const c of rangeStats.validHabitsInRange) {
      const cat = categoriesById.get(c.categoryIdSnapshot);
      const key = cat?.id ?? 'other';
      const cur = buckets.get(key) ?? {
        name: cat?.name ?? 'Other',
        completions: 0,
        xp: 0,
      };
      cur.completions += 1;
      cur.xp += c.xpAwardedSnapshot;
      buckets.set(key, cur);
    }

    for (const c of rangeStats.validQuestsInRange) {
      const cat = categoriesById.get(c.categoryIdSnapshot);
      const key = cat?.id ?? 'other';
      const cur = buckets.get(key) ?? {
        name: cat?.name ?? 'Other',
        completions: 0,
        xp: 0,
      };
      cur.completions += 1;
      cur.xp += c.xpAwardedSnapshot;
      buckets.set(key, cur);
    }

    return Array.from(buckets.values()).sort((a, b) => b.completions - a.completions);
  }, [snapshot.categories, rangeStats.validHabitsInRange, rangeStats.validQuestsInRange]);

  // 182-day (26-week) GitHub-style Consistency Heatmap
  const heatmapWeeks = useMemo(() => {
    const dailyByDay = new Map(snapshot.dailyRecords.map((r) => [r.dayKey, r]));
    const totalDays = 182;
    const start = addCalendarDays(currentDayKey, -(totalDays - 1));
    const days: Array<{
      dayKey: string;
      qualifies: boolean;
      isRest: boolean;
      xp: number;
      count: number;
    }> = [];

    for (let i = 0; i < totalDays; i++) {
      const dk = addCalendarDays(start, i);
      const rec = dailyByDay.get(dk);
      days.push({
        dayKey: dk,
        qualifies: Boolean(rec?.qualifiesForStreak),
        isRest: Boolean(rec?.isRestDay),
        xp: rec?.xpEarned ?? 0,
        count: (rec?.completedHabitCount ?? 0) + (rec?.completedQuestCount ?? 0),
      });
    }

    const weeks: Array<typeof days> = [];
    for (let w = 0; w < days.length; w += 7) {
      weeks.push(days.slice(w, w + 7));
    }
    return weeks;
  }, [snapshot.dailyRecords, currentDayKey]);

  const recentAttrContributors = useMemo(() => {
    const map = new Map<string, AttributeTransactionRecord[]>();
    const sorted = snapshot.attributeTransactions
      .slice()
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
    for (const tx of sorted) {
      const list = map.get(tx.attributeCode) ?? [];
      if (list.length < 3) {
        list.push(tx);
        map.set(tx.attributeCode, list);
      }
    }
    return map;
  }, [snapshot.attributeTransactions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
            Progress &amp; Attributes
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Verified character progression, consistency heatmap, and category trends from your
            stored ledger.
          </p>
        </div>

        <Tabs value={range} onValueChange={(v) => setRange(v as StatsRange)}>
          <TabsList>
            <TabsTrigger value="7d">7 Days</TabsTrigger>
            <TabsTrigger value="30d">30 Days</TabsTrigger>
            <TabsTrigger value="90d">90 Days</TabsTrigger>
            <TabsTrigger value="all">All Time</TabsTrigger>
          </TabsList>
          <TabsContent value={range} className="hidden" />
        </Tabs>
      </div>

      {/* Headline Metrics */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="ascend-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)]">Level &amp; Rank</div>
          <div className="font-mono-tabular text-2xl font-bold text-[var(--text-primary)]">
            LVL {levelProgress.level} · {levelProgress.rank}
          </div>
          <div className="text-xs text-[var(--text-secondary)] font-mono-tabular">
            {levelProgress.totalXp} Total XP (+{rangeStats.levelsGained} lvl in range)
          </div>
        </div>

        <div className="ascend-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)]">Streaks</div>
          <div className="font-mono-tabular text-2xl font-bold text-[var(--text-primary)] flex items-center gap-1.5">
            <Flame className="h-5 w-5 text-[var(--accent-primary)]" aria-hidden="true" />
            {streaks.currentStreak}d
          </div>
          <div className="text-xs text-[var(--text-secondary)] font-mono-tabular">
            Longest: {streaks.longestStreak}d · {streaks.totalQualifyingDays} qualifying days
          </div>
        </div>

        <div className="ascend-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)]">Habit Occurrences ({range})</div>
          <div className="font-mono-tabular text-2xl font-bold text-[var(--text-primary)]">
            {rangeStats.habitCount}
          </div>
          <div className="text-xs text-[var(--text-secondary)] font-mono-tabular">
            Valid completions since {rangeStartDay}
          </div>
        </div>

        <div className="ascend-panel p-4 space-y-1">
          <div className="text-xs text-[var(--text-muted)]">Quests Completed ({range})</div>
          <div className="font-mono-tabular text-2xl font-bold text-[var(--text-primary)]">
            {rangeStats.questCount}
          </div>
          <div className="text-xs text-[var(--text-secondary)] font-mono-tabular">
            {rangeStats.xpInRange} net XP earned in range
          </div>
        </div>
      </div>

      {/* Consistency Heatmap */}
      <section className="ascend-panel p-5 space-y-3" aria-labelledby="heatmap-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="heatmap-heading" className="text-base font-semibold text-[var(--text-primary)]">
              Consistency Heatmap (Last 26 Weeks)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Reflects actual recorded qualifying days and planned rest days only.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-[var(--surface-subtle)] border border-[var(--border-subtle)]" />
              None
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-[var(--status-rest)]" />
              Rest
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-[var(--status-success)]" />
              Qualified
            </span>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div
            className="inline-flex gap-1"
            role="img"
            aria-label="26-week qualifying activity heatmap"
          >
            {heatmapWeeks.map((week, wi) => (
              <div key={wi} className="flex flex-col gap-1">
                {week.map((day) => {
                  const intensityClass = day.qualifies
                    ? day.xp >= 60
                      ? 'bg-[var(--status-success)] border-[var(--status-success)]'
                      : 'bg-[var(--status-success-bg)] border-[var(--status-success)]'
                    : day.isRest
                      ? 'bg-[var(--status-rest-bg)] border-[var(--status-rest)]'
                      : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)]';

                  return (
                    <div
                      key={day.dayKey}
                      title={`${day.dayKey}: ${
                        day.qualifies
                          ? `${day.count} completions, ${day.xp} XP`
                          : day.isRest
                            ? 'Planned rest day'
                            : 'No qualifying activity'
                      }`}
                      className={`h-3.5 w-3.5 rounded-[3px] border ${intensityClass}`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recharts Visualizations */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="ascend-panel p-5 space-y-3" aria-labelledby="chart-xp-heading">
          <div className="flex items-center justify-between">
            <h2
              id="chart-xp-heading"
              className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2"
            >
              <TrendingUp className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
              XP Over Time
            </h2>
            <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
              {rangeStats.xpInRange} XP total
            </span>
          </div>

          {xpOverTimeData.every((d) => d.xp === 0) ? (
            <p className="text-sm text-[var(--text-secondary)] py-10 text-center">
              No XP recorded in this date range yet.
            </p>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={xpOverTimeData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,179,214,0.16)" />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                    tickLine={false}
                    width={36}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--surface-panel)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: '6px',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="xp"
                    name="XP Earned"
                    fill="var(--accent-primary)"
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="ascend-panel p-5 space-y-3" aria-labelledby="chart-cat-heading">
          <div className="flex items-center justify-between">
            <h2
              id="chart-cat-heading"
              className="text-base font-semibold text-[var(--text-primary)]"
            >
              Activity by Category
            </h2>
            <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
              {rangeStats.habitCount + rangeStats.questCount} total
            </span>
          </div>

          {categoryActivityData.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] py-10 text-center">
              No completed activities in this date range yet.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryActivityData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,179,214,0.16)" />
                    <XAxis
                      type="number"
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      allowDecimals={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={86}
                      tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--surface-panel)',
                        border: '1px solid var(--border-strong)',
                        borderRadius: '6px',
                        color: 'var(--text-primary)',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="completions"
                      name="Completions"
                      fill="var(--status-success)"
                      radius={[0, 3, 3, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ul className="grid grid-cols-2 gap-2 text-xs">
                {categoryActivityData.map((row) => (
                  <li
                    key={row.name}
                    className="flex items-center justify-between rounded border border-[var(--border-subtle)] px-2.5 py-1.5"
                  >
                    <span className="text-[var(--text-primary)] font-medium">{row.name}</span>
                    <span className="font-mono-tabular text-[var(--text-secondary)]">
                      {row.completions} · {row.xp} XP
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* 7 Character Attributes */}
      <section className="space-y-3" aria-labelledby="attrs-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="attrs-heading"
            className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2"
          >
            <Shield className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            Character Attributes (7 Core Pillars)
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Game-style indicators derived from recorded primary &amp; secondary activity points.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {attributeProgress.map((attr) => {
            const recent = recentAttrContributors.get(attr.code) ?? [];
            return (
              <article key={attr.code} className="ascend-panel p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="accent">{attr.code}</Badge>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {attr.name}
                      </h3>
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">{attr.description}</p>
                  </div>
                  <div className="text-right font-mono-tabular">
                    <div className="text-sm font-bold text-[var(--text-primary)]">
                      LVL {attr.level}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {attr.totalPoints} pts
                    </div>
                  </div>
                </div>

                <Progress
                  value={attr.progressPercent}
                  aria-label={`${attr.name} progress to next level`}
                />
                <div className="text-[11px] font-mono-tabular text-[var(--text-muted)]">
                  {attr.pointsIntoLevel} / {attr.pointsForNextLevel} pts to Level {attr.level + 1}
                </div>

                {recent.length > 0 && (
                  <ul className="space-y-1 pt-1 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                    {recent.map((tx) => (
                      <li key={tx.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">{tx.reason}</span>
                        <span className="font-mono-tabular shrink-0">
                          {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Consolidated Character Profile Summary (Section 31) */}
      <section
        className="ascend-panel p-5 space-y-4"
        aria-labelledby="profile-consolidated-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="profile-consolidated-heading"
            className="text-base font-semibold text-[var(--text-primary)]"
          >
            Character Profile Overview
          </h2>
          {snapshot.profile?.avatarAccent && (
            <span
              className="inline-block h-3.5 w-3.5 rounded-full border border-[var(--border-strong)]"
              style={{ backgroundColor: snapshot.profile.avatarAccent }}
              aria-hidden="true"
            />
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="ascend-panel-elevated p-3 space-y-1">
            <div className="text-[var(--text-muted)]">Active Skills</div>
            <div className="font-mono-tabular text-base font-bold text-[var(--text-primary)]">
              {(snapshot.skills ?? []).filter((s) => s.status === 'active').length} active /{' '}
              {(snapshot.skills ?? []).length} total
            </div>
          </div>
          <div className="ascend-panel-elevated p-3 space-y-1">
            <div className="text-[var(--text-muted)]">Dungeons Cleared</div>
            <div className="font-mono-tabular text-base font-bold text-[var(--text-primary)]">
              {(snapshot.dungeonInstances ?? []).filter((d) => d.status === 'completed').length}{' '}
              cleared
            </div>
          </div>
          <div className="ascend-panel-elevated p-3 space-y-1">
            <div className="text-[var(--text-muted)]">Achievements</div>
            <div className="font-mono-tabular text-base font-bold text-[var(--text-primary)]">
              {(snapshot.achievementUnlocks ?? []).filter((u) => u.status === 'unlocked').length} /{' '}
              {(snapshot.achievements ?? []).length}
            </div>
          </div>
          <div className="ascend-panel-elevated p-3 space-y-1">
            <div className="text-[var(--text-muted)]">Rewards Redeemed</div>
            <div className="font-mono-tabular text-base font-bold text-[var(--text-primary)]">
              {(snapshot.rewards ?? []).filter((r) => r.status === 'redeemed').length} /{' '}
              {(snapshot.rewards ?? []).length}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
