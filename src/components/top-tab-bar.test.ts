import { tabBarCrowdsColumn, tabBarOnTop } from './top-tab-bar';

test('the tab bar floats on top from iPadOS 18, and in the web preview', () => {
  expect(tabBarOnTop('ios', '18.0')).toBe(true);
  expect(tabBarOnTop('ios', '26.1')).toBe(true);
  expect(tabBarOnTop('ios', '17.5')).toBe(false);
  expect(tabBarOnTop('android', 35)).toBe(false);
  expect(tabBarOnTop('web', undefined)).toBe(true);
});

test('portrait iPads: the bar covers the right end of the list column', () => {
  expect(tabBarCrowdsColumn(true, true, 820, 320)).toBe(true);
  expect(tabBarCrowdsColumn(true, true, 1024, 360)).toBe(true);
});

test('wide landscape iPads: the column ends before the bar starts', () => {
  expect(tabBarCrowdsColumn(true, true, 1180, 360)).toBe(false);
  expect(tabBarCrowdsColumn(true, true, 1366, 360)).toBe(false);
});

test('a phone layout, or a tab bar at the bottom, is never crowded', () => {
  expect(tabBarCrowdsColumn(true, false, 430, 320)).toBe(false);
  expect(tabBarCrowdsColumn(false, true, 820, 320)).toBe(false);
});
