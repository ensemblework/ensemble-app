import { headerTitleWidth } from './header-title-width';

test('a title beside one button keeps its own width on an iPhone', () => {
  // 393 pt: the back button and one button at the right each take 72 pt.
  expect(headerTitleWidth(393, 1, 230)).toBe(230);
});

test('a title beside three buttons shrinks so it never runs under them', () => {
  // Right side: 16 + 3 × 44 + 2 × 10 + 12 = 180 pt, so 393 − 360 = 33, held at the 120 pt floor.
  expect(headerTitleWidth(393, 3, 260)).toBe(120);
  // Two buttons: 16 + 88 + 10 + 12 = 126 pt a side, 141 pt for the title.
  expect(headerTitleWidth(393, 2, 260)).toBe(141);
});

test('no buttons at the right: the title clears the back button on both sides', () => {
  expect(headerTitleWidth(360, 0, 250)).toBe(216);
});

test('a wide iPad pane gives the title its full width', () => {
  expect(headerTitleWidth(1024, 3, 260)).toBe(260);
});
