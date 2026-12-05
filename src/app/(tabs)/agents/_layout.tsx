import { Stack } from 'expo-router';

import { tabStackScreenOptions } from '@/components/tab-stack-options';

/**
 * The tab's root stays under any screen another area opens in this tab (as
 * Today's Runs link and Needs me's Open thread do), so back always reaches it.
 * Callers from another tab or a modal pass `withAnchor: true`.
 */
export const unstable_settings = { anchor: 'index' };

/**
 * Agents home and a thread. Header visibility is set here, never from the
 * screen (docs/SYSTEM_DESIGN.md §3).
 *
 * A thread goes back only from the screen's edge (`fullScreenGestureEnabled:
 * false`): on iOS 26 a swipe anywhere goes back by default, which took the
 * sideways swipe of a table, a code block or an image strip.
 */
export default function AgentsStack() {
  return (
    <Stack screenOptions={tabStackScreenOptions}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[threadId]" options={{ fullScreenGestureEnabled: false }} />
    </Stack>
  );
}
