import { Stack } from 'expo-router';
import { createElement, type ComponentProps } from 'react';
import { Platform } from 'react-native';

import { AccountButton } from '@/components/account-button';
import { headerLeftButtons } from '@/components/header-buttons';
import { colors } from '@/theme';

type StackOptions = NonNullable<Exclude<ComponentProps<typeof Stack>['screenOptions'], (...args: never[]) => unknown>>;
type ScreenOptions = NonNullable<ComponentProps<typeof Stack.Screen>['options']>;

/**
 * Every stack's title is empty unless a screen sets one. React Navigation
 * falls back to `title`, then to the route's file name, whenever `headerTitle`
 * is a function that draws nothing (a capsule still loading): that is how a
 * page showed "[pageId]" as its title. With `title: ''` no screen can show a
 * route name, and the back button's long-press menu never lists one either.
 */
export const stackDefaults: StackOptions = {
  title: '',
  headerTitle: '',
};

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
 *
 * The web preview is drawn like Android: the browser has no
 * `contentInsetAdjustmentBehavior` either, so with a see-through header the
 * first lines of every screen sat under it in screenshots, which the iPhone
 * and iPad never show.
 */
const opaqueHeader = process.env.EXPO_OS !== 'ios';

/**
 * iOS 18 and older: a see-through header has no edge of its own, so a list
 * scrolled up ran behind the back button and the buttons at the top right and
 * the two read as one. Blur it, as Settings and Mail do. iOS 26 draws its own
 * scroll edge effect under the bar (blur and that effect together overlap, so
 * there the blur stays off).
 */
const legacyIOS = process.env.EXPO_OS === 'ios' && Number.parseInt(String(Platform.Version), 10) < 26;

/**
 * Android: a pushed screen slides in from the right and the one under it
 * moves aside, as on the iPhone, instead of Material's rise and fade. The
 * app then moves the same way on both phones. iOS keeps its own push.
 */
const androidPush = process.env.EXPO_OS === 'android' ? { animation: 'ios_from_right' as const } : null;

export const tabStackOptions: StackOptions = {
  ...stackDefaults,
  ...androidPush,
  headerTransparent: !opaqueHeader,
  ...(legacyIOS ? { headerBlurEffect: 'systemChromeMaterialDark' as const } : null),
  ...(opaqueHeader ? { headerStyle: { backgroundColor: colors.bg } } : null),
  headerShadowVisible: false,
  headerTintColor: colors.tx,
  headerBackButtonDisplayMode: 'minimal',
  contentStyle: { backgroundColor: colors.bg },
};

/** The avatar at the top left of a tab's own screen: it opens the account sheet. */
export function accountHeaderLeft() {
  return createElement(AccountButton);
}

/**
 * `screenOptions` for a tab's Stack (Today, Agents, Node, Pages, More): the
 * tab's own screen (`index`) gets the person's avatar at the top left; every
 * screen deeper in the tab gets the native back button and no avatar. Set
 * here, in the layout, so it holds for every area (docs/SYSTEM_DESIGN.md §3).
 * A screen that sets `headerLeft` itself overrides this: only a tab's own
 * screen may set it, and only to `<AccountButton />`.
 */
export function tabStackScreenOptions({ route }: { route: { name: string } }): StackOptions {
  return route.name === 'index' ? { ...tabStackOptions, ...headerLeftButtons(accountHeaderLeft) } : tabStackOptions;
}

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
