import type { ActivityEventRecord, HabitRecord } from '@/domain/types';

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatHabitFrequency(habit: HabitRecord): string {
  const f = habit.frequencyConfig;
  switch (f.type) {
    case 'daily':
      return 'Daily';
    case 'selected_weekdays':
      return (f.weekdays ?? []).map((d) => WEEKDAY_NAMES[d]).join(', ') || 'Selected days';
    case 'times_per_week':
      return `${f.timesPerWeek ?? 3}x / week`;
    case 'weekly_target':
      return `${f.weeklyTarget ?? 1} / week`;
    case 'monthly_target':
      return `${f.monthlyTarget ?? 4} / month`;
    case 'custom_interval':
      return `Every ${f.intervalDays ?? 2} days`;
  }
}

export function formatEventSummary(ev: ActivityEventRecord): string {
  const data = ev.data as Record<string, unknown>;
  switch (ev.type) {
    case 'journey.started':
      return 'Started ASCEND journey';
    case 'habit.created':
      return `Created habit "${String(data.name ?? '')}"`;
    case 'habit.status_changed':
      return `Marked habit "${String(data.name ?? '')}" ${String(data.toStatus ?? '')}`;
    case 'habit.completed':
      return `Completed "${String(data.habitName ?? 'habit')}" (+${String(data.xpAwarded ?? 0)} XP)`;
    case 'habit.completion_reversed':
      return `Reversed habit "${String(data.habitName ?? '')}" (-${String(data.reversedXp ?? 0)} XP)`;
    case 'quest.created':
      return `Created ${String(data.type ?? '')} quest "${String(data.title ?? '')}"`;
    case 'quest.status_changed':
      return `Marked quest "${String(data.title ?? '')}" ${String(data.toStatus ?? '')}`;
    case 'quest.completed':
      return `Completed quest "${String(data.title ?? '')}" (+${String(data.xpAwarded ?? 0)} XP)`;
    case 'quest.completion_reversed':
      return `Reversed quest "${String(data.title ?? '')}" (-${String(data.reversedXp ?? 0)} XP)`;
    case 'quest_group.created':
      return `Created quest group "${String(data.title ?? '')}"`;
    case 'quest_group.completed':
      return `Completed quest group "${String(data.groupTitle ?? '')}"`;
    case 'quest_group.bonus_awarded':
      return `Group bonus earned: "${String(data.groupTitle ?? '')}" (+${String(data.bonusXp ?? 0)} XP)`;
    case 'quest_group.bonus_reversed':
      return `Reversed group bonus (-${String(data.reversedBonusXp ?? 0)} XP)`;
    case 'level.up':
      return `Leveled up: LVL ${String(data.fromLevel ?? '')} -> LVL ${String(data.toLevel ?? '')}`;
    case 'rank.up':
      return `Rank advanced: ${String(data.fromRank ?? '')} -> ${String(data.toRank ?? '')}`;
    case 'progression.corrected':
      return `Progression corrected (${String(data.fromLevel ?? '')} -> ${String(data.toLevel ?? '')})`;
    case 'daily_review.saved':
      return `Saved daily review for ${String(data.dayKey ?? '')}`;
    case 'daily.rest_toggled':
      return `${data.isRestDay ? 'Marked' : 'Cleared'} planned rest day (${String(data.dayKey ?? '')})`;
    case 'settings.updated':
      return 'Updated system timezone / boundary / rules';
    case 'category.created':
      return `Created category "${String(data.name ?? '')}"`;
    case 'category.updated':
      return `Updated category "${String(data.newName ?? '')}"`;
    case 'data.migrated':
      return `Migrated ${String(data.migratedCompletions ?? 0)} legacy records`;
    case 'data.imported':
      return `Imported backup (${String(data.addedRecords ?? 0)} records added)`;
    case 'data.exported':
      return 'Exported V1 JSON backup';
    default:
      return ev.type;
  }
}
