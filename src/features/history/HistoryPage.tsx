import { useMemo, useState } from 'react';
import { Clock, Search } from 'lucide-react';

import type { AscendSnapshot } from '@/data/repositories/ascendClient';
import { formatTimestampInZone } from '@/domain/dates/ascendDates';
import type { ActivityEventRecord } from '@/domain/types';
import { Badge } from '@/components/ui/badge';
import { Input, Select } from '@/components/ui/form-controls';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives';
import { formatEventSummary } from '@/lib/formatters';

interface HistoryPageProps {
  snapshot: AscendSnapshot;
}

type EventCategoryFilter =
  | 'all'
  | 'completions'
  | 'progression'
  | 'skills'
  | 'dungeons'
  | 'achievements'
  | 'rewards'
  | 'definitions'
  | 'reviews_settings'
  | 'data';

function matchesCategoryFilter(ev: ActivityEventRecord, filter: EventCategoryFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'skills') return ev.type.startsWith('skill.');
  if (filter === 'dungeons') return ev.type.startsWith('dungeon.');
  if (filter === 'achievements') {
    return ev.type.startsWith('achievement.') || ev.type.startsWith('milestone.');
  }
  if (filter === 'rewards') return ev.type.startsWith('reward.');
  if (filter === 'completions') {
    return (
      ev.type === 'habit.completed' ||
      ev.type === 'habit.completion_reversed' ||
      ev.type === 'quest.completed' ||
      ev.type === 'quest.completion_reversed' ||
      ev.type === 'quest_group.completed' ||
      ev.type === 'quest_group.bonus_awarded' ||
      ev.type === 'quest_group.bonus_reversed'
    );
  }
  if (filter === 'progression') {
    return (
      ev.type === 'xp.awarded' ||
      ev.type === 'xp.reversed' ||
      ev.type === 'level.up' ||
      ev.type === 'rank.up' ||
      ev.type === 'progression.corrected' ||
      ev.type === 'attribute.updated'
    );
  }
  if (filter === 'definitions') {
    return (
      ev.type === 'habit.created' ||
      ev.type === 'habit.updated' ||
      ev.type === 'habit.status_changed' ||
      ev.type === 'quest.created' ||
      ev.type === 'quest.updated' ||
      ev.type === 'quest.status_changed' ||
      ev.type === 'quest_group.created' ||
      ev.type === 'category.created' ||
      ev.type === 'category.updated'
    );
  }
  if (filter === 'reviews_settings') {
    return (
      ev.type === 'daily_review.saved' ||
      ev.type === 'weekly_review.saved' ||
      ev.type === 'daily.rest_toggled' ||
      ev.type === 'settings.updated' ||
      ev.type === 'journey.started' ||
      ev.type.startsWith('reminder.')
    );
  }
  return ev.type === 'data.migrated' || ev.type === 'data.imported' || ev.type === 'data.exported';
}

