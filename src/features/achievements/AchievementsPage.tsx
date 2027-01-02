import { useMemo, useState } from 'react';
import { Award, CheckCircle2, Flag, RotateCcw } from 'lucide-react';

import type { AscendSnapshot } from '@/data/repositories/ascendClient';
import {
  buildAchievementMetrics,
  computeAchievementProgressList,
  findMilestoneEligibility,
} from '@/domain/rules/expandedRules';
import { Badge } from '@/components/ui/badge';
import { Progress, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives';

interface AchievementsPageProps {
  snapshot: AscendSnapshot;
}

export function AchievementsPage({ snapshot }: AchievementsPageProps) {
  const [filter, setFilter] = useState<'all' | 'unlocked' | 'locked'>('all');

  const achievements = useMemo(() => snapshot.achievements ?? [], [snapshot.achievements]);
  const unlocks = useMemo(() => snapshot.achievementUnlocks ?? [], [snapshot.achievementUnlocks]);
  const milestones = useMemo(() => snapshot.milestones ?? [], [snapshot.milestones]);

  const metrics = useMemo(
    () =>
      buildAchievementMetrics({
        habitCompletions: snapshot.habitCompletions,
        questCompletions: snapshot.questCompletions,
        streaks: snapshot.streaks,
        levelProgress: snapshot.levelProgress,
        skillStages: snapshot.skillStages ?? [],
        dungeonInstances: snapshot.dungeonInstances ?? [],
      }),
    [
      snapshot.habitCompletions,
      snapshot.questCompletions,
      snapshot.streaks,
      snapshot.levelProgress,
      snapshot.skillStages,
      snapshot.dungeonInstances,
    ]
  );

  const items = useMemo(
    () => computeAchievementProgressList(achievements, unlocks, metrics),
    [achievements, unlocks, metrics]
  );

  const revokedById = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of unlocks) {
      if (u.status === 'revoked' && u.revokedAt) {
        map.set(u.achievementId, u.revokedAt);
      }
    }
    return map;
  }, [unlocks]);

  const unlockedCount = items.filter((i) => i.unlocked).length;
  const visibleItems = items.filter((i) => {
    if (filter === 'unlocked') return i.unlocked;
    if (filter === 'locked') return !i.unlocked;
    return true;
  });

  const reachedMilestones = useMemo(
    () => findMilestoneEligibility(milestones, metrics),
    [milestones, metrics]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
            Achievements &amp; Milestones
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Unlocked strictly from verified ledger activity. Rarity indicates achievement scope, not
            personal worth.
          </p>
        </div>
        <Badge variant="accent">
          {unlockedCount} / {items.length} Unlocked
        </Badge>
      </div>

      <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
        <TabsList>
          <TabsTrigger value="all">All ({items.length})</TabsTrigger>
          <TabsTrigger value="unlocked">Unlocked ({unlockedCount})</TabsTrigger>
          <TabsTrigger value="locked">In Progress ({items.length - unlockedCount})</TabsTrigger>
        </TabsList>
        <TabsContent value={filter} className="hidden" />
      </Tabs>

      <div className="grid gap-3 md:grid-cols-2">
        {visibleItems.map(({ achievement, unlock, unlocked, current, target, percent }) => {
          const revokedAt = !unlocked ? revokedById.get(achievement.id) : undefined;
          return (
            <article key={achievement.id} className="ascend-panel p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <Award
                    className={
                      unlocked
                        ? 'h-5 w-5 text-[var(--accent-primary)] shrink-0 mt-0.5'
                        : 'h-5 w-5 text-[var(--text-muted)] shrink-0 mt-0.5'
                    }
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      {achievement.name}
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {achievement.description}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge variant={unlocked ? 'success' : 'default'}>{achievement.rarity}</Badge>
                  <span className="text-[11px] font-mono-tabular text-[var(--text-muted)]">
                    {achievement.category}
                  </span>
                </div>
              </div>

              <Progress value={percent} aria-label={`${achievement.name} progress`} />

              <div className="flex items-center justify-between text-xs font-mono-tabular text-[var(--text-muted)]">
                <span>
                  {current} / {target}
                </span>
                {unlocked && unlock ? (
                  <span className="inline-flex items-center gap-1 text-[var(--status-success)]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Unlocked {unlock.unlockedAt.slice(0, 10)}
                  </span>
                ) : revokedAt ? (
                  <span className="inline-flex items-center gap-1 text-[var(--status-warn)]">
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Revoked {revokedAt.slice(0, 10)}
                  </span>
                ) : (
                  <span>{percent}%</span>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Progression Milestones */}
      <section className="space-y-3" aria-labelledby="milestones-heading">
        <h2
          id="milestones-heading"
          className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2"
        >
          <Flag className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
          Progression Milestones
        </h2>

        <div className="grid gap-3 md:grid-cols-2">
          {milestones.map((ms) => {
            const reached = reachedMilestones.has(ms.id);
            return (
              <article
                key={ms.id}
                className="ascend-panel p-4 flex items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">{ms.name}</h3>
                  <p className="text-xs text-[var(--text-secondary)]">{ms.description}</p>
                </div>
                <Badge variant={reached ? 'success' : 'default'}>
                  {reached ? 'Reached' : 'Upcoming'}
                </Badge>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
