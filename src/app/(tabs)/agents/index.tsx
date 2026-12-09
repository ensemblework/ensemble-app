import { useAdaptive } from '@/components/adaptive';
import { SplitPlaceholder, useTabStackHandle } from '@/components/split-view';
import { AgentsHomeScreen } from '@/screens/agents/home';

/** On an iPad the threads sit beside this screen (see `_layout.tsx`), which then waits for a thread to open. */
export default function AgentsRoute() {
  const { split } = useAdaptive();
  // Lets links from outside the list (Today, Needs me, a sheet) reach this tab's Stack (`openInTab`).
  useTabStackHandle('agents');
  return split ? <SplitPlaceholder title="No thread open" body="Choose a thread, or ask an agent to start one." /> : <AgentsHomeScreen />;
}
