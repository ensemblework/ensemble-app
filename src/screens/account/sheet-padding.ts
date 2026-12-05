import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { space } from '@/theme';

/**
 * Bottom padding for a sheet that is as tall as its content (`fitToContents`).
 * On iOS the sheet already adds the home-indicator space under the content, so
 * adding the safe-area inset too would leave a gap at the bottom. Android's
 * sheet reaches the screen edge, so it keeps clear of the navigation bar.
 */
export function useSheetBottomPadding(): number {
  const insets = useSafeAreaInsets();
  return space.lg + (process.env.EXPO_OS === 'ios' ? 0 : insets.bottom);
}
