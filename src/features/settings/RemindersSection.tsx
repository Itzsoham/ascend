import { useMemo, useState, type FormEvent } from 'react';
import { Bell, Info, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { ascendClient, type AscendSnapshot } from '@/data/repositories/ascendClient';
import type { ReminderEntityType } from '@/domain/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/form-controls';
import { Switch } from '@/components/ui/primitives';

interface RemindersSectionProps {
  snapshot: AscendSnapshot;
}

export function RemindersSection({ snapshot }: RemindersSectionProps) {
  const reminders = useMemo(() => snapshot.reminders ?? [], [snapshot.reminders]);
  const [title, setTitle] = useState('');
  const [entityType, setEntityType] = useState<ReminderEntityType>('daily_review');
  const [entityId, setEntityId] = useState('');
  const [time, setTime] = useState('20:00');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [permissionState, setPermissionState] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'unsupported'
  );

  const handleRequestPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      toast.info('This browser environment does not expose the Web Notification API.');
      return;
    }
    const perm = await window.Notification.requestPermission();
    setPermissionState(perm);
    if (perm === 'granted') {
      toast.success('Browser notification permission granted.');
    } else {
      toast.info(`Browser notification permission: ${perm}. In-app indicators remain active.`);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Enter a reminder title.');
      return;
    }
    setBusyId('create-rem');
    try {
      await ascendClient.createReminder({
        entityType,
        entityId: entityType === 'habit' || entityType === 'quest' ? entityId || null : null,
        title: title.trim(),
        enabled: true,
        time,
        timezone: snapshot.settings.timezone,
      });
      setTitle('');
      toast.success('Reminder saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save reminder.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="ascend-panel p-5 space-y-4" aria-labelledby="settings-reminders-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="settings-reminders-heading"
            className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2"
          >
            <Bell className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            Reminders &amp; Notifications
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Opt-in reminders respecting your timezone ({snapshot.settings.timezone}) and skipped
            automatically for paused or archived activities.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge>{permissionState}</Badge>
          {permissionState !== 'unsupported' && permissionState !== 'granted' && (
            <Button
              variant="secondary"
              size="sm"
              type="button"
              onClick={() => void handleRequestPermission()}
            >
              Enable Browser Alerts
            </Button>
          )}
        </div>
      </div>

      <div className="ascend-panel-elevated p-3 text-xs text-[var(--text-secondary)] flex items-start gap-2">
        <Info className="h-4 w-4 text-[var(--accent-primary)] shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Standard browser tabs cannot guarantee background notifications while closed. Installed
          PWA mode improves support on compatible devices, while in-app due indicators act as your
          always-reliable baseline.
        </span>
      </div>

      <form onSubmit={(e) => void handleCreate(e)} className="grid gap-3 sm:grid-cols-4 items-end">
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="rem-title">Reminder Label</Label>
          <Input
            id="rem-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Evening Check-in & Review"
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="rem-type">Target</Label>
          <Select
            id="rem-type"
            value={entityType}
            onChange={(e) => {
              const next = e.target.value as ReminderEntityType;
              setEntityType(next);
              if (next === 'habit') setEntityId(snapshot.habits[0]?.id ?? '');
              if (next === 'quest') setEntityId(snapshot.quests[0]?.id ?? '');
            }}
          >
            <option value="daily_review">Daily Review</option>
            <option value="weekly_review">Weekly Review</option>
            <option value="streak_summary">Streak Summary</option>
            <option value="habit">Specific Habit</option>
            <option value="quest">Specific Quest</option>
          </Select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="rem-time">Local Time</Label>
          <Input id="rem-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>

        {entityType === 'habit' && snapshot.habits.length > 0 && (
          <div className="space-y-1 sm:col-span-3">
            <Label htmlFor="rem-habit-id">Linked Habit</Label>
            <Select
              id="rem-habit-id"
              value={entityId}
              onChange={(e) => setEntityId(e.target.value)}
            >
              {snapshot.habits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.status})
                </option>
              ))}
            </Select>
          </div>
        )}

        {entityType === 'quest' && snapshot.quests.length > 0 && (
          <div className="space-y-1 sm:col-span-3">
            <Label htmlFor="rem-quest-id">Linked Quest</Label>
            <Select
              id="rem-quest-id"
              value={entityId}
              onChange={(e) => setEntityId(e.target.value)}
            >
              {snapshot.quests.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.title} ({q.status})
                </option>
              ))}
            </Select>
          </div>
        )}

        <div>
          <Button type="submit" size="sm" disabled={busyId === 'create-rem'}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Reminder
          </Button>
        </div>
      </form>

      {reminders.length > 0 && (
        <ul className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)]">
          {reminders.map((rem) => (
            <li
              key={rem.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
            >
              <div className="space-y-0.5">
                <div className="font-medium text-[var(--text-primary)]">{rem.title}</div>
                <div className="text-xs font-mono-tabular text-[var(--text-muted)]">
                  {rem.entityType} · {rem.time} ({rem.timezone})
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Switch
                  checked={rem.enabled}
                  aria-label={`Toggle ${rem.title}`}
                  disabled={busyId === rem.id}
                  onCheckedChange={(checked) => {
                    setBusyId(rem.id);
                    void ascendClient
                      .updateReminder(rem.id, { enabled: checked, expectedVersion: rem.version })
                      .catch((e: Error) => toast.error(e.message))
                      .finally(() => setBusyId(null));
                  }}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete reminder ${rem.title}`}
                  disabled={busyId === rem.id}
                  onClick={() => {
                    setBusyId(rem.id);
                    void ascendClient
                      .deleteReminder(rem.id)
                      .then(() => toast.success('Reminder removed.'))
                      .catch((e: Error) => toast.error(e.message))
                      .finally(() => setBusyId(null));
                  }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
