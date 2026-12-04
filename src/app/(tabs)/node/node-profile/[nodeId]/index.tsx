import { useLocalSearchParams } from 'expo-router';

import { NodeProfileScreen } from '@/screens/node-profiles/node-profile-screen';

export default function NodeProfileRoute() {
  const { nodeId } = useLocalSearchParams<{ nodeId: string }>();
  return <NodeProfileScreen nodeId={nodeId} />;
}
