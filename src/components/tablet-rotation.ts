import * as ScreenOrientation from 'expo-screen-orientation';
import { useEffect } from 'react';
import { useWindowDimensions } from 'react-native';

/** A window whose shorter side is at least this wide is a tablet's: it may turn every way. */
export const TABLET_SHORT_SIDE = 600;

/** Every way for a tablet-sized window; upright for a phone-sized one. */
export function orientationFor(width: number, height: number): 'any' | 'portrait' {
  return Math.min(width, height) >= TABLET_SHORT_SIDE ? 'any' : 'portrait';
}

/**
 * Phones stay upright; tablets turn every way. Decided from the window, not
 * the device, and again whenever the window changes, so an Android foldable
 * opened to its large screen turns, and folded back is a phone again.
 *
 * What it changes: an Android tablet (the manifest says portrait), and a
 * phone. On an iPad, iPadOS ignores an app's orientation lock while the app
 * supports Split View and Stage Manager, as Expo Go and a native build of this
 * app do (`ios.requireFullScreen` stays unset): an iPad turns every way and
 * the layout follows its window (src/components/adaptive.ts).
 */
export function useTabletRotation() {
  const { width, height } = useWindowDimensions();
  const want = orientationFor(width, height);
  useEffect(() => {
    if (process.env.EXPO_OS === 'web') return;
    const lock = want === 'any' ? ScreenOrientation.OrientationLock.DEFAULT : ScreenOrientation.OrientationLock.PORTRAIT_UP;
    ScreenOrientation.lockAsync(lock).catch(() => undefined);
  }, [want]);
}
