import { useLocalSearchParams } from 'expo-router';

import { BoardScreen } from '@/screens/pages/board-screen';

/** `/pages/board/ensemble` is the Ensemble board; any other id is a custom board. */
export default function BoardRoute() {
  const { boardId } = useLocalSearchParams<{ boardId: string }>();
  return <BoardScreen key={boardId} boardId={boardId} />;
}
