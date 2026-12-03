import { QueryClient } from '@tanstack/react-query';

import { ApiError } from './client';

/**
 * One QueryClient for the whole app. Server data lives in TanStack Query;
 * live events (see `src/api/sse.ts`) invalidate or patch these caches, the
 * same way the Ensemble web app does.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failures, error) => !(error instanceof ApiError && error.status < 500) && failures < 2,
    },
  },
});
