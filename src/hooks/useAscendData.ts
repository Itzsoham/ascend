import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLiveQuery } from 'dexie-react-hooks';

import {
  ascendClient,
  getAscendTransportMode,
  loadLocalAscendSnapshot,
  type AscendSnapshot,
} from '@/data/repositories/ascendClient';
import { fetchBootstrapSnapshot } from '@/data/cloud/cloudApiClient';
import { ASCEND_BOOTSTRAP_QUERY_KEY } from '@/lib/queryClient';

export interface UseAscendDataResult {
  data: AscendSnapshot | undefined;
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

interface QueryEnvelope {
  snapshot?: AscendSnapshot;
  error?: Error;
}

export function useAscendData(enabled = true): UseAscendDataResult {
  const isCloud = getAscendTransportMode() === 'cloud';
  const [bootError, setBootError] = useState<Error | null>(null);

  useEffect(() => {
    if (isCloud || !enabled) return;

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
  }, [isCloud, enabled]);

  const cloudQuery = useQuery<AscendSnapshot, Error>({
    queryKey: ASCEND_BOOTSTRAP_QUERY_KEY,
    queryFn: fetchBootstrapSnapshot,
    enabled: isCloud && enabled,
  });

  const localEnvelope = useLiveQuery<QueryEnvelope | null>(async () => {
    if (isCloud || !enabled) return null;
    try {
      const snapshot = await loadLocalAscendSnapshot();
      return { snapshot };
    } catch (err) {
      return {
        error: err instanceof Error ? err : new Error('Unable to read local IndexedDB storage.'),
      };
    }
  }, [isCloud, enabled]);

  if (isCloud) {
    return {
      data: cloudQuery.data,
      isLoading: enabled ? cloudQuery.isPending : false,
      error: cloudQuery.error ?? null,
      refetch: async () => {
        await cloudQuery.refetch();
      },
    };
  }

  const activeError = bootError ?? localEnvelope?.error ?? null;

  return {
    data: localEnvelope?.snapshot,
    isLoading: enabled && localEnvelope === undefined && activeError === null,
    error: activeError,
    refetch: async () => {
      await loadLocalAscendSnapshot();
    },
  };
}
