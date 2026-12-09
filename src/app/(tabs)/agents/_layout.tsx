import { Stack } from 'expo-router';

import { SplitView, useSplitStackOptions } from '@/components/split-view';
import { AgentsHomeScreen } from '@/screens/agents/home';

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
 *
 * On an iPad the threads sit beside the open thread (`SplitView`).
 */
export default function AgentsStack() {
  const screenOptions = useSplitStackOptions('agents');
  return (
    <SplitView tab="agents" root="/agents" sidebar={<AgentsHomeScreen />}>
      <Stack screenOptions={screenOptions}>
        <Stack.Screen name="index" />
        <Stack.Screen name="[threadId]" options={{ fullScreenGestureEnabled: false }} />
      </Stack>
    </SplitView>
  );
}
