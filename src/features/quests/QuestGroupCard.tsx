import { Link } from 'react-router-dom';
import { Award, CheckCircle2, Circle, Pencil } from 'lucide-react';

import type { QuestGroupProgressSummary } from '@/domain/rules/questRules';
import type { CategoryRecord, QuestGroupRecord } from '@/domain/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/primitives';

interface QuestGroupCardProps {
  group: QuestGroupRecord;
  category?: CategoryRecord;
  progress: QuestGroupProgressSummary;
  onEdit?: (group: QuestGroupRecord) => void;
}

export function QuestGroupCard({ group, category, progress, onEdit }: QuestGroupCardProps) {
  const percent =
    progress.totalCount > 0 ? Math.round((progress.completedCount / progress.totalCount) * 100) : 0;

  return (
    <article className="ascend-panel p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">{group.title}</h3>
            {category && <Badge>{category.name}</Badge>}
            {group.bonusXp > 0 && (
              <Badge variant={progress.bonusAwarded ? 'success' : 'accent'}>
                <Award className="h-3 w-3" aria-hidden="true" />
                {progress.bonusAwarded
                  ? `+${group.bonusXp} XP Bonus Earned`
                  : `+${group.bonusXp} XP Bonus`}
              </Badge>
            )}
          </div>
          {group.description && (
            <p className="text-xs text-[var(--text-secondary)]">{group.description}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
            {progress.completedCount}/{progress.totalCount}
          </span>
          {onEdit && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Edit group ${group.title}`}
              onClick={() => onEdit(group)}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
          )}
        </div>
      </div>

      <Progress value={percent} aria-label={`${group.title} completion progress`} />

      {progress.memberQuests.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">No active quests assigned to this group.</p>
      ) : (
        <ul className="space-y-1.5">
          {progress.memberQuests.map(({ quest, isCompletedForOccurrence }) => (
            <li key={quest.id} className="flex items-center justify-between gap-2 text-xs">
              <Link
                to={`/quests/${quest.id}`}
                className="inline-flex items-center gap-2 text-[var(--text-primary)] hover:text-[var(--accent-primary)] hover:underline underline-offset-4"
              >
                {isCompletedForOccurrence ? (
                  <CheckCircle2
                    className="h-4 w-4 text-[var(--status-success)] shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className="h-4 w-4 text-[var(--text-muted)] shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={
                    isCompletedForOccurrence ? 'line-through text-[var(--text-muted)]' : ''
                  }
                >
                  {quest.title}
                </span>
              </Link>
              <span className="font-mono-tabular text-[var(--text-muted)]">
                +{quest.xpReward} XP
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
