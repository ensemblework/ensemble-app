import { useLocalSearchParams } from 'expo-router';

import { ChatScreen } from '@/screens/node-chats/chat-screen';

export default function NodeOrCrewChatRoute() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  return <ChatScreen roomId={roomId} />;
}
