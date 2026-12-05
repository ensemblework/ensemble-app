import { Stack } from 'expo-router';
import type { ComponentProps } from 'react';

import { colors } from '@/theme';

type StackOptions = Exclude<ComponentProps<typeof Stack>['screenOptions'], (...args: never[]) => unknown>;
type ScreenOptions = NonNullable<ComponentProps<typeof Stack.Screen>['options']>;

/**
 * Header defaults for every tab's Stack. Native headers on iOS 26 draw bar
 * buttons as liquid-glass circles, matching the designs' 44 pt glass buttons.
 * Root tab screens hide the title (they draw a large title in content, as in
 * the mockups); pushed screens set their own title or a header capsule.
 * Back is the native back button (chevron only), so the edge swipe works too.
 *
 * Android: the header is opaque (the screen colour) and screens start below
 * it. Android has no `contentInsetAdjustmentBehavior`, so scroll views would
 * start under a see-through header. Content that pads itself below the header
 * uses `useHeaderOverlap` (0 on Android).
 */
const opaqueHeader = process.env.EXPO_OS === 'android';

export const tabStackOptions: StackOptions = {
  headerTransparent: !opaqueHeader,
  ...(opaqueHeader ? { headerStyle: { backgroundColor: colors.bg } } : null),
  headerShadowVisible: false,
  headerTintColor: colors.tx,
  headerTitle: '',
  headerBackButtonDisplayMode: 'minimal',
  contentStyle: { backgroundColor: colors.bg },
};

/**
 * A screen you drill into from over the tabs (Settings and its pages, Needs me
 * and a request, Pair a computer): it slides in from the side with the native
 * back button, as in iPhone Settings. Set here, in the layout, never from the
 * screen, so the header never appears or disappears after the screen mounts.
 */
export const pushOptions: ScreenOptions = {
  ...tabStackOptions,
  headerShown: true,
  presentation: 'card',
};

/**
 * A quick sheet from the bottom (the account sheet, Sign out): the grabber, as
 * tall as its content, on the sheet colour. The screen draws a Close or Cancel
 * button as well: a sheet is never left with only a swipe to get out.
 */
export const sheetOptions: ScreenOptions = {
  presentation: 'formSheet',
  headerShown: false,
  sheetGrabberVisible: true,
  sheetAllowedDetents: 'fitToContents',
  contentStyle: { backgroundColor: colors.sheet },
};
