import type { ReactNode } from 'react';
import { Modal } from 'react-native';
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';

import { ModalFrame, useModalCard } from '@/components/modal-frame';

const NO_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * The window's safe areas for a `SheetModal`'s content: none on an Android
 * tablet, where the content sits in a card clear of the status and navigation
 * bars. Read it where the sheet reads its insets, outside the modal too.
 */
export function useSheetModalInsets(): EdgeInsets {
  const insets = useSafeAreaInsets();
  return useModalCard() ? NO_INSETS : insets;
}

type Props = {
  visible: boolean;
  onRequestClose: () => void;
  /** The sheet's own background, for the card on an Android tablet. */
  background: string;
  children: ReactNode;
};

/**
 * A sheet over the whole screen (React Native's `Modal` as a page sheet): a
 * centred page sheet on an iPad, a sheet from the bottom on a phone, and on an
 * Android tablet, which would draw it edge to edge, a rounded card over the
 * dimmed screen like the root modals (`ModalFrame`, docs/SYSTEM_DESIGN.md §3).
 */
export function SheetModal({ visible, onRequestClose, background, children }: Props) {
  const card = useModalCard() !== null;
  if (card) {
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose} statusBarTranslucent>
        <ModalFrame background={background}>{children}</ModalFrame>
      </Modal>
    );
  }
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onRequestClose}>
      {children}
    </Modal>
  );
}
