import { useLocalSearchParams } from 'expo-router';

import { WhiteboardScreen } from '@/screens/pages/whiteboard-screen';

/** A whiteboard: its canvas, beside the Pages list on an iPad. */
export default function WhiteboardRoute() {
  const { whiteboardId } = useLocalSearchParams<{ whiteboardId: string }>();
  return <WhiteboardScreen key={whiteboardId} whiteboardId={whiteboardId} />;
}
