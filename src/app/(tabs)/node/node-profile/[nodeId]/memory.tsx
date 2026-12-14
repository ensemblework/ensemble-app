import { useLocalSearchParams } from 'expo-router';

import { NodeMemoryScreen } from '@/screens/node-profiles/node-memory-screen';

export default function NodeMemoryRoute() {
  const { nodeId } = useLocalSearchParams<{ nodeId: string }>();
  return <NodeMemoryScreen nodeId={nodeId} />;
}
