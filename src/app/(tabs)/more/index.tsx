import { useAdaptive } from '@/components/adaptive';
import { SplitPlaceholder, useTabStackHandle } from '@/components/split-view';
import { MoreScreen } from '@/screens/more';

/** On an iPad the More list sits beside this screen (see `_layout.tsx`), as in iPad Settings. */
export default function MoreRoute() {
  const { split } = useAdaptive();
  // Lets links from outside the list (Today, Needs me, a sheet) reach this tab's Stack (`openInTab`).
  useTabStackHandle('more');
  return split ? <SplitPlaceholder title="Nothing open" body="Choose Runs, Routines, Metrics, Files or Weekly recap." /> : <MoreScreen />;
}
