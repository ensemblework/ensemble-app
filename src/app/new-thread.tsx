import { ModalFrame } from '@/components/modal-frame';
import { NewThreadScreen } from '@/screens/agents/new-thread';
import { colors } from '@/theme';

export default function NewThreadRoute() {
  return (
    <ModalFrame background={colors.sheet}>
      <NewThreadScreen />
    </ModalFrame>
  );
}
