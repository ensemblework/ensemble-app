import { Stack } from 'expo-router';

import { tabStackOptions } from '@/components/tab-stack-options';

/**
 * The tab's root stays under any screen another area opens in this tab (as
 * Today's Runs link and Needs me's Open thread do), so back always reaches it.
 * Callers from another tab or a modal pass `withAnchor: true`.
 */
export const unstable_settings = { anchor: 'index' };

/** Agents home, a thread, and Changes review, which opens over the thread. */
export default function AgentsStack() {
  return (
    <Stack screenOptions={tabStackOptions}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[threadId]" />
      <Stack.Screen name="changes/[threadId]" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
