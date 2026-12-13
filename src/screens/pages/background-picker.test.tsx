import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DRAWING_BACKGROUNDS } from '@/vendor/shared/drawing-backgrounds';

import { BackgroundSheet, paperPreviewSvg } from './background-picker';

jest.mock('@/utils/haptics', () => ({ haptics: { select: () => undefined, tap: () => undefined } }));

test("each preview is one SVG of the web's tiles; none has none", () => {
  expect(paperPreviewSvg('none')).toBeNull();
  for (const kind of DRAWING_BACKGROUNDS.filter((each) => each !== 'none')) {
    const svg = paperPreviewSvg(kind)!;
    expect(svg.startsWith("<svg xmlns='http://www.w3.org/2000/svg' width='72' height='54'")).toBe(true);
    // The tiles are copied across the swatch (no pattern, no data URI: every platform's SVG draws it alike).
    expect(svg).toMatch(/<g transform='translate\(/);
    expect(svg).not.toMatch(/<pattern|data:image|url\(/);
  }
  // A grid's tile repeats both ways over the swatch, starting at or before its edge.
  const grid = paperPreviewSvg('grid-small')!;
  expect(grid).toContain("<g transform='translate(-10 -10)'>");
  expect(grid.match(/<g /g)!.length).toBe(6 * 4);
  // Cornell's margin rule repeats down only: one column of copies at its place, over the ruled lines.
  const cornell = paperPreviewSvg('cornell')!;
  const margin = cornell.match(/<g transform='translate\(10 [-\d.]+\)'><path d='M0.5 0V8M3.5 0V8'/g)!;
  expect(margin.length).toBeGreaterThan(5);
  expect(cornell.lastIndexOf('M0.5 0V8M3.5 0V8')).toBeGreaterThan(cornell.indexOf('<path', 0));
});

test('the sheet is a radio group of the twelve, the one in use selected; a pick closes it and says what was picked', async () => {
  const picks: string[] = [];
  const onClose = jest.fn();
  const metrics = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <BackgroundSheet visible value="dots" onPick={(kind) => picks.push(kind)} onClose={onClose} />
    </SafeAreaProvider>,
  );
  const radios = screen.getAllByRole('radio');
  expect(radios.map((radio) => radio.props.accessibilityLabel)).toEqual(['None', 'Dots', 'Small dots', 'Small grid', 'Large grid', 'Graph paper', 'Narrow ruled', 'Wide ruled', 'Cornell', 'Isometric', 'Hexagon', 'Music staff']);
  expect(screen.getByRole('radio', { name: 'Dots' })).toBeSelected();
  await fireEvent.press(screen.getByRole('radio', { name: 'Cornell' }));
  expect(picks).toEqual(['cornell']);
  expect(onClose).toHaveBeenCalledTimes(1);
  // The one in use again changes nothing.
  await fireEvent.press(screen.getByRole('radio', { name: 'Dots' }));
  expect(picks).toEqual(['cornell']);
});
