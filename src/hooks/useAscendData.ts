import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import {
  ascendClient,
  loadAscendSnapshot,
  type AscendSnapshot,
} from '@/data/repositories/ascendClient';

export interface UseAscendDataResult {
  data: AscendSnapshot | undefined;
  isLoading: boolean;
  error: Error | null;
}

interface QueryEnvelope {
  snapshot?: AscendSnapshot;
  error?: Error;
}

export function useAscendData(): UseAscendDataResult {
  const [bootError, setBootError] = useState<Error | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof window.indexedDB === 'undefined') {
      setBootError(
        new Error(
          'IndexedDB is unavailable in this browser context. Local persistence cannot initialize.'
        )
      );
      return;
    }

    let cancelled = false;
    void ascendClient.ensureDefaults().catch((err) => {
      if (cancelled) return;
      setBootError(
        err instanceof Error ? err : new Error('Unable to initialize local IndexedDB defaults.')
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const envelope = useLiveQuery<QueryEnvelope>(async () => {
    try {
      const snapshot = await loadAscendSnapshot();
      return { snapshot };
    } catch (err) {
      return {
        error: err instanceof Error ? err : new Error('Unable to read local IndexedDB storage.'),
      };
    }
  }, []);

  const activeError = bootError ?? envelope?.error ?? null;

  return {
    data: envelope?.snapshot,
    isLoading: envelope === undefined && activeError === null,
    error: activeError,
  };
}
