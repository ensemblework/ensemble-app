import { useRef, type ComponentRef, type ReactNode } from 'react';
import { useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

type Props = {
  children: ReactNode;
  /**
   * Added to the padding while the keyboard is open (negative to take some
   * back, as when the composer's own bottom inset is already under it).
   */
  offset?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * A full-screen chat's body (the list and the composer) kept above the
 * keyboard: its bottom padding is how far the keyboard covers it, frame by
 * frame. This is `react-native-keyboard-controller`'s `KeyboardAvoidingView`
 * with `behavior="padding"` (the same sum: the view's bottom in the window
 * less the keyboard's top), without the Reanimated dependency warning that
 * view logs on the phone.
 */
export function KeyboardRoom({ children, offset = 0, style }: Props) {
  const { height, progress } = useReanimatedKeyboardAnimation();
  const { height: windowHeight } = useWindowDimensions();
  const box = useRef<ComponentRef<typeof View>>(null);
  // The view's bottom edge in the window; the window's bottom until it is measured.
  const bottom = useSharedValue(-1);
  const pad = useAnimatedStyle(() => {
    const keyboardTop = windowHeight - Math.abs(height.value);
    const covered = Math.max(0, (bottom.value < 0 ? windowHeight : bottom.value) - keyboardTop);
    return { paddingBottom: Math.max(0, covered + offset * progress.value) };
  });
  return (
    // Measured outside the padding, so the padding never moves what is measured.
    <View
      ref={box}
      collapsable={false}
      style={[{ flex: 1 }, style]}
      onLayout={() => box.current?.measureInWindow((_x, y, _width, frameHeight) => bottom.set(y + frameHeight))}>
      <Animated.View style={[{ flex: 1 }, pad]}>{children}</Animated.View>
    </View>
  );
}
