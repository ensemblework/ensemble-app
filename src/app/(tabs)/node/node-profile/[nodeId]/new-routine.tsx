import { useLocalSearchParams } from 'expo-router';

import { NewRoutineScreen } from '@/screens/node-profiles/new-routine-screen';

export default function NodeNewRoutineRoute() {
  const { nodeId } = useLocalSearchParams<{ nodeId: string }>();
  return <NewRoutineScreen nodeId={nodeId} />;
}
