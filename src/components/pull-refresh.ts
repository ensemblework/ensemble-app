import { useState } from 'react';

import { colors } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * Whether a refresh failed. TanStack's `refetch()` resolves with the query's
 * result (`isError`) instead of throwing, and `Promise.allSettled` never
 * throws: both are looked into, as well as a plain rejection.
 */
function refreshFailed(result: unknown): boolean {
  if (Array.isArray(result)) return result.some((each) => refreshFailed(each));
  if (!result || typeof result !== 'object') return false;
  if ('status' in result && result.status === 'rejected') return true;
  if ('status' in result && result.status === 'fulfilled' && 'value' in result) return refreshFailed(result.value);
  return 'isError' in result && result.isError === true;
}

/**
 * Pull to refresh for a screen's scroll view or list: the spinner shows only
 * for the pull (not for live-event or background refetches). A crisp tick as
 * the pull goes far enough to refresh, a soft one when the new data is in, or an error buzz when it could not load. Spread it
 * into a `RefreshControl`: `refreshControl={<RefreshControl {...pull} />}`.
 */
export function usePullRefresh(load: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  function onRefresh() {
    setRefreshing(true);
    haptics.tick();
    load()
      .then(
        (result) => (refreshFailed(result) ? haptics.error() : haptics.select()),
        () => haptics.error(),
      )
      .finally(() => setRefreshing(false));
  }
  return { refreshing, onRefresh, tintColor: colors.tx2 };
}

export { refreshFailed };
