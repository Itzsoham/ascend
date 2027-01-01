import { useMemo, useState } from 'react';
import { FolderPlus, Plus } from 'lucide-react';

import type { AscendSnapshot } from '@/data/repositories/ascendClient';
import { computeQuestGroupProgress } from '@/domain/rules/questRules';
import type { QuestGroupRecord, QuestRecord } from '@/domain/types';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/form-controls';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives';
import { QuestCard } from './QuestCard';
import { QuestFormDialog } from './QuestFormDialog';
import { QuestGroupCard } from './QuestGroupCard';
import { QuestGroupFormDialog } from './QuestGroupFormDialog';

interface QuestsPageProps {
  snapshot: AscendSnapshot;
}

export function QuestsPage({ snapshot }: QuestsPageProps) {
  const [statusTab, setStatusTab] = useState<'active' | 'completed' | 'archived_paused'>('active');
  const [typeFilter, setTypeFilter] = useState<'all' | 'daily' | 'goal'>('all');
  const [questFormOpen, setQuestFormOpen] = useState(false);
  const [editingQuest, setEditingQuest] = useState<QuestRecord | null>(null);
  const [groupFormOpen, setGroupFormOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<QuestGroupRecord | null>(null);

  const categoriesById = useMemo(
    () => new Map(snapshot.categories.map((c) => [c.id, c])),
    [snapshot.categories]
  );

  const questsById = useMemo(
    () => new Map(snapshot.quests.map((q) => [q.id, q])),
    [snapshot.quests]
  );

  const filteredQuests = useMemo(() => {
    return snapshot.quests
      .filter((q) => {
        if (statusTab === 'active') return q.status === 'active';
        if (statusTab === 'completed') return q.status === 'completed';
        return q.status === 'paused' || q.status === 'archived';
      })
      .filter((q) => (typeFilter === 'all' ? true : q.type === typeFilter))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [snapshot.quests, statusTab, typeFilter]);

  const activeGroups = useMemo(
    () => snapshot.questGroups.filter((g) => g.status === 'active'),
    [snapshot.questGroups]
  );

  const editingChecklistItems = useMemo(
    () =>
      editingQuest ? snapshot.questChecklistItems.filter((i) => i.questId === editingQuest.id) : [],
    [editingQuest, snapshot.questChecklistItems]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
            Quests &amp; Groups
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Daily commitments, one-off goal outcomes, checklists, and grouped routines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setEditingGroup(null);
              setGroupFormOpen(true);
            }}
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            New Group
          </Button>
          <Button
            onClick={() => {
              setEditingQuest(null);
              setQuestFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Quest
          </Button>
        </div>
      </div>

      {/* Quest Groups Section */}
      {activeGroups.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Quest Groups ({activeGroups.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {activeGroups.map((group) => {
              const progress = computeQuestGroupProgress(
                group,
                snapshot.questGroupItems,
                questsById,
                snapshot.questCompletions,
                snapshot.questGroupBonusAwards,
                snapshot.currentDayKey
              );
              return (
                <QuestGroupCard
                  key={group.id}
                  group={group}
                  category={categoriesById.get(group.categoryId)}
                  progress={progress}
                  onEdit={(g) => {
                    setEditingGroup(g);
                    setGroupFormOpen(true);
                  }}
                />
              );
            })}
          </div>
        </section>
      )}

      {/* Quests Filter & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={statusTab} onValueChange={(v) => setStatusTab(v as typeof statusTab)}>
          <TabsList>
            <TabsTrigger value="active">
              Active ({snapshot.quests.filter((q) => q.status === 'active').length})
            </TabsTrigger>
            <TabsTrigger value="completed">
              Completed ({snapshot.quests.filter((q) => q.status === 'completed').length})
            </TabsTrigger>
            <TabsTrigger value="archived_paused">
              Paused / Archived (
              {
                snapshot.quests.filter((q) => q.status === 'paused' || q.status === 'archived')
                  .length
              }
              )
            </TabsTrigger>
          </TabsList>
          <TabsContent value={statusTab} className="hidden" />
        </Tabs>

        <Select
          aria-label="Filter quests by type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
          className="w-36 min-h-9 h-9 text-xs"
        >
          <option value="all">All Types</option>
          <option value="daily">Daily Only</option>
          <option value="goal">Goals Only</option>
        </Select>
      </div>

      {filteredQuests.length === 0 ? (
        <section className="ascend-panel p-8 text-center space-y-3">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            No quests in this view
          </h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Add a daily quest for recurring priorities or a goal quest for a concrete outcome.
          </p>
          {statusTab === 'active' && (
            <Button
              onClick={() => {
                setEditingQuest(null);
                setQuestFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create First Quest
            </Button>
          )}
        </section>
      ) : (
        <div className="space-y-3">
          {filteredQuests.map((quest) => {
            const dailyProg = snapshot.questDailyChecklistProgress.find(
              (p) => p.questId === quest.id && p.ascensionDayKey === snapshot.currentDayKey
            );
            return (
              <QuestCard
                key={quest.id}
                quest={quest}
                category={categoriesById.get(quest.categoryId)}
                checklistItems={snapshot.questChecklistItems}
                dailyChecklistProgress={dailyProg}
                completions={snapshot.questCompletions}
                dayKey={snapshot.currentDayKey}
                soundEnabled={snapshot.settings.soundEnabled}
                onEdit={(q) => {
                  setEditingQuest(q);
                  setQuestFormOpen(true);
                }}
              />
            );
          })}
        </div>
      )}

      <QuestFormDialog
        open={questFormOpen}
        onOpenChange={setQuestFormOpen}
        categories={snapshot.categories}
        editingQuest={editingQuest}
        editingChecklistItems={editingChecklistItems}
      />

      <QuestGroupFormDialog
        open={groupFormOpen}
        onOpenChange={setGroupFormOpen}
        categories={snapshot.categories}
        quests={snapshot.quests}
        editingGroup={editingGroup}
        editingGroupItems={snapshot.questGroupItems}
      />
    </div>
  );
}
