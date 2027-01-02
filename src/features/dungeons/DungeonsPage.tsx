import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Pause, Play, Plus, ShieldAlert, Swords, XCircle } from 'lucide-react';
import { toast } from 'sonner';

import { ascendClient, type AscendSnapshot } from '@/data/repositories/ascendClient';
import type { DungeonDifficulty } from '@/domain/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/form-controls';
import { Progress, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives';

interface DungeonsPageProps {
  snapshot: AscendSnapshot;
}

export function DungeonsPage({ snapshot }: DungeonsPageProps) {
  const templates = useMemo(() => snapshot.dungeonTemplates ?? [], [snapshot.dungeonTemplates]);
  const instances = useMemo(() => snapshot.dungeonInstances ?? [], [snapshot.dungeonInstances]);
  const checkpoints = useMemo(
    () => snapshot.dungeonCheckpoints ?? [],
    [snapshot.dungeonCheckpoints]
  );

  const [tab, setTab] = useState<'active' | 'templates' | 'history'>('active');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [abandonTargetId, setAbandonTargetId] = useState<string | null>(null);
  const [abandonReason, setAbandonReason] = useState('');

  // Custom dungeon form
  const [customName, setCustomName] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customDifficulty, setCustomDifficulty] = useState<DungeonDifficulty>('normal');
  const [customDuration, setCustomDuration] = useState(7);
  const [cpTitle, setCpTitle] = useState('Checkpoint 1 — Initial Milestone');

  const activeInstances = instances.filter((d) => d.status === 'active' || d.status === 'paused');
  const historyInstances = instances.filter(
    (d) => d.status === 'completed' || d.status === 'abandoned' || d.status === 'failed'
  );

  const handleStartTemplate = async (templateId: string) => {
    setBusyId(templateId);
    try {
      const res = await ascendClient.startDungeon({ templateId });
      toast.success(`Entered dungeon "${res.instance.name}".`);
      setTab('active');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to start dungeon.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateCustom = async (e: FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) {
      toast.error('Enter a dungeon challenge name.');
      return;
    }
    setBusyId('custom-dungeon');
    try {
      const res = await ascendClient.startDungeon({
        name: customName.trim(),
        description: customDesc.trim(),
        difficulty: customDifficulty,
        durationDays: Math.max(1, Math.min(90, Number(customDuration) || 7)),
        checkpoints: [
          {
            title: cpTitle.trim() || 'Checkpoint 1',
            description: 'Complete primary challenge requirement',
            requiredCount: 1,
          },
        ],
      });
      toast.success(`Started custom dungeon "${res.instance.name}".`);
      setCustomName('');
      setCustomDesc('');
      setCreateOpen(false);
      setTab('active');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create dungeon.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceCheckpoint = async (checkpointId: string) => {
    setBusyId(checkpointId);
    try {
      const res = await ascendClient.advanceDungeonCheckpoint(checkpointId);
      if (res.dungeonCompleted) {
        toast.success(`Dungeon "${res.instance.name}" cleared (+${res.instance.xpReward} XP)!`);
      } else {
        toast.success('Checkpoint progress updated.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update checkpoint.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAbandonConfirm = async () => {
    if (!abandonTargetId) return;
    setBusyId(abandonTargetId);
    try {
      await ascendClient.changeDungeonStatus(abandonTargetId, 'abandoned', abandonReason);
      toast.info('Dungeon marked abandoned and preserved in history.');
      setAbandonTargetId(null);
      setAbandonReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update dungeon status.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
            Dungeons &amp; Time-Bounded Challenges
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Structured multi-checkpoint challenges designed around recovery, honesty, and clean
            tracking.
          </p>
        </div>

        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Custom Dungeon
        </Button>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="active">Active &amp; Paused ({activeInstances.length})</TabsTrigger>
          <TabsTrigger value="templates">Starter Templates ({templates.length})</TabsTrigger>
          <TabsTrigger value="history">Attempt History ({historyInstances.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="active" className="space-y-4">
          {activeInstances.length === 0 ? (
            <div className="ascend-panel p-6 space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">
                No active dungeon runs. Preview a starter template or launch a custom challenge.
              </p>
              <Button variant="secondary" size="sm" onClick={() => setTab('templates')}>
                Browse Starter Templates
              </Button>
            </div>
          ) : (
            activeInstances.map((dng) => {
              const cps = checkpoints
                .filter((c) => c.dungeonInstanceId === dng.id)
                .sort((a, b) => a.sortOrder - b.sortOrder);
              const doneCount = cps.filter((c) => c.status === 'completed').length;
              const pct = cps.length > 0 ? Math.round((doneCount / cps.length) * 100) : 0;

              return (
                <article key={dng.id} className="ascend-panel p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Swords
                          className="h-4 w-4 text-[var(--accent-primary)]"
                          aria-hidden="true"
                        />
                        <h2 className="text-base font-semibold text-[var(--text-primary)]">
                          {dng.name}
                        </h2>
                        <Badge variant="accent">+{dng.xpReward} XP</Badge>
                        <Badge variant={dng.status === 'paused' ? 'warning' : 'success'}>
                          {dng.status}
                        </Badge>
                        <Badge>{dng.difficulty}</Badge>
                      </div>
                      {dng.description && (
                        <p className="text-xs text-[var(--text-secondary)]">{dng.description}</p>
                      )}
                      <p className="text-xs font-mono-tabular text-[var(--text-muted)]">
                        Window: {dng.startAt.slice(0, 10)} → {dng.targetEndAt.slice(0, 10)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyId === dng.id}
                        onClick={() =>
                          void ascendClient
                            .changeDungeonStatus(
                              dng.id,
                              dng.status === 'paused' ? 'active' : 'paused',
                              undefined,
                              dng.version
                            )
                            .then(() =>
                              toast.success(
                                dng.status === 'paused' ? 'Dungeon resumed.' : 'Dungeon paused.'
                              )
                            )
                            .catch((e: Error) => toast.error(e.message))
                        }
                      >
                        {dng.status === 'paused' ? (
                          <>
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            Resume
                          </>
                        ) : (
                          <>
                            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                            Pause
                          </>
                        )}
                      </Button>

                      <Button variant="ghost" size="sm" onClick={() => setAbandonTargetId(dng.id)}>
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Abandon
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Progress value={pct} aria-label={`${dng.name} checkpoints`} />
                    <p className="text-xs text-[var(--text-muted)] font-mono-tabular">
                      {doneCount} / {cps.length} checkpoints completed
                    </p>
                  </div>

                  <div className="space-y-2">
                    {cps.map((cp) => {
                      const required = Math.max(1, cp.completionConfig.requiredCount);
                      const cur = cp.completionConfig.currentCount;
                      const done = cp.status === 'completed';

                      return (
                        <div
                          key={cp.id}
                          className="ascend-panel-elevated flex flex-wrap items-center justify-between gap-3 p-3 border border-[var(--border-subtle)]"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                              {done && (
                                <CheckCircle2
                                  className="h-4 w-4 text-[var(--status-success)]"
                                  aria-hidden="true"
                                />
                              )}
                              <span>{cp.title}</span>
                            </div>
                            {cp.description && (
                              <p className="text-xs text-[var(--text-secondary)]">
                                {cp.description}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
                              {cur} / {required}
                            </span>
                            {!done && dng.status === 'active' && (
                              <Button
                                size="sm"
                                disabled={busyId === cp.id}
                                onClick={() => void handleAdvanceCheckpoint(cp.id)}
                              >
                                Log Step
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })
          )}
        </TabsContent>

        <TabsContent value="templates" className="grid gap-4 md:grid-cols-2">
          {templates.map((tpl) => (
            <article key={tpl.id} className="ascend-panel p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">{tpl.name}</h2>
                  <p className="text-xs text-[var(--text-secondary)]">{tpl.description}</p>
                </div>
                <Badge variant="accent">{tpl.durationDays}d</Badge>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <Badge>{tpl.difficulty}</Badge>
                <Badge>{tpl.checkpointTemplate.length} checkpoints</Badge>
              </div>

              {tpl.safetyNotes && (
                <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-xs text-[var(--text-secondary)] flex items-start gap-2">
                  <ShieldAlert
                    className="h-4 w-4 text-[var(--accent-primary)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{tpl.safetyNotes}</span>
                </div>
              )}

              <Button
                size="sm"
                disabled={busyId === tpl.id}
                onClick={() => void handleStartTemplate(tpl.id)}
              >
                Start Challenge
              </Button>
            </article>
          ))}
        </TabsContent>

        <TabsContent value="history" className="space-y-3">
          {historyInstances.length === 0 ? (
            <div className="ascend-panel p-6 text-sm text-[var(--text-secondary)]">
              Completed, paused, failed, and abandoned attempts will remain logged here cleanly.
            </div>
          ) : (
            historyInstances.map((dng) => (
              <article key={dng.id} className="ascend-panel p-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">{dng.name}</h2>
                  <Badge
                    variant={
                      dng.status === 'completed'
                        ? 'success'
                        : dng.status === 'abandoned'
                          ? 'warning'
                          : 'danger'
                    }
                  >
                    {dng.status}
                  </Badge>
                </div>
                <p className="text-xs font-mono-tabular text-[var(--text-muted)]">
                  Started {dng.startAt.slice(0, 10)} · Target {dng.targetEndAt.slice(0, 10)}
                  {dng.completedAt ? ` · Completed ${dng.completedAt.slice(0, 10)}` : ''}
                </p>
                {dng.abandonReason && (
                  <p className="text-xs text-[var(--text-secondary)]">Note: {dng.abandonReason}</p>
                )}
              </article>
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Custom Dungeon Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Custom Dungeon</DialogTitle>
            <DialogDescription>
              Design a safe, well-paced personal challenge with recovery days built in.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateCustom(e)} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="dng-custom-name">Challenge Name</Label>
              <Input
                id="dng-custom-name"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g. 10-Day Writing Cadence"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dng-custom-desc">Description</Label>
              <Textarea
                id="dng-custom-desc"
                value={customDesc}
                onChange={(e) => setCustomDesc(e.target.value)}
                placeholder="Clear, sustainable goal statement"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="dng-custom-diff">Difficulty</Label>
                <Select
                  id="dng-custom-diff"
                  value={customDifficulty}
                  onChange={(e) => setCustomDifficulty(e.target.value as DungeonDifficulty)}
                >
                  <option value="normal">Normal (+60 XP)</option>
                  <option value="challenging">Challenging (+105 XP)</option>
                  <option value="hard">Hard (+150 XP)</option>
                  <option value="extreme">Extreme (+200 XP)</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="dng-custom-days">Duration (Days)</Label>
                <Input
                  id="dng-custom-days"
                  type="number"
                  min={1}
                  max={90}
                  value={customDuration}
                  onChange={(e) => setCustomDuration(Number(e.target.value))}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="dng-custom-cp">Primary Checkpoint</Label>
              <Input
                id="dng-custom-cp"
                required
                value={cpTitle}
                onChange={(e) => setCpTitle(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button variant="secondary" type="button" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busyId === 'custom-dungeon'}>
                Enter Dungeon
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Abandon Dungeon Reason Dialog */}
      <Dialog
        open={Boolean(abandonTargetId)}
        onOpenChange={(open) => !open && setAbandonTargetId(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Abandon Challenge Run</DialogTitle>
            <DialogDescription>
              The attempt stays recorded in Attempt History without penalty or guilt. Optionally log
              a brief context note.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="dng-abandon-reason">Reason (optional)</Label>
            <Textarea
              id="dng-abandon-reason"
              value={abandonReason}
              onChange={(e) => setAbandonReason(e.target.value)}
              placeholder="e.g. Travel / shifted focus"
            />
          </div>
          <DialogFooter>
            <Button variant="secondary" type="button" onClick={() => setAbandonTargetId(null)}>
              Keep Active
            </Button>
            <Button variant="danger" onClick={() => void handleAbandonConfirm()}>
              Confirm Abandon
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
