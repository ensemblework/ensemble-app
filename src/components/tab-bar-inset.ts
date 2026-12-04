import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { space } from '@/theme';

/**
 * How far from the bottom of a tab's root screen something floats so it sits
 * `gap` points above the tab bar: the Agents composer and the Chats search
 * capsule (both 14 pt above the bar in the mockups).
 *
 * - iOS: expo-router's `NativeTabs` wraps each tab's content in its own
 *   `SafeAreaProvider` inside the tab's view controller
 *   (`native-tabs/NativeTabsView.ios.js`). UIKit gives a tab's view a bottom
 *   safe area that covers the tab bar (the floating glass bar on iOS 26 too)
 *   and the home indicator, so the inset already holds the bar. Adding the
 *   bar's height again would float the control a bar too high.
 * - Android: the tab's content sits in react-native-screens' `SafeAreaView`
 *   with the bottom edge applied, for the tab bar and the navigation bar
 *   (`NativeTabsView.android.js`). The screen already ends above the bar, and
 *   `useSafeAreaInsets` there reads the window's insets, which would count the
 *   navigation bar twice. Nothing is added.
 * - Web (preview only): the tab bar is not over the screen; nothing is added.
 */
export function aboveTabBar(os: string, safeBottom: number, gap: number): number {
  return (os === 'ios' ? safeBottom : 0) + gap;
}

/** `aboveTabBar` for this phone. Use it only on a tab's root screen, where the tab bar shows. */
export function useAboveTabBar(gap: number = space.md): number {
  const insets = useSafeAreaInsets();
  return aboveTabBar(Platform.OS, insets.bottom, gap);
}
