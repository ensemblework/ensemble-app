import type { ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { colors, radius } from '@/theme';

import { CARD_MARGIN, modalCardFor, type ModalCard } from './modal-card';

export { modalCardFor, type ModalCard };

/** `modalCardFor` this window. Re-renders on rotation and when the keyboard resizes the window. */
export function useModalCard(): ModalCard | null {
  const { width, height } = useWindowDimensions();
  return modalCardFor(process.env.EXPO_OS ?? '', width, height);
}

/** Root Stack options for a modal that becomes a card on an Android tablet (`ModalFrame` draws it). */
export function modalCardOptions(card: boolean, background: string, paddingTop: number) {
  return card
    ? ({ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } } as const)
    : ({ presentation: 'modal', contentStyle: { backgroundColor: background, paddingTop } } as const);
}

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * A modal's whole content: as it is everywhere but an Android tablet, where
 * it sits in a rounded card over the dimmed screen. Inside the card the
 * window's safe areas don't apply (the card keeps clear of the status and
 * navigation bars), so its screens read no insets and add no padding for them.
 * A tap beside the card does nothing: each modal has its own Close, which
 * asks first when something typed would be lost.
 */
export function ModalFrame({ background, children }: { background: string; children: ReactNode }) {
  const card = useModalCard();
  // The keyboard covers the window without resizing it (Android draws edge to edge), so the card moves up and gets shorter.
  const keyboard = useKeyboardState((state) => (state.isVisible ? state.height : 0));
  const { height: windowHeight } = useWindowDimensions();
  if (!card) return children;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: keyboard, backgroundColor: colors.dim }}>
      <View
        style={{
          width: card.width,
          height: keyboard ? Math.min(card.height, windowHeight - keyboard - CARD_MARGIN) : card.height,
          borderRadius: radius.xl,
          borderCurve: 'continuous',
          overflow: 'hidden',
          backgroundColor: background,
          borderWidth: 1,
          borderColor: colors.glassLine,
        }}>
        <SafeAreaInsetsContext.Provider value={NO_INSETS}>{children}</SafeAreaInsetsContext.Provider>
      </View>
    </View>
  );
}
