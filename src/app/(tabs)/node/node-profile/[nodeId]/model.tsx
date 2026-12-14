import { useLocalSearchParams } from 'expo-router';

import { NodeModelScreen } from '@/screens/node-profiles/node-model-screen';

export default function NodeModelRoute() {
  const { nodeId } = useLocalSearchParams<{ nodeId: string }>();
  return <NodeModelScreen nodeId={nodeId} />;
}
