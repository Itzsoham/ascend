import { QueryClient } from '@tanstack/react-query';

export const ASCEND_BOOTSTRAP_QUERY_KEY = ['ascend', 'bootstrap'] as const;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 1000 * 60 * 10,
      retry: 1,
      refetchOnWindowFocus: true,
    },
    mutations: {
      retry: 0,
    },
  },
});

export async function invalidateCloudSnapshot(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ASCEND_BOOTSTRAP_QUERY_KEY });
}
