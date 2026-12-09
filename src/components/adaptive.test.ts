import { adaptiveFor, breakpoints, readableInset } from './adaptive';

describe('adaptiveFor', () => {
  it('keeps every iPhone and narrow iPad window in the phone layout', () => {
    for (const width of [375, 393, 440, 507, 694]) expect(adaptiveFor(width, 900).split).toBe(false);
  });

  it('puts the list beside its detail from iPad mini in portrait up', () => {
    expect(adaptiveFor(744, 1133)).toMatchObject({ split: true, wide: false, sidebar: 320 });
    expect(adaptiveFor(820, 1180)).toMatchObject({ split: true, wide: false });
    expect(adaptiveFor(1024, 1366)).toMatchObject({ split: true, wide: true, sidebar: 360 });
    expect(adaptiveFor(1366, 1024).wide).toBe(true);
    expect(breakpoints.split).toBeLessThan(breakpoints.wide);
  });
});

describe('readableInset', () => {
  it('keeps the phone padding when the column fits', () => {
    expect(readableInset(393, 20)).toBe(20);
    expect(readableInset(740, 20)).toBe(20);
  });

  it('centres a 720 pt column in a wider pane', () => {
    expect(readableInset(1006, 16)).toBe(143);
    expect(readableInset(1366, 0, 540)).toBe(413);
  });
});