export function HistoryPage({ snapshot }: HistoryPageProps) {
  const [tab, setTab] = useState<'events' | 'ledger'>('events');
  const [filter, setFilter] = useState<EventCategoryFilter>('all');
  const [query, setQuery] = useState('');

  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.activityEvents
      .filter((ev) => matchesCategoryFilter(ev, filter))
      .filter((ev) => {
        if (!q) return true;
        const summary = formatEventSummary(ev).toLowerCase();
        return (
          summary.includes(q) ||
          ev.type.toLowerCase().includes(q) ||
          (ev.ascensionDayKey ?? '').includes(q)
        );
      })
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  }, [snapshot.activityEvents, filter, query]);

  const sortedXpLedger = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.xpTransactions
      .filter((tx) => {
        if (!q) return true;
        return (
          tx.reason.toLowerCase().includes(q) ||
          tx.ascensionDayKey.includes(q) ||
          tx.sourceType.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  }, [snapshot.xpTransactions, query]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)]">
          Activity History &amp; Ledger
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Essential chronological history and immutable XP transactions. Reversals append
          compensating records without erasing prior history.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          <TabsList>
            <TabsTrigger value="events">
              Activity Events ({snapshot.activityEvents.length})
            </TabsTrigger>
            <TabsTrigger value="ledger">XP Ledger ({snapshot.xpTransactions.length})</TabsTrigger>
          </TabsList>
          <TabsContent value={tab} className="hidden" />
        </Tabs>

        <search className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter events or day..."
              aria-label="Search history"
              className="pl-8 min-h-9 h-9 w-56 text-xs"
            />
          </div>

          {tab === 'events' && (
            <Select
              aria-label="Filter by event category"
              value={filter}
              onChange={(e) => setFilter(e.target.value as EventCategoryFilter)}
              className="min-h-9 h-9 w-48 text-xs"
            >
              <option value="all">All Event Types</option>
              <option value="completions">Activities &amp; Completions</option>
              <option value="progression">XP, Levels &amp; Ranks</option>
              <option value="skills">Skills &amp; Stages</option>
              <option value="dungeons">Dungeons &amp; Challenges</option>
              <option value="achievements">Achievements &amp; Milestones</option>
              <option value="rewards">Personal Rewards</option>
              <option value="definitions">Habits, Quests &amp; Categories</option>
              <option value="reviews_settings">Reviews, Reminders &amp; Settings</option>
              <option value="data">Migration &amp; Backups</option>
            </Select>
          )}
        </search>
      </div>

      {tab === 'events' ? (
        <section className="ascend-panel divide-y divide-[var(--border-subtle)]">
          {filteredEvents.length === 0 ? (
            <p className="p-6 text-sm text-[var(--text-secondary)]">No matching events recorded.</p>
          ) : (
            filteredEvents.map((ev) => {
              const isReversal =
                ev.type.includes('reversed') || ev.type === 'progression.corrected';
              const timesDiffer =
                ev.occurredAt !== null &&
                ev.exactTimeKnown !== false &&
                ev.occurredAt !== ev.recordedAt;

              return (
                <article key={ev.id} className="p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {formatEventSummary(ev)}
                      </span>
                      <Badge variant={isReversal ? 'danger' : 'default'}>{ev.type}</Badge>
                    </div>
                    {ev.ascensionDayKey && <Badge variant="accent">Day {ev.ascensionDayKey}</Badge>}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-muted)] font-mono-tabular">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      Occurred:{' '}
                      {formatTimestampInZone(
                        ev.occurredAt,
                        ev.timezone,
                        ev.exactTimeKnown !== false
                      )}
                    </span>
                    {(timesDiffer || ev.exactTimeKnown === false) && (
                      <span>
                        Recorded: {formatTimestampInZone(ev.recordedAt, ev.timezone, true)}
                      </span>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label="XP transaction ledger table"
          className="ascend-table-wrap"
        >
          <table className="ascend-responsive-table w-full text-left text-xs font-mono-tabular">
            <caption className="p-3 text-left text-xs text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              Ledger sum: {snapshot.levelProgress.totalXp} XP across {sortedXpLedger.length}{' '}
              transactions
            </caption>
            <thead className="bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
              <tr>
                <th scope="col" className="p-3">
                  ASCEND Day
                </th>
                <th scope="col" className="p-3">
                  Amount
                </th>
                <th scope="col" className="p-3">
                  Reason
                </th>
                <th scope="col" className="p-3">
                  Source
                </th>
                <th scope="col" className="p-3">
                  Recorded At
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {sortedXpLedger.map((tx) => (
                <tr key={tx.id}>
                  <td data-label="Day" className="p-3 font-semibold text-[var(--text-primary)]">
                    {tx.ascensionDayKey}
                  </td>
                  <td data-label="Amount" className="p-3">
                    <Badge variant={tx.amount >= 0 ? 'success' : 'danger'}>
                      {tx.amount >= 0 ? `+${tx.amount} XP` : `${tx.amount} XP`}
                    </Badge>
                  </td>
                  <td data-label="Reason" className="p-3 font-sans text-[var(--text-primary)]">
                    {tx.reason}
                  </td>
                  <td data-label="Source" className="p-3 text-[var(--text-muted)]">
                    {tx.isReversal ? 'reversal' : tx.sourceType}
                  </td>
                  <td data-label="Recorded" className="p-3 text-[var(--text-muted)]">
                    {formatTimestampInZone(tx.recordedAt, snapshot.settings.timezone, true)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
