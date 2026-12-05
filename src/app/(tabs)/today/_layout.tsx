import { Stack } from 'expo-router';

import { tabStackScreenOptions } from '@/components/tab-stack-options';

/**
 * The tab's root stays under any screen another area opens in this tab (as
 * Today's Runs link and Needs me's Open thread do), so back always reaches it.
 * Callers from another tab or a modal pass `withAnchor: true`.
 */
export const unstable_settings = { anchor: 'index' };

export default function TodayStack() {
  return <Stack screenOptions={tabStackScreenOptions} />;
}
