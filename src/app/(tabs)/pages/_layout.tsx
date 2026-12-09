import { Stack } from 'expo-router';

import { SplitView, useSplitStackOptions } from '@/components/split-view';
import { PagesListScreen } from '@/screens/pages/pages-list';

/**
 * The tab's root stays under any screen another area opens in this tab (as
 * Today's Runs link and Needs me's Open thread do), so back always reaches it.
 * Callers from another tab or a modal pass `withAnchor: true`.
 */
export const unstable_settings = { anchor: 'index' };

/** On an iPad the pages, boards and projects sit beside the open one (`SplitView`, docs/SYSTEM_DESIGN.md §3). */
export default function PagesStack() {
  const screenOptions = useSplitStackOptions('pages');
  return (
    <SplitView tab="pages" root="/pages" sidebar={<PagesListScreen />}>
      <Stack screenOptions={screenOptions} />
    </SplitView>
  );
}
