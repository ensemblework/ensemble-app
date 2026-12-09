import { useAdaptive } from '@/components/adaptive';
import { SplitPlaceholder, useTabStackHandle } from '@/components/split-view';
import { ChatsScreen } from '@/screens/node-chats/chats-screen';

/** On an iPad the chats sit beside this screen (see `_layout.tsx`), which then waits for a chat to open. */
export default function ChatsRoute() {
  const { split } = useAdaptive();
  // Lets links from outside the list (Today, Needs me, a sheet) reach this tab's Stack (`openInTab`).
  useTabStackHandle('node');
  return split ? <SplitPlaceholder title="No chat open" body="Choose a chat, or make a node or crew with +." /> : <ChatsScreen />;
}
