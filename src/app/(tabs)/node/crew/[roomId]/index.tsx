import { useLocalSearchParams } from 'expo-router';

import { CrewProfileScreen } from '@/screens/node-profiles/crew-profile-screen';

export default function CrewProfileRoute() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  return <CrewProfileScreen roomId={roomId} />;
}
