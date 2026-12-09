import { useAdaptive } from '@/components/adaptive';
import { SplitPlaceholder, useTabStackHandle } from '@/components/split-view';
import { PagesListScreen } from '@/screens/pages/pages-list';

/** On an iPad the pages, boards and projects sit beside this screen (see `_layout.tsx`), which then waits for one to open. */
export default function PagesAndBoardsRoute() {
  const { split } = useAdaptive();
  // Lets links from outside the list (Today, Needs me, a sheet) reach this tab's Stack (`openInTab`).
  useTabStackHandle('pages');
  return split ? <SplitPlaceholder title="Nothing open" body="Choose a page, board or project." /> : <PagesListScreen />;
}
