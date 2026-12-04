import { aboveTabBar } from './tab-bar-inset';

test('iOS: the safe area already holds the tab bar, so only the gap is added', () => {
  // A tab's bottom safe area on an iPhone with the floating bar: bar and home indicator together.
  expect(aboveTabBar('ios', 83, 12)).toBe(95);
  expect(aboveTabBar('ios', 0, 12)).toBe(12);
});

test('Android and the web preview: the screen already ends above the bar', () => {
  expect(aboveTabBar('android', 48, 12)).toBe(12);
  expect(aboveTabBar('web', 0, 12)).toBe(12);
});
