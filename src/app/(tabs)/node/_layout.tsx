import { Stack } from 'expo-router';

import { tabStackScreenOptions } from '@/components/tab-stack-options';

/**
 * The tab's root stays under any screen another area opens in this tab (as
 * Today's Runs link and Needs me's Open thread do), so back always reaches it.
 * Callers from another tab or a modal pass `withAnchor: true`.
 */
export const unstable_settings = { anchor: 'index' };

export default function NodeStack() {
  return (
    <Stack screenOptions={tabStackScreenOptions}>
      {/* Node create + profiles: the two edit sheets open over their profile. */}
      <Stack.Screen name="crew/[roomId]/edit" options={{ presentation: 'formSheet', headerShown: false, sheetAllowedDetents: [0.7], sheetGrabberVisible: true }} />
      <Stack.Screen name="node-profile/[nodeId]/edit" options={{ presentation: 'formSheet', headerShown: false, sheetAllowedDetents: [0.92], sheetGrabberVisible: true }} />
      {/* Node chats: back only from the screen's edge, so a sideways swipe on a table, code or images scrolls it (iOS 26 goes back on a swipe anywhere). */}
      <Stack.Screen name="[roomId]" options={{ fullScreenGestureEnabled: false }} />
      {/* Node chats: Search floats over the chats as a glass card (design/04-node/02-search.png). */}
      <Stack.Screen name="search" options={{ presentation: 'transparentModal', animation: 'fade', headerShown: false, contentStyle: { backgroundColor: 'transparent' } }} />
    </Stack>
  );
}
