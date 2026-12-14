import { useLocalSearchParams } from 'expo-router';

import { PinnedScreen } from '@/screens/node-profiles/pinned-screen';

export default function NodePinnedRoute() {
  const { nodeId } = useLocalSearchParams<{ nodeId: string }>();
  return <PinnedScreen nodeId={nodeId} />;
}
