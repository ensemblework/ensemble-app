import { orientationFor } from './tablet-rotation';

describe('orientationFor', () => {
  it('keeps phone-sized windows upright, in either orientation of the window', () => {
    expect(orientationFor(393, 852)).toBe('portrait');
    expect(orientationFor(852, 393)).toBe('portrait');
    // An iPad's Slide Over or a third of Split View.
    expect(orientationFor(320, 1180)).toBe('portrait');
  });

  it('lets tablet-sized windows turn', () => {
    expect(orientationFor(744, 1133)).toBe('any');
    expect(orientationFor(1366, 1024)).toBe('any');
    // A foldable opened to its large screen.
    expect(orientationFor(673, 841)).toBe('any');
  });
});
