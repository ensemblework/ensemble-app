import type { PressableStateCallbackType, ViewStyle } from 'react-native';

import { colors, size } from '@/theme';

/**
 * How the app's own buttons, rows, cards and chips answer a touch: they dim
 * while held, on every platform, as the lists that already did (Chats, a
 * trace row, Copy). Before, many of them showed nothing at all, so a tap read
 * as missed and was tried again. `style={(state) => [base, pressFeedback(state)]}`.
 */
export function pressFeedback({ pressed }: PressableStateCallbackType): ViewStyle | null {
  return pressed ? { opacity: 0.6 } : null;
}

/** Android: the round glass buttons also ripple, inside their circle, as Material buttons do. */
export const roundRipple = process.env.EXPO_OS === 'android' ? { color: colors.glassLine, borderless: true, radius: size.iconButton / 2 } : undefined;
