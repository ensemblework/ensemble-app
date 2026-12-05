import { useLocalSearchParams } from 'expo-router';

import { AssignScreen } from '@/screens/assign';

/**
 * Assign to an agent: run profiles first, then the custom options (`src/screens/assign`).
 * A page sheet over the screen that opened it: `router.push({ pathname: '/assign', params: { taskId } })`.
 */
export default function AssignRoute() {
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  return <AssignScreen taskId={typeof taskId === 'string' ? taskId : ''} />;
}
