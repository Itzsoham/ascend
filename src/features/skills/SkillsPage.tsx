import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Layers, Link2, Lock, Pause, Play, Plus, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

import { ascendClient, type AscendSnapshot } from '@/data/repositories/ascendClient';
import { STARTER_SKILL_TEMPLATES } from '@/domain/progression/expandedCatalog';
import type { AttributeCode } from '@/domain/types';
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
import { Progress } from '@/components/ui/primitives';

interface SkillsPageProps {
  snapshot: AscendSnapshot;
}

const ATTRIBUTE_CODES: AttributeCode[] = ['STR', 'VIT', 'INT', 'DIS', 'CRT', 'SOC', 'WIS'];

export function SkillsPage({ snapshot }: SkillsPageProps) {
  const skills = useMemo(() => snapshot.skills ?? [], [snapshot.skills]);
  const stages = useMemo(() => snapshot.skillStages ?? [], [snapshot.skillStages]);
  const stageActivities = useMemo(
    () => snapshot.skillStageActivities ?? [],
    [snapshot.skillStageActivities]
  );
  const stageProgress = useMemo(
    () => snapshot.skillStageProgress ?? [],
    [snapshot.skillStageProgress]
  );

  const [busyId, setBusyId] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [linkStageId, setLinkStageId] = useState<string | null>(null);

  // Custom Skill form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(snapshot.categories[0]?.id ?? 'cat-learning');
  const [primaryAttr, setPrimaryAttr] = useState<AttributeCode>('INT');
  const [stageTitle, setStageTitle] = useState('Stage 1 — Baseline');
  const [firstTaskTitle, setFirstTaskTitle] = useState('');

  // Link activity state
  const [linkType, setLinkType] = useState<'habit' | 'quest' | 'custom_task'>('habit');
  const [linkTargetId, setLinkTargetId] = useState('');
  const [linkCustomTitle, setLinkCustomTitle] = useState('');

  const handleStartTemplate = async (templateKey: string) => {
    setBusyId(templateKey);
    try {
      const created = await ascendClient.createSkill({ templateKey });
      toast.success(`Started skill path "${created.name}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to start skill.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateCustom = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Enter a skill name.');
      return;
    }
    setBusyId('custom-create');
    try {
      const created = await ascendClient.createSkill({
        name: name.trim(),
        description: description.trim(),
        categoryId,
        primaryAttributeCode: primaryAttr,
        stages: [
          {
            title: stageTitle.trim() || 'Stage 1 — Baseline',
            description: 'Complete foundational activities for this stage.',
            milestoneBonusXp: 25,
            tasks: firstTaskTitle.trim()
              ? [{ title: firstTaskTitle.trim(), isRequired: true }]
              : [],
          },
        ],
      });
      toast.success(`Created skill "${created.name}".`);
      setName('');
      setDescription('');
      setFirstTaskTitle('');
      setCustomOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create skill.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleCustomTask = async (stageId: string, itemId: string) => {
    setBusyId(itemId);
    try {
      await ascendClient.toggleSkillCustomTask(stageId, itemId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update task.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCompleteStage = async (stageId: string) => {
    setBusyId(stageId);
    try {
      const res = await ascendClient.completeSkillStage(stageId);
      toast.success(
        `Stage completed${res.bonusXp > 0 ? ` (+${res.bonusXp} XP milestone bonus)` : ''}${res.unlockedStage ? ` — unlocked "${res.unlockedStage.title}"` : ''}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Stage requirements are not met yet.');
    } finally {
      setBusyId(null);
    }
  };

  const handleLinkActivity = async (e: FormEvent) => {
    e.preventDefault();
    if (!linkStageId) return;

    let resolvedTitle = linkCustomTitle.trim();
    let resolvedId: string | undefined;

    if (linkType === 'habit') {
      const habit = snapshot.habits.find((h) => h.id === linkTargetId);
      if (!habit) {
        toast.error('Select a habit to link.');
        return;
      }
      resolvedId = habit.id;
      resolvedTitle = habit.name;
    } else if (linkType === 'quest') {
      const quest = snapshot.quests.find((q) => q.id === linkTargetId);
      if (!quest) {
        toast.error('Select a quest to link.');
        return;
      }
      resolvedId = quest.id;
      resolvedTitle = quest.title;
    } else if (!resolvedTitle) {
      toast.error('Enter a task title.');
      return;
    }

    setBusyId('link-submit');
    try {
      await ascendClient.linkSkillStageActivity(linkStageId, {
        activityType: linkType,
        activityId: resolvedId,
        title: resolvedTitle,
        isRequired: true,
      });
      toast.success('Linked activity to skill stage.');
      setLinkStageId(null);
      setLinkCustomTitle('');
      setLinkTargetId('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to link activity.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
            Skills &amp; Mastery Paths
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Develop real capabilities stage by stage. Linked habits and quests advance stage
            progress without duplicating XP.
          </p>
        </div>

        <Button onClick={() => setCustomOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Custom Skill
        </Button>
      </div>

      {/* Active & Saved Skills */}
      <section className="space-y-4" aria-labelledby="active-skills-heading">
        <h2
          id="active-skills-heading"
          className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2"
        >
          <Layers className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
          Your Skill Paths ({skills.length})
        </h2>

        {skills.length === 0 ? (
          <div className="ascend-panel p-6 text-sm text-[var(--text-secondary)]">
            No active skill paths yet. Pick a starter path below or create a custom capability
            track.
          </div>
        ) : (
          <div className="space-y-4">
            {skills.map((skill) => {
              const skillStages = stages
                .filter((st) => st.skillId === skill.id)
                .sort((a, b) => a.sortOrder - b.sortOrder);
              const completedCount = skillStages.filter((st) => st.status === 'completed').length;
              const pct =
                skillStages.length > 0
                  ? Math.round((completedCount / skillStages.length) * 100)
                  : 0;

              return (
                <article key={skill.id} className="ascend-panel p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-[var(--text-primary)]">
                          {skill.name}
                        </h3>
                        <Badge variant="accent">LVL {skill.currentLevel}</Badge>
                        <Badge
                          variant={
                            skill.status === 'completed'
                              ? 'success'
                              : skill.status === 'paused'
                                ? 'warning'
                                : 'default'
                          }
                        >
                          {skill.status}
                        </Badge>
                        <Badge>{skill.primaryAttributeCode}</Badge>
                      </div>
                      {skill.description && (
                        <p className="text-xs text-[var(--text-secondary)]">{skill.description}</p>
                      )}
                    </div>

                    {skill.status !== 'completed' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyId === skill.id}
                        onClick={() =>
                          void ascendClient
                            .updateSkillStatus(
                              skill.id,
                              skill.status === 'paused' ? 'active' : 'paused',
                              skill.version
                            )
                            .then(() =>
                              toast.success(
                                skill.status === 'paused' ? 'Skill resumed.' : 'Skill paused.'
                              )
                            )
                            .catch((e: Error) => toast.error(e.message))
                        }
                      >
                        {skill.status === 'paused' ? (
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
                    )}
                  </div>

                  <div className="space-y-1">
                    <Progress value={pct} aria-label={`${skill.name} stage progress`} />
                    <p className="text-xs text-[var(--text-muted)] font-mono-tabular">
                      {completedCount} / {skillStages.length} stages completed
                    </p>
                  </div>

                  <div className="space-y-3">
                    {skillStages.map((stage) => {
                      const items = stageActivities
                        .filter((a) => a.stageId === stage.id)
                        .sort((a, b) => a.sortOrder - b.sortOrder);

                      const progressForStage = stageProgress.filter((p) => p.stageId === stage.id);

                      return (
                        <div
                          key={stage.id}
                          className="ascend-panel-elevated p-4 space-y-3 border border-[var(--border-subtle)]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {stage.status === 'locked' ? (
                                <Lock
                                  className="h-4 w-4 text-[var(--text-muted)]"
                                  aria-hidden="true"
                                />
                              ) : stage.status === 'completed' ? (
                                <CheckCircle2
                                  className="h-4 w-4 text-[var(--status-success)]"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Sparkles
                                  className="h-4 w-4 text-[var(--accent-primary)]"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="text-sm font-semibold text-[var(--text-primary)]">
                                {stage.title}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              {stage.milestoneBonusXp > 0 && (
                                <Badge variant="accent">+{stage.milestoneBonusXp} XP Bonus</Badge>
                              )}
                              <Badge
                                variant={
                                  stage.status === 'completed'
                                    ? 'success'
                                    : stage.status === 'locked'
                                      ? 'default'
                                      : 'accent'
                                }
                              >
                                {stage.status}
                              </Badge>
                            </div>
                          </div>

                          {stage.description && (
                            <p className="text-xs text-[var(--text-secondary)]">
                              {stage.description}
                            </p>
                          )}

                          {stage.status === 'locked' && (
                            <p className="text-xs text-[var(--text-muted)]">
                              Locked — complete the previous stage to unlock this tier.
                            </p>
                          )}

                          {items.length > 0 && (
                            <ul className="space-y-2">
                              {items.map((item) => {
                                const taskProgress = progressForStage.find(
                                  (p) =>
                                    p.progressKey ===
                                    (item.activityType === 'custom_task'
                                      ? `task:${item.id}`
                                      : `activity:${item.id}`)
                                );
                                const done = Boolean(
                                  taskProgress && taskProgress.currentValue >= 1
                                );

                                return (
                                  <li
                                    key={item.id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-panel)] px-3 py-2 text-xs"
                                  >
                                    <div className="flex items-center gap-2">
                                      {item.activityType === 'custom_task' ? (
                                        <input
                                          id={`task-${item.id}`}
                                          type="checkbox"
                                          checked={done}
                                          disabled={stage.status !== 'active' || busyId === item.id}
                                          onChange={() =>
                                            void handleToggleCustomTask(stage.id, item.id)
                                          }
                                        />
                                      ) : (
                                        <CheckCircle2
                                          className={
                                            done
                                              ? 'h-4 w-4 text-[var(--status-success)]'
                                              : 'h-4 w-4 text-[var(--text-muted)]'
                                          }
                                          aria-hidden="true"
                                        />
                                      )}
                                      <label
                                        htmlFor={
                                          item.activityType === 'custom_task'
                                            ? `task-${item.id}`
                                            : undefined
                                        }
                                        className={
                                          done
                                            ? 'line-through text-[var(--text-muted)]'
                                            : 'text-[var(--text-primary)]'
                                        }
                                      >
                                        {item.title}
                                      </label>
                                    </div>
                                    <Badge variant={done ? 'success' : 'default'}>
                                      {item.activityType === 'custom_task'
                                        ? done
                                          ? 'Done'
                                          : item.isRequired
                                            ? 'Required'
                                            : 'Optional'
                                        : `Linked ${item.activityType}${done ? ' · Done' : ''}`}
                                    </Badge>
                                  </li>
                                );
                              })}
                            </ul>
                          )}

                          {stage.status === 'active' && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <Button
                                size="sm"
                                disabled={busyId === stage.id}
                                onClick={() => void handleCompleteStage(stage.id)}
                              >
                                Complete Stage
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setLinkStageId(stage.id);
                                  setLinkTargetId(snapshot.habits[0]?.id ?? '');
                                }}
                              >
                                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Link Habit / Quest
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Starter Skill Templates */}
      <section className="space-y-3" aria-labelledby="skill-templates-heading">
        <h2
          id="skill-templates-heading"
          className="text-base font-semibold text-[var(--text-primary)]"
        >
          Starter Skill Templates
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {STARTER_SKILL_TEMPLATES.map((tpl) => (
            <article key={tpl.templateKey} className="ascend-panel p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">{tpl.name}</h3>
                  <p className="text-xs text-[var(--text-secondary)]">{tpl.description}</p>
                </div>
                <Badge variant="accent">{tpl.primaryAttributeCode}</Badge>
              </div>
              <p className="text-xs text-[var(--text-muted)] font-mono-tabular">
                {tpl.stages.length} progressive stages
              </p>
              <Button
                variant="secondary"
                size="sm"
                disabled={busyId === tpl.templateKey}
                onClick={() => void handleStartTemplate(tpl.templateKey)}
              >
                Start Path
              </Button>
            </article>
          ))}
        </div>
      </section>

      {/* Create Custom Skill Dialog */}
      <Dialog open={customOpen} onOpenChange={setCustomOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Custom Skill Path</DialogTitle>
            <DialogDescription>
              Define a personal skill track and its opening stage. You can link existing habits or
              quests to stages afterward.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateCustom(e)} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="custom-skill-name">Skill Name</Label>
              <Input
                id="custom-skill-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Technical Writing"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="custom-skill-desc">Description</Label>
              <Textarea
                id="custom-skill-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Intended capability and practical focus"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="custom-skill-cat">Category</Label>
                <Select
                  id="custom-skill-cat"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  {snapshot.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="custom-skill-attr">Primary Attribute</Label>
                <Select
                  id="custom-skill-attr"
                  value={primaryAttr}
                  onChange={(e) => setPrimaryAttr(e.target.value as AttributeCode)}
                >
                  {ATTRIBUTE_CODES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="custom-skill-stage">Stage 1 Title</Label>
              <Input
                id="custom-skill-stage"
                required
                value={stageTitle}
                onChange={(e) => setStageTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="custom-skill-task">First Stage Task (optional)</Label>
              <Input
                id="custom-skill-task"
                value={firstTaskTitle}
                onChange={(e) => setFirstTaskTitle(e.target.value)}
                placeholder="e.g. Publish two focused notes this week"
              />
            </div>
            <DialogFooter>
              <Button variant="secondary" type="button" onClick={() => setCustomOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busyId === 'custom-create'}>
                Create Skill
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Link Habit / Quest / Task Dialog */}
      <Dialog open={Boolean(linkStageId)} onOpenChange={(o) => !o && setLinkStageId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Link Activity to Stage</DialogTitle>
            <DialogDescription>
              Linked habits and quests update stage progress automatically on completion without
              granting duplicate activity XP.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleLinkActivity(e)} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="link-activity-type">Activity Type</Label>
              <Select
                id="link-activity-type"
                value={linkType}
                onChange={(e) => {
                  const next = e.target.value as 'habit' | 'quest' | 'custom_task';
                  setLinkType(next);
                  if (next === 'habit') setLinkTargetId(snapshot.habits[0]?.id ?? '');
                  if (next === 'quest') setLinkTargetId(snapshot.quests[0]?.id ?? '');
                }}
              >
                <option value="habit">Existing Habit</option>
                <option value="quest">Existing Quest</option>
                <option value="custom_task">Custom Stage Task</option>
              </Select>
            </div>

            {linkType === 'habit' && (
              <div className="space-y-1">
                <Label htmlFor="link-habit-select">Habit</Label>
                <Select
                  id="link-habit-select"
                  value={linkTargetId}
                  onChange={(e) => setLinkTargetId(e.target.value)}
                >
                  <option value="">Select habit...</option>
                  {snapshot.habits.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {linkType === 'quest' && (
              <div className="space-y-1">
                <Label htmlFor="link-quest-select">Quest</Label>
                <Select
                  id="link-quest-select"
                  value={linkTargetId}
                  onChange={(e) => setLinkTargetId(e.target.value)}
                >
                  <option value="">Select quest...</option>
                  {snapshot.quests.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.title}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {linkType === 'custom_task' && (
              <div className="space-y-1">
                <Label htmlFor="link-custom-title">Task Title</Label>
                <Input
                  id="link-custom-title"
                  required
                  value={linkCustomTitle}
                  onChange={(e) => setLinkCustomTitle(e.target.value)}
                  placeholder="Describe step to complete"
                />
              </div>
            )}

            <DialogFooter>
              <Button variant="secondary" type="button" onClick={() => setLinkStageId(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busyId === 'link-submit'}>
                Link Activity
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
