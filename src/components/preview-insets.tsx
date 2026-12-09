import type { ReactNode } from 'react';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAdaptive } from '@/components/adaptive';

/** The status bar and home indicator (pt) of an iPad, and of the iPhone the 393 × 852 preview stands for. The browser has none. */
const IPAD = { top: 24, bottom: 20 };
const IPHONE = { top: 59, bottom: 34 };
/** The margin iOS gives bar buttons; the web header places its buttons by the side insets instead. */
const BAR_MARGIN = 16;
/** Where the web preview's floating tab bar ends (expo-router draws it 24 pt from the top, 40 pt tall), and a gap under it. */
const WEB_TAB_BAR_BOTTOM = 24 + 40 + 8;

/**
 * The web preview has no safe areas, and its tab bar floats over the top of
 * every tab. So a screenshot shows what the device shows, the preview takes a
 * device's insets: an iPad's status bar and home indicator from split width
 * (`breakpoints.split`), an iPhone's below it, and under the tabs (`tabBar`)
 * the content starts below the preview's tab bar, as it starts below
 * iPadOS's floating tab bar. The side insets stand in for the margin iOS
 * gives bar buttons (no screen reads them). Web only: iOS and Android get the
 * real insets from the system.
 */
export function PreviewInsets({ tabBar = false, children }: { tabBar?: boolean; children: ReactNode }) {
  if (process.env.EXPO_OS !== 'web') return children;
  return <WebInsets tabBar={tabBar}>{children}</WebInsets>;
}

function WebInsets({ tabBar, children }: { tabBar: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const device = useAdaptive().split ? IPAD : IPHONE;
  const top = tabBar ? Math.max(device.top, WEB_TAB_BAR_BOTTOM) : device.top;
  const value = { top: Math.max(insets.top, top), bottom: Math.max(insets.bottom, device.bottom), left: Math.max(insets.left, BAR_MARGIN), right: Math.max(insets.right, BAR_MARGIN) };
  return <SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>;
}
