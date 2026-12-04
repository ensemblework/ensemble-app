import { useLocalSearchParams } from 'expo-router';

import { CrewEditScreen } from '@/screens/node-profiles/crew-edit-screen';

export default function EditCrewRoute() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  return <CrewEditScreen roomId={roomId} />;
}
