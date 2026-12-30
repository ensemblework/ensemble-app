import { createElement } from 'react';
import { View } from 'react-native';

import { headerLeftButtons, headerRightButtons } from './header-buttons';

const ios = process.env.EXPO_OS === 'ios';

test('the buttons are kept for headerRight on every platform', () => {
  const render = () => createElement(View);
  expect(headerRightButtons(render).headerRight).toBe(render);
  expect(headerLeftButtons(render).headerLeft).toBe(render);
});

test('iOS: one custom item with the shared glass hidden, so our own glass circle is the only one', () => {
  const items = headerRightButtons(() => createElement(View)).unstable_headerRightItems;
  if (!ios) {
    expect(items).toBeUndefined();
    return;
  }
  const list = items?.({ canGoBack: true }) ?? [];
  expect(list).toHaveLength(1);
  expect(list[0]).toMatchObject({ type: 'custom', hidesSharedBackground: true });
});

test('nothing to draw clears both keys, so a later screen option replaces an earlier one', () => {
  expect(headerRightButtons(undefined)).toEqual({ headerRight: undefined, unstable_headerRightItems: undefined });
  if (ios) expect(headerRightButtons(() => null).unstable_headerRightItems?.({ canGoBack: false })).toEqual([]);
});
