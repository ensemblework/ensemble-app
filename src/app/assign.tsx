import { useLocalSearchParams } from 'expo-router';

import { ModalFrame } from '@/components/modal-frame';
import { AssignScreen } from '@/screens/assign';
import { colors } from '@/theme';

/**
 * Assign to an agent: run profiles first, then the custom options (`src/screens/assign`).
 * A page sheet over the screen that opened it: `router.push({ pathname: '/assign', params: { taskId } })`.
 */
export default function AssignRoute() {
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  return (
    <ModalFrame background={colors.sheet}>
      <AssignScreen taskId={typeof taskId === 'string' ? taskId : ''} />
    </ModalFrame>
  );
}
