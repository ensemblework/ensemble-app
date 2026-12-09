import { Stack } from 'expo-router';

import { SplitView, useSplitStackOptions } from '@/components/split-view';
import { MoreScreen } from '@/screens/more';

/**
 * The tab's root stays under any screen another area opens in this tab (as
 * Today's Runs link and Needs me's Open thread do), so back always reaches it.
 * Callers from another tab or a modal pass `withAnchor: true`.
 */
export const unstable_settings = { anchor: 'index' };

/** On an iPad the More list sits beside the open screen, as in iPad Settings (`SplitView`, docs/SYSTEM_DESIGN.md §3). */
export default function MoreStack() {
  const screenOptions = useSplitStackOptions('more');
  return (
    <SplitView tab="more" root="/more" sidebar={<MoreScreen />}>
      <Stack screenOptions={screenOptions} />
    </SplitView>
  );
}
