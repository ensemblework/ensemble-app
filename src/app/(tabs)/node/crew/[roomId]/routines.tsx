import { useLocalSearchParams } from 'expo-router';

import { RoutinesScreen } from '@/screens/node-profiles/routines-screen';

export default function CrewRoutinesRoute() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  return <RoutinesScreen roomId={roomId} />;
}
