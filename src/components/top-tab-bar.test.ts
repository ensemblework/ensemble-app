import { tabBarCrowdsColumn, tabBarCrowdsDetail, tabBarOnTop } from './top-tab-bar';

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

test('an open detail with the list put away has the whole top row: the bar steps aside (full screen)', () => {
  // 11 inch portrait, a page open: its four buttons reach under the bar.
  expect(tabBarCrowdsDetail(true, true, 820, 0, 2, 'none')).toBe(true);
  // A board's page with the list hidden in landscape.
  expect(tabBarCrowdsDetail(true, true, 1180, 0, 3, 'none')).toBe(true);
});

test("a deeper screen's back button sits under the bar beside a docked list; the first detail's buttons do not", () => {
  // 11 and 13 inch landscape, a page inside a board, the list docked: the back button starts at 376 pt.
  expect(tabBarCrowdsDetail(true, true, 1180, 360, 3, 'docked')).toBe(true);
  expect(tabBarCrowdsDetail(true, true, 1366, 360, 3, 'docked')).toBe(true);
  // The first detail beside a docked list: no back button (the list is right there); its buttons are at the right end.
  expect(tabBarCrowdsDetail(true, true, 1180, 360, 2, 'docked')).toBe(false);
});

test('the bar stays while the list is shown over a detail, with nothing open, on a phone, and where the bar is at the bottom', () => {
  expect(tabBarCrowdsDetail(true, true, 820, 0, 2, 'over')).toBe(false);
  expect(tabBarCrowdsDetail(true, true, 820, 320, 1, 'docked')).toBe(false);
  expect(tabBarCrowdsDetail(true, false, 430, 0, 3, 'none')).toBe(false);
  expect(tabBarCrowdsDetail(false, true, 1180, 360, 3, 'docked')).toBe(false);
});
