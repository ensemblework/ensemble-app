import { useLocalSearchParams } from 'expo-router';

import { NewRoutineScreen } from '@/screens/node-profiles/new-routine-screen';

export default function CrewNewRoutineRoute() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  return <NewRoutineScreen roomId={roomId} />;
}
