import type { Stack } from 'expo-router';
import { isValidElement, type ComponentProps, type ReactNode } from 'react';

type ScreenOptions = Exclude<NonNullable<ComponentProps<typeof Stack.Screen>['options']>, (...args: never[]) => unknown>;
type Render = (() => ReactNode) | undefined;

const ios = process.env.EXPO_OS === 'ios';

/**
 * One custom item that hides iOS 26's shared glass. Our buttons (`GlassButton`,
 * the avatar, a row of them) draw their own glass circle, as the mockups do.
 * Put in `headerRight` or `headerLeft` as is, iOS 26 wraps the whole view in a
 * second glass capsule of its own: a circle inside a capsule, two buttons in one
 * pill, edges that overlap the back button. With the shared background hidden
 * each button is the one 44 pt glass circle the design has, on every iOS.
 */
function customItems(render: Render) {
  if (!render) return undefined;
  return () => {
    const element = render();
    return isValidElement(element) ? [{ type: 'custom' as const, element, hidesSharedBackground: true }] : [];
  };
}

/**
 * The buttons at the top right of a screen. Use this, never `headerRight`
 * alone: `{ ...headerRightButtons(() => <GlassButton … />) }`. Pass `undefined`
 * to clear them (both keys are always set, so a later `Stack.Screen` replaces an
 * earlier one). Android and the web preview draw `headerRight` as before.
 */
export function headerRightButtons(render: Render): Pick<ScreenOptions, 'headerRight' | 'unstable_headerRightItems'> {
  return { headerRight: render, unstable_headerRightItems: ios ? customItems(render) : undefined };
}

/** The same for the top left (the avatar, the sidebar button). Never on a screen with a back button. */
export function headerLeftButtons(render: Render): Pick<ScreenOptions, 'headerLeft' | 'unstable_headerLeftItems'> {
  return { headerLeft: render, unstable_headerLeftItems: ios ? customItems(render) : undefined };
}
