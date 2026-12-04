import { useLocalSearchParams } from 'expo-router';

import { NodeEditScreen } from '@/screens/node-profiles/node-edit-screen';

export default function EditNodeRoute() {
  const { nodeId, focus } = useLocalSearchParams<{ nodeId: string; focus?: string }>();
  return <NodeEditScreen nodeId={nodeId} focus={focus} />;
}
