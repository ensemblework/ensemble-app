import { useLocalSearchParams } from 'expo-router';

import { PinnedScreen } from '@/screens/node-profiles/pinned-screen';

export default function CrewPinnedRoute() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  return <PinnedScreen roomId={roomId} />;
}
