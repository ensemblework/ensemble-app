import { useLocalSearchParams } from 'expo-router';

import { CrewMembersScreen } from '@/screens/node-profiles/crew-members-screen';

export default function CrewMembersRoute() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  return <CrewMembersScreen roomId={roomId} />;
}
