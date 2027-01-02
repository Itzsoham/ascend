import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Cloud, CloudOff, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import {
  discardFailedSyncItem,
  flushSyncQueue,
  resolveConflictAcceptCloud,
  resolveConflictKeepLocal,
  useSyncStatus,
} from '@/data/sync/offlineSyncEngine';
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

export function SyncStatusControl() {
  const { online, status, queueItems, pendingCount, conflictItems, failedItems, lastSyncedAt } =
    useSyncStatus();

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleManualSync = async () => {
    setBusy(true);
    try {
      const res = await flushSyncQueue({ forceRetry: true });
      if (res.authRequired) {
        toast.error('Session expired. Sign in again to upload queued actions.');
      } else if (res.conflictCount > 0) {
        toast.warning(`${res.conflictCount} conflict(s) require your choice below.`);
      } else if (res.syncedCount > 0) {
        toast.success(`Synced ${res.syncedCount} queued action(s).`);
      } else if (res.remainingCount === 0) {
        toast.success('Everything is up to date.');
      } else {
        toast.info(`${res.remainingCount} action(s) still waiting to sync.`);
      }
    } finally {
      setBusy(false);
    }
  };

  const pillLabel =
    status === 'conflict'
      ? `Conflict (${conflictItems.length})`
      : status === 'auth_required'
        ? 'Re-auth Needed'
        : status === 'syncing'
          ? 'Syncing...'
          : status === 'offline'
            ? pendingCount > 0
              ? `Offline · ${pendingCount} queued`
              : 'Offline Cache'
            : status === 'failed'
              ? `Sync Failed (${failedItems.length})`
              : status === 'pending'
                ? `Pending (${pendingCount})`
                : 'Cloud Synced';

  const PillIcon =
    status === 'conflict' || status === 'failed' || status === 'auth_required'
      ? AlertTriangle
      : !online
        ? CloudOff
        : status === 'syncing'
          ? RefreshCw
          : Cloud;

  const toneClass =
    status === 'conflict' || status === 'failed' || status === 'auth_required'
      ? 'text-[var(--status-warn)] border-[var(--status-warn)]'
      : status === 'offline'
        ? 'text-[var(--text-secondary)] border-[var(--border-subtle)]'
        : 'text-[var(--status-success)] border-[var(--border-subtle)]';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-md border bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs font-medium hover:border-[var(--border-strong)] cursor-pointer ${toneClass}`}
      >
        <PillIcon
          className={`h-3.5 w-3.5 shrink-0 ${status === 'syncing' ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span>{pillLabel}</span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Cloud Sync &amp; Offline Outbox</DialogTitle>
            <DialogDescription>
              Offline actions are queued durably in IndexedDB with idempotency keys and replayed
              automatically when the connection returns.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="ascend-panel-elevated p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <div className="font-semibold text-[var(--text-primary)]">Status: {pillLabel}</div>
                <div className="font-mono-tabular text-[var(--text-muted)]">
                  {lastSyncedAt
                    ? `Last synced: ${new Date(lastSyncedAt).toLocaleString()}`
                    : 'Not synced in this session yet'}
                </div>
              </div>

              <Button
                size="sm"
                variant="secondary"
                disabled={busy || !online}
                onClick={() => void handleManualSync()}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                {busy ? 'Syncing...' : 'Retry Sync'}
              </Button>
            </div>

            {queueItems.length === 0 ? (
              <div className="flex items-center gap-2 rounded-md border border-[var(--border-subtle)] p-4 text-xs text-[var(--text-secondary)]">
                <CheckCircle2 className="h-4 w-4 text-[var(--status-success)]" aria-hidden="true" />
                <span>No pending offline actions. Local cache matches Cloud.</span>
              </div>
            ) : (
              <ul className="space-y-3">
                {queueItems.map((item) => (
                  <li
                    key={item.actionId}
                    className="ascend-panel p-3.5 space-y-2 border border-[var(--border-subtle)] text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                        {item.operation}
                      </span>
                      <Badge
                        variant={
                          item.status === 'conflict'
                            ? 'warning'
                            : item.status === 'failed'
                              ? 'danger'
                              : 'accent'
                        }
                      >
                        {item.status}
                      </Badge>
                    </div>

                    <p className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                      Queued: {item.createdAt} · Attempts: {item.attemptCount}
                    </p>

                    {item.lastError && (
                      <p className="text-[var(--status-warn)]">{item.lastError}</p>
                    )}

                    {item.status === 'conflict' ? (
                      <div className="space-y-2 pt-1 border-t border-[var(--border-subtle)]">
                        <div className="grid gap-2 sm:grid-cols-2 font-mono-tabular text-[11px]">
                          <div className="rounded bg-[var(--surface-elevated)] p-2 overflow-hidden">
                            <div className="font-semibold text-[var(--text-primary)] mb-1">
                              Your Offline Draft
                            </div>
                            <pre className="whitespace-pre-wrap break-all text-[var(--text-secondary)]">
                              {JSON.stringify(item.payload, null, 2)}
                            </pre>
                          </div>
                          <div className="rounded bg-[var(--surface-elevated)] p-2 overflow-hidden">
                            <div className="font-semibold text-[var(--text-primary)] mb-1">
                              Cloud Version (v{item.conflictServerVersion ?? '?'})
                            </div>
                            <pre className="whitespace-pre-wrap break-all text-[var(--text-secondary)]">
                              {JSON.stringify(item.conflictServerRecord ?? {}, null, 2)}
                            </pre>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            onClick={() =>
                              void resolveConflictKeepLocal(item.actionId).then(() =>
                                toast.success('Applied your local version to Cloud.')
                              )
                            }
                          >
                            Keep My Draft
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              void resolveConflictAcceptCloud(item.actionId).then(() =>
                                toast.info('Accepted Cloud version.')
                              )
                            }
                          >
                            Accept Cloud Version
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex justify-end">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            void discardFailedSyncItem(item.actionId).then(() =>
                              toast.info('Removed item from outbox.')
                            )
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Discard
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
