import { useMemo, useState, type FormEvent } from 'react';
import { Archive, CheckCircle2, Gift, Plus, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

import { ascendClient, type AscendSnapshot } from '@/data/repositories/ascendClient';
import type { AchievementRarity } from '@/domain/types';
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

interface RewardsPageProps {
  snapshot: AscendSnapshot;
}

export function RewardsPage({ snapshot }: RewardsPageProps) {
  const rewards = useMemo(() => snapshot.rewards ?? [], [snapshot.rewards]);
  const milestones = useMemo(() => snapshot.milestones ?? [], [snapshot.milestones]);
  const milestoneMap = useMemo(() => new Map(milestones.map((m) => [m.id, m.name])), [milestones]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [estimatedCost, setEstimatedCost] = useState('');
  const [rarity, setRarity] = useState<AchievementRarity>('Common');
  const [linkedMilestoneId, setLinkedMilestoneId] = useState('');

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Enter a reward name.');
      return;
    }
    setBusyId('create-reward');
    try {
      const created = await ascendClient.createReward({
        name: name.trim(),
        description: description.trim(),
        rarity,
        estimatedCost: estimatedCost.trim() || null,
        linkedMilestoneId: linkedMilestoneId || null,
      });
      toast.success(`Added reward "${created.name}".`);
      setName('');
      setDescription('');
      setEstimatedCost('');
      setLinkedMilestoneId('');
      setDialogOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save reward.');
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (
    rewardId: string,
    status: 'unlocked' | 'redeemed' | 'archived',
    expectedVersion?: number
  ) => {
    setBusyId(rewardId);
    try {
      const updated = await ascendClient.updateRewardStatus(rewardId, status, expectedVersion);
      toast.success(
        status === 'redeemed'
          ? `Redeemed "${updated.name}" — enjoy your treat.`
          : status === 'unlocked'
            ? `Unlocked "${updated.name}".`
            : `Archived "${updated.name}".`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update reward.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
            Personal Rewards
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Optional real-world treats to celebrate milestones. Basic rest, food, health, and
            ordinary joy never require earning.
          </p>
        </div>
        <Button onClick={() => setDialogOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Reward
        </Button>
      </div>

      {rewards.length === 0 ? (
        <div className="ascend-panel p-6 text-sm text-[var(--text-secondary)]">
          No personal rewards listed yet. Add an intentional treat, book, day trip, or hobby item
          tied to a milestone.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {rewards.map((rw) => (
            <article key={rw.id} className="ascend-panel p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <Gift
                    className="h-5 w-5 text-[var(--accent-primary)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">{rw.name}</h2>
                    {rw.description && (
                      <p className="text-xs text-[var(--text-secondary)]">{rw.description}</p>
                    )}
                  </div>
                </div>
                <Badge
                  variant={
                    rw.status === 'redeemed'
                      ? 'success'
                      : rw.status === 'unlocked'
                        ? 'accent'
                        : 'default'
                  }
                >
                  {rw.status}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                <Badge>{rw.rarity}</Badge>
                {rw.estimatedCost && (
                  <span className="font-mono-tabular">Est. {rw.estimatedCost}</span>
                )}
                {rw.linkedMilestoneId && (
                  <span>Milestone: {milestoneMap.get(rw.linkedMilestoneId) ?? 'Linked'}</span>
                )}
              </div>

              {rw.redeemedAt && (
                <p className="text-xs font-mono-tabular text-[var(--status-success)] inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Redeemed {rw.redeemedAt.slice(0, 10)}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {rw.status === 'planned' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyId === rw.id}
                    onClick={() => void handleStatusChange(rw.id, 'unlocked', rw.version)}
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Unlock Now
                  </Button>
                )}
                {(rw.status === 'planned' || rw.status === 'unlocked') && (
                  <Button
                    size="sm"
                    disabled={busyId === rw.id}
                    onClick={() => void handleStatusChange(rw.id, 'redeemed', rw.version)}
                  >
                    Mark Redeemed
                  </Button>
                )}
                {rw.status !== 'archived' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busyId === rw.id}
                    onClick={() => void handleStatusChange(rw.id, 'archived', rw.version)}
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    Archive
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Personal Reward</DialogTitle>
            <DialogDescription>
              Cost is informational only — ASCEND never auto-charges or creates a coin shop.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="reward-name">Reward Name</Label>
              <Input
                id="reward-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Weekend vinyl record or special meal"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="reward-desc">Notes</Label>
              <Textarea
                id="reward-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="reward-cost">Estimated Cost (optional)</Label>
                <Input
                  id="reward-cost"
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                  placeholder="e.g. ₹1500"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="reward-rarity">Tier</Label>
                <Select
                  id="reward-rarity"
                  value={rarity}
                  onChange={(e) => setRarity(e.target.value as AchievementRarity)}
                >
                  <option value="Common">Common</option>
                  <option value="Rare">Rare</option>
                  <option value="Epic">Epic</option>
                  <option value="Legendary">Legendary</option>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="reward-milestone">Auto-Unlock at Milestone (optional)</Label>
              <Select
                id="reward-milestone"
                value={linkedMilestoneId}
                onChange={(e) => setLinkedMilestoneId(e.target.value)}
              >
                <option value="">Unlock immediately / manually</option>
                {milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </div>
            <DialogFooter>
              <Button variant="secondary" type="button" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busyId === 'create-reward'}>
                Save Reward
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
