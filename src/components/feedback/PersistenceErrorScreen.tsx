import { AlertOctagon } from 'lucide-react';

interface PersistenceErrorScreenProps {
  error: Error;
}

export function PersistenceErrorScreen({ error }: PersistenceErrorScreenProps) {
  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-lg flex-col justify-center p-6">
      <div className="ascend-panel p-6 space-y-4 border-[var(--status-danger)]">
        <div className="flex items-center gap-3">
          <AlertOctagon
            className="h-6 w-6 text-[var(--status-danger)] shrink-0"
            aria-hidden="true"
          />
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">
            Local Storage Unavailable
          </h1>
        </div>
        <p className="text-sm text-[var(--text-secondary)]">
          ASCEND stores your journey locally in browser IndexedDB. Persistence could not be
          initialized, so writes are halted to protect your data integrity.
        </p>
        <p className="rounded bg-[var(--surface-subtle)] p-3 text-xs font-mono-tabular text-[var(--status-danger)]">
          {error.message}
        </p>
        <p className="text-xs text-[var(--text-muted)]">
          Check that browser site storage is enabled, private browsing is not blocking IndexedDB,
          and sufficient disk space is available, then reload this page.
        </p>
      </div>
    </main>
  );
}
