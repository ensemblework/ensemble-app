import { useHeaderHeight } from 'expo-router/react-navigation';

/**
 * How much of a screen's top the native header covers, for content that pads
 * itself below the header (a thread's tabs, a chat's list, a board, a profile).
 *
 * - iOS: the header floats over the content (`headerTransparent` in
 *   `tabStackOptions`), so this is its height.
 * - Android and the web preview: the header is opaque and the screen starts
 *   below it, so 0.
 *
 * Use this, not `useHeaderHeight`, for that padding.
 */
export function useHeaderOverlap(): number {
  const height = useHeaderHeight();
  return process.env.EXPO_OS === 'ios' ? height : 0;
}
