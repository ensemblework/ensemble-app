import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

type Props = {
  children: ReactNode;
  /**
   * Added to the keyboard's height while it is open (negative to take some
   * back, as when the composer's own bottom padding is already under it).
   */
  offset?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * A full-screen chat's body (the list and the composer) kept above the
 * keyboard: its bottom padding follows the keyboard frame by frame. For a
 * screen whose bottom is the screen's bottom (a thread or a chat, with no
 * tab bar), this is what `KeyboardAvoidingView behavior="padding"` does,
 * without its Reanimated dependency warning on the phone.
 */
export function KeyboardRoom({ children, offset = 0, style }: Props) {
  const { height, progress } = useReanimatedKeyboardAnimation();
  const pad = useAnimatedStyle(() => ({ paddingBottom: Math.max(0, Math.abs(height.value) + offset * progress.value) }));
  return <Animated.View style={[{ flex: 1 }, style, pad]}>{children}</Animated.View>;
}
