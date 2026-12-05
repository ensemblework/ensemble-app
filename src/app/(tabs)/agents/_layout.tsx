import { Stack } from 'expo-router';

import { tabStackScreenOptions } from '@/components/tab-stack-options';
import { colors } from '@/theme';

/**
 * The tab's root stays under any screen another area opens in this tab (as
 * Today's Runs link and Needs me's Open thread do), so back always reaches it.
 * Callers from another tab or a modal pass `withAnchor: true`.
 */
export const unstable_settings = { anchor: 'index' };

/**
 * Agents home, a thread, and Changes review, which opens over the thread as a
 * modal with a solid header (Close on the left, View PR on the right, set by
 * the screen). Header visibility is set here, never from the screen
 * (docs/SYSTEM_DESIGN.md §3): toggling it inside a modal remounts the screen.
 */
export default function AgentsStack() {
  return (
    <Stack screenOptions={tabStackScreenOptions}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[threadId]" />
      <Stack.Screen
        name="changes/[threadId]"
        options={{ presentation: 'modal', headerShown: true, headerTransparent: false, headerStyle: { backgroundColor: colors.bg }, headerTitle: 'Changes', headerTitleAlign: 'center' }}
      />
    </Stack>
  );
}
