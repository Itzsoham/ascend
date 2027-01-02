import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

import { setAscendTransportModeForTesting } from '@/data/repositories/ascendClient';
import { resetAuthClientForTesting } from '@/lib/authClient';
import { queryClient } from '@/lib/queryClient';

afterEach(() => {
  cleanup();
  setAscendTransportModeForTesting(null);
  resetAuthClientForTesting();
  queryClient.clear();
  if (typeof window !== 'undefined' && window.location?.pathname !== '/') {
    window.history.replaceState({}, '', '/');
  }
});
