import { useLocalSearchParams } from 'expo-router';

import { NodeCapturesScreen } from '@/screens/node-profiles/node-captures-screen';

export default function NodeCapturesRoute() {
  const { nodeId } = useLocalSearchParams<{ nodeId: string }>();
  return <NodeCapturesScreen nodeId={nodeId} />;
}
