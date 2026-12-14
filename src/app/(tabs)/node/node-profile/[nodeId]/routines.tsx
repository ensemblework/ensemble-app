import { useLocalSearchParams } from 'expo-router';

import { RoutinesScreen } from '@/screens/node-profiles/routines-screen';

export default function NodeRoutinesRoute() {
  const { nodeId } = useLocalSearchParams<{ nodeId: string }>();
  return <RoutinesScreen nodeId={nodeId} />;
}
