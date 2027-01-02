import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarRange, CheckCircle2, ChevronLeft, ChevronRight, NotebookPen } from 'lucide-react';
import { toast } from 'sonner';

import { ascendClient, type AscendSnapshot } from '@/data/repositories/ascendClient';
import {
  addCalendarDays,
  formatDayKeyCompact,
  getWeekDateKeysMonToSun,
  getWeekKeyMonStart,
} from '@/domain/dates/ascendDates';
import type { AttributeCode, WeeklyReviewMode } from '@/domain/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label, Select, Textarea } from '@/components/ui/form-controls';
import { DailyReviewDialog } from './DailyReviewDialog';

interface ReviewsPageProps {
  snapshot: AscendSnapshot;
}

export function ReviewsPage({ snapshot }: ReviewsPageProps) {
  const currentWeekStart = useMemo(
    () => getWeekKeyMonStart(snapshot.currentDayKey),
    [snapshot.currentDayKey]
  );
  const [selectedWeekStart, setSelectedWeekStart] = useState(currentWeekStart);
  const [dailyReviewOpen, setDailyReviewOpen] = useState(false);

  const weeklyReviews = useMemo(() => snapshot.weeklyReviews ?? [], [snapshot.weeklyReviews]);
  const existingReview = useMemo(
    () => weeklyReviews.find((w) => w.weekStartDayKey === selectedWeekStart) ?? null,
    [weeklyReviews, selectedWeekStart]
  );

  const defaultMode: WeeklyReviewMode = snapshot.profile?.weeklyReviewMode ?? 'both';
  const [mode, setMode] = useState<WeeklyReviewMode>(existingReview?.mode ?? defaultMode);
  const [wentWell, setWentWell] = useState(existingReview?.wentWell ?? '');
  const [progressOverlooked, setProgressOverlooked] = useState(
    existingReview?.progressOverlooked ?? ''
  );
  const [learned, setLearned] = useState(existingReview?.learned ?? '');
  const [difficulties, setDifficulties] = useState(existingReview?.difficulties ?? '');
  const [needsAttention, setNeedsAttention] = useState(existingReview?.needsAttention ?? '');
  const [nextWeekFocus, setNextWeekFocus] = useState(existingReview?.nextWeekFocus ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMode(existingReview?.mode ?? defaultMode);
    setWentWell(existingReview?.wentWell ?? '');
    setProgressOverlooked(existingReview?.progressOverlooked ?? '');
    setLearned(existingReview?.learned ?? '');
    setDifficulties(existingReview?.difficulties ?? '');
    setNeedsAttention(existingReview?.needsAttention ?? '');
    setNextWeekFocus(existingReview?.nextWeekFocus ?? '');
  }, [selectedWeekStart, existingReview, defaultMode]);

  const weekEnd = useMemo(() => addCalendarDays(selectedWeekStart, 6), [selectedWeekStart]);

  const liveStats = useMemo(() => {
    if (existingReview && selectedWeekStart !== currentWeekStart) {
      return existingReview.calculatedSnapshot;
    }

    const weekDays = getWeekDateKeysMonToSun(selectedWeekStart);
    const weekSet = new Set(weekDays);
    const catNameById = new Map(snapshot.categories.map((c) => [c.id, c.name]));

    const validHabits = snapshot.habitCompletions.filter(
      (c) => c.status === 'valid' && weekSet.has(c.ascensionDayKey)
    );
    const validQuests = snapshot.questCompletions.filter(
      (c) => c.status === 'valid' && weekSet.has(c.ascensionDayKey)
    );

    const domainMap = new Map<string, number>();
    for (const c of validHabits) {
      const n = catNameById.get(c.categoryIdSnapshot) ?? 'General';
      domainMap.set(n, (domainMap.get(n) ?? 0) + 1);
    }
    for (const q of validQuests) {
      const n = catNameById.get(q.categoryIdSnapshot) ?? 'General';
      domainMap.set(n, (domainMap.get(n) ?? 0) + 1);
    }

    const attrMap = new Map<AttributeCode, number>();
    for (const tx of snapshot.attributeTransactions) {
      if (weekSet.has(tx.ascensionDayKey)) {
        attrMap.set(tx.attributeCode, (attrMap.get(tx.attributeCode) ?? 0) + tx.amount);
      }
    }

    const xpEarned = snapshot.xpTransactions
      .filter((t) => weekSet.has(t.ascensionDayKey))
      .reduce((s, t) => s + t.amount, 0);

    const dailyInWeek = snapshot.dailyRecords.filter((d) => weekSet.has(d.dayKey));
    const activeDays = dailyInWeek.filter(
      (d) => d.completedHabitCount > 0 || d.completedQuestCount > 0
    ).length;
    const qualifyingDays = dailyInWeek.filter((d) => d.qualifiesForStreak).length;

    const skillsAdvanced = (snapshot.skillStages ?? []).filter(
      (s) =>
        s.completedAt &&
        s.completedAt.slice(0, 10) >= selectedWeekStart &&
        s.completedAt.slice(0, 10) <= weekEnd
    ).length;
    const dungeonsProgressed = (snapshot.dungeonCheckpoints ?? []).filter(
      (c) =>
        c.completedAt &&
        c.completedAt.slice(0, 10) >= selectedWeekStart &&
        c.completedAt.slice(0, 10) <= weekEnd
    ).length;

    return {
      completedHabits: validHabits.length,
      completedQuests: validQuests.length,
      activeDays,
      qualifyingDays,
      xpEarned,
      currentStreak: snapshot.streaks.currentStreak,
      longestStreak: snapshot.streaks.longestStreak,
      byDomain: Array.from(domainMap.entries())
        .map(([categoryName, count]) => ({ categoryName, count }))
        .sort((a, b) => b.count - a.count),
      byAttribute: Array.from(attrMap.entries())
        .map(([code, points]) => ({ code, points }))
        .filter((a) => a.points !== 0)
        .sort((a, b) => b.points - a.points),
      skillsAdvanced,
      dungeonsProgressed,
    };
  }, [
    existingReview,
    selectedWeekStart,
    currentWeekStart,
    weekEnd,
    snapshot.categories,
    snapshot.habitCompletions,
    snapshot.questCompletions,
    snapshot.attributeTransactions,
    snapshot.xpTransactions,
    snapshot.dailyRecords,
    snapshot.streaks,
    snapshot.skillStages,
    snapshot.dungeonCheckpoints,
  ]);

  const handleSaveWeekly = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await ascendClient.saveWeeklyReview({
        weekStartDayKey: selectedWeekStart,
        mode,
        wentWell,
        progressOverlooked,
        learned,
        difficulties,
        needsAttention,
        nextWeekFocus,
        status: 'completed',
        expectedVersion: existingReview?.version,
      });
      toast.success('Weekly character review saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save weekly review.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
            Reviews &amp; Weekly Reflection
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            See real weekly momentum alongside quiet space to reflect — rest and relationships are
            part of healthy progress.
          </p>
        </div>

        <Button variant="secondary" onClick={() => setDailyReviewOpen(true)}>
          <NotebookPen className="h-4 w-4" aria-hidden="true" />
          Today&apos;s Daily Review ({formatDayKeyCompact(snapshot.currentDayKey)})
        </Button>
      </div>

      {/* Week Selector */}
      <div className="ascend-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="icon"
            aria-label="Previous week"
            onClick={() => setSelectedWeekStart((w) => addCalendarDays(w, -7))}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <div className="flex items-center gap-2 px-2">
            <CalendarRange className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <span className="font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
              {selectedWeekStart} → {weekEnd}
            </span>
          </div>
          <Button
            variant="secondary"
            size="icon"
            aria-label="Next week"
            disabled={selectedWeekStart >= currentWeekStart}
            onClick={() => setSelectedWeekStart((w) => addCalendarDays(w, 7))}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Label htmlFor="weekly-review-mode" className="text-xs text-[var(--text-secondary)]">
            View Mode
          </Label>
          <Select
            id="weekly-review-mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as WeeklyReviewMode)}
            className="w-44 min-h-9 h-9 text-xs"
          >
            <option value="both">Insights + Reflection</option>
            <option value="automatic">Automatic Insights Only</option>
            <option value="manual">Manual Reflection Only</option>
          </Select>
        </div>
      </div>

      {/* Automatic Insights */}
      {(mode === 'automatic' || mode === 'both') && (
        <section className="ascend-panel p-5 space-y-4" aria-labelledby="weekly-insights-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="weekly-insights-heading"
              className="text-base font-semibold text-[var(--text-primary)]"
            >
              Calculated Weekly Summary
            </h2>
            {existingReview?.status === 'completed' && (
              <Badge variant="success">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Saved {existingReview.updatedAt.slice(0, 10)}
              </Badge>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="ascend-panel-elevated p-3 space-y-0.5">
              <div className="text-xs text-[var(--text-muted)]">Habits &amp; Quests</div>
              <div className="font-mono-tabular text-lg font-bold text-[var(--text-primary)]">
                {liveStats.completedHabits}h · {liveStats.completedQuests}q
              </div>
            </div>
            <div className="ascend-panel-elevated p-3 space-y-0.5">
              <div className="text-xs text-[var(--text-muted)]">Active / Qualifying Days</div>
              <div className="font-mono-tabular text-lg font-bold text-[var(--text-primary)]">
                {liveStats.activeDays} / {liveStats.qualifyingDays} days
              </div>
            </div>
            <div className="ascend-panel-elevated p-3 space-y-0.5">
              <div className="text-xs text-[var(--text-muted)]">Net Weekly XP</div>
              <div className="font-mono-tabular text-lg font-bold text-[var(--accent-primary)]">
                {liveStats.xpEarned >= 0 ? `+${liveStats.xpEarned}` : liveStats.xpEarned} XP
              </div>
            </div>
            <div className="ascend-panel-elevated p-3 space-y-0.5">
              <div className="text-xs text-[var(--text-muted)]">Skills &amp; Checkpoints</div>
              <div className="font-mono-tabular text-lg font-bold text-[var(--text-primary)]">
                {liveStats.skillsAdvanced} stages · {liveStats.dungeonsProgressed} steps
              </div>
            </div>
          </div>

          {(liveStats.byDomain.length > 0 || liveStats.byAttribute.length > 0) && (
            <div className="grid gap-4 md:grid-cols-2 pt-1">
              {liveStats.byDomain.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
                    Focus by Domain
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {liveStats.byDomain.map((d) => (
                      <Badge key={d.categoryName}>
                        {d.categoryName}: {d.count}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {liveStats.byAttribute.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
                    Attributes Advanced
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {liveStats.byAttribute.map((a) => (
                      <Badge key={a.code} variant="accent">
                        {a.code} {a.points >= 0 ? `+${a.points}` : a.points}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Manual Reflection Prompts */}
      {(mode === 'manual' || mode === 'both') && (
        <section className="ascend-panel p-5 space-y-4" aria-labelledby="weekly-reflection-heading">
          <h2
            id="weekly-reflection-heading"
            className="text-base font-semibold text-[var(--text-primary)]"
          >
            Personal Reflection (All Prompts Optional)
          </h2>

          <form onSubmit={(e) => void handleSaveWeekly(e)} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="wr-went-well">What went well this week?</Label>
                <Textarea
                  id="wr-went-well"
                  value={wentWell}
                  onChange={(e) => setWentWell(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="wr-overlooked">What progress might I have overlooked?</Label>
                <Textarea
                  id="wr-overlooked"
                  value={progressOverlooked}
                  onChange={(e) => setProgressOverlooked(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="wr-learned">What did I learn?</Label>
                <Textarea
                  id="wr-learned"
                  value={learned}
                  onChange={(e) => setLearned(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="wr-difficulties">What felt difficult?</Label>
                <Textarea
                  id="wr-difficulties"
                  value={difficulties}
                  onChange={(e) => setDifficulties(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="wr-attention">What needs attention?</Label>
                <Textarea
                  id="wr-attention"
                  value={needsAttention}
                  onChange={(e) => setNeedsAttention(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="wr-next-focus">What do I want to prioritise next week?</Label>
                <Textarea
                  id="wr-next-focus"
                  value={nextWeekFocus}
                  onChange={(e) => setNextWeekFocus(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Weekly Review'}
              </Button>
            </div>
          </form>
        </section>
      )}

      {mode === 'automatic' && (
        <div className="flex justify-end">
          <Button
            variant="secondary"
            disabled={saving}
            onClick={() =>
              void ascendClient
                .saveWeeklyReview({
                  weekStartDayKey: selectedWeekStart,
                  mode: 'automatic',
                  wentWell,
                  progressOverlooked,
                  learned,
                  difficulties,
                  needsAttention,
                  nextWeekFocus,
                  status: 'completed',
                  expectedVersion: existingReview?.version,
                })
                .then(() => toast.success('Saved weekly insights snapshot.'))
                .catch((e: Error) => toast.error(e.message))
            }
          >
            Save Insights Snapshot
          </Button>
        </div>
      )}

      <DailyReviewDialog
        open={dailyReviewOpen}
        onOpenChange={setDailyReviewOpen}
        dayKey={snapshot.currentDayKey}
        snapshot={snapshot}
      />
    </div>
  );
}
