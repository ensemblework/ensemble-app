import { useLocalSearchParams } from 'expo-router';

import { NodePermissionsScreen } from '@/screens/node-profiles/node-permissions-screen';

export default function NodePermissionsRoute() {
  const { nodeId } = useLocalSearchParams<{ nodeId: string }>();
  return <NodePermissionsScreen nodeId={nodeId} />;
}
