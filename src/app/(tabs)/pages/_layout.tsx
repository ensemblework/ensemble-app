import { Stack } from 'expo-router';

import { useAdaptive } from '@/components/adaptive';
import { SplitView, useSplitStackOptions } from '@/components/split-view';
import { PagesListScreen } from '@/screens/pages/pages-list';

/**
 * The tab's root stays under any screen another area opens in this tab (as
 * Today's Runs link and Needs me's Open thread do), so back always reaches it.
 * Callers from another tab or a modal pass `withAnchor: true`.
 */
export const unstable_settings = { anchor: 'index' };

/**
 * On an iPad the pages, boards and projects sit beside the open one (`SplitView`, docs/SYSTEM_DESIGN.md §3).
 * The floating tab bar steps aside while an open page needs the top row (`clearsTabBar`): with the list put
 * away the page is full screen, and a page inside a board keeps its back button clear.
 *
 * A whiteboard is a canvas: on iOS 26 a swipe anywhere goes back by default, which would take a pan or a
 * stroke to the right, so it goes back only from the screen's edge (`fullScreenGestureEnabled: false`), and on
 * a phone not by a swipe at all (a stroke can start at the edge): the header's back button stays.
 */
export default function PagesStack() {
  const screenOptions = useSplitStackOptions('pages');
  const { split } = useAdaptive();
  return (
    <SplitView tab="pages" root="/pages" sidebar={<PagesListScreen />} clearsTabBar>
      <Stack screenOptions={screenOptions}>
        <Stack.Screen name="whiteboard/[whiteboardId]" options={split ? { fullScreenGestureEnabled: false } : { fullScreenGestureEnabled: false, gestureEnabled: false }} />
        {/* A finger drawing on a diagram (Draw) is not a swipe back. */}
        <Stack.Screen name="diagram/[diagramId]" options={{ fullScreenGestureEnabled: false }} />
      </Stack>
    </SplitView>
  );
}
