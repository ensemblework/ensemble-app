import { Stack } from 'expo-router';

import { SplitView, useSplitStackOptions } from '@/components/split-view';
import { ChatsScreen } from '@/screens/node-chats/chats-screen';

/**
 * The tab's root stays under any screen another area opens in this tab (as
 * Today's Runs link and Needs me's Open thread do), so back always reaches it.
 * Callers from another tab or a modal pass `withAnchor: true`.
 */
export const unstable_settings = { anchor: 'index' };

/**
 * Edit node and New routine ask before closing with something typed. On
 * Android a form sheet can always be swiped away (react-native-screens ignores
 * `preventNativeDismiss` there), so there they open as a full screen, closed
 * with their X or the Back button, which ask first; the iPhone keeps the sheet.
 */
const GUARDED_SHEET =
  process.env.EXPO_OS === 'android'
    ? { presentation: 'card' as const, headerShown: false }
    : { presentation: 'formSheet' as const, headerShown: false, sheetAllowedDetents: [0.92], sheetGrabberVisible: true };

/** Search floats over the chats: on an iPad it doesn't count as an open chat. */
const NODE_OVERLAYS = ['search'];

/** On an iPad the chats sit beside the open chat (`SplitView`, docs/SYSTEM_DESIGN.md §3). */
export default function NodeStack() {
  const screenOptions = useSplitStackOptions('node');
  return (
    <SplitView tab="node" root="/node" sidebar={<ChatsScreen />} overlays={NODE_OVERLAYS}>
      <Stack screenOptions={screenOptions}>
        {/* Node create + profiles: the two edit sheets open over their profile. */}
        <Stack.Screen name="crew/[roomId]/edit" options={{ presentation: 'formSheet', headerShown: false, sheetAllowedDetents: [0.7], sheetGrabberVisible: true }} />
        <Stack.Screen name="node-profile/[nodeId]/edit" options={GUARDED_SHEET} />
        {/* Node settings: New routine opens over Routines. */}
        <Stack.Screen name="node-profile/[nodeId]/new-routine" options={GUARDED_SHEET} />
        {/* Node chats: back only from the screen's edge, so a sideways swipe on a table, code or images scrolls it (iOS 26 goes back on a swipe anywhere). */}
        <Stack.Screen name="[roomId]" options={{ fullScreenGestureEnabled: false }} />
        {/* Node chats: Search floats over the chats as a glass card (design/04-node/02-search.png). */}
        <Stack.Screen name="search" options={{ presentation: 'transparentModal', animation: 'fade', headerShown: false, contentStyle: { backgroundColor: 'transparent' } }} />
      </Stack>
    </SplitView>
  );
}
