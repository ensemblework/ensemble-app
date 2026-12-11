import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { PageInkCommand, PageInkState } from '@/dom/page-editor/commands';

import { INK_ROW_MARGIN, inkRowWidth, LostInkBar, PageInkRow, PageInkStatus, shownInk, styledTool } from './page-ink-tools';

jest.mock('@/utils/haptics', () => ({ haptics: { tap: () => undefined, select: () => undefined } }));

const state: PageInkState = {
  mode: 'pen',
  tool: 'highlighter',
  drawingTool: 'highlighter',
  styles: { pen: { color: '#1e1e1e', width: 0.5 }, highlighter: { color: '#ffd43b', width: 2.5 } },
  penSeen: true,
  canUndo: true,
  canRedo: false,
  selection: 0,
  lost: 0,
};

test('the tool row offers the colours of the pen or highlighter in hand, as the dark page draws them', () => {
  expect(styledTool({ tool: 'highlighter', drawingTool: 'pen' })).toBe('highlighter');
  expect(styledTool({ tool: 'eraser', drawingTool: 'highlighter' })).toBe('highlighter');
  expect(styledTool({ tool: 'lasso', drawingTool: 'pen' })).toBe('pen');
  // A pen's black draws light on the dark page; a highlighter keeps its colour.
  expect(shownInk('#1e1e1e', 'pen')).not.toBe('#1e1e1e');
  expect(shownInk('#ffd43b', 'highlighter')).toBe('#ffd43b');
});

/** The narrowest phone the app supports (an iPhone SE or mini), less the row's margin each side. */
const PHONE = 375;

test('the row fits a 375 pt phone with its margins, Done included', () => {
  // The web preview measures the row at 360 pt in Draw: the same sum.
  expect(inkRowWidth('draw')).toBe(360);
  expect(inkRowWidth('draw')).toBeLessThanOrEqual(PHONE - 2 * INK_ROW_MARGIN);
  expect(inkRowWidth('pen')).toBe(inkRowWidth('draw') - 44);
});

test('the tools are a radio group with the one in hand selected, and Done shows only in Draw', async () => {
  const commands: PageInkCommand[] = [];
  const onDone = jest.fn();
  const props = { state, paletteOpen: false, onPalette: () => undefined, onCommand: (command: PageInkCommand) => commands.push(command), onDone };
  await render(<PageInkRow {...props} mode="pen" />);
  const radios = screen.getAllByRole('radio');
  expect(radios.map((radio) => radio.props.accessibilityLabel)).toEqual(['Pen', 'Highlighter', 'Eraser', 'Lasso: select strokes']);
  expect(screen.getByRole('radio', { name: 'Highlighter' })).toBeSelected();
  expect(screen.getByRole('radio', { name: 'Pen' })).not.toBeSelected();
  expect(screen.getByRole('button', { name: 'Redo ink' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Highlighter colour and width: Yellow' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Done drawing' })).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Eraser' }));
  expect(commands).toEqual([{ type: 'tool', tool: 'eraser' }]);

  await screen.rerender(<PageInkRow {...props} mode="draw" />);
  // The width the page plans for is the row it draws: every target 44 pt, and only the two dividers, the padding
  // and the glass's edge (8 pt) besides. A target added to the row without `inkRowWidth` fails here.
  const targets = [...screen.getAllByRole('radio'), ...screen.getAllByRole('button')];
  expect(targets.map((target) => StyleSheet.flatten(target.props.style)?.width)).toEqual(targets.map(() => 44));
  expect(targets).toHaveLength(8);
  expect(inkRowWidth('draw') - targets.length * 44).toBe(8);
  await fireEvent.press(screen.getByRole('button', { name: 'Done drawing' }));
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('the lost-marks buttons say what they act on', async () => {
  await render(<LostInkBar count={2} onShow={() => undefined} onDelete={() => undefined} />);
  expect(screen.getByText('2 marks lost their place')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Show lost marks' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Delete lost marks' })).toBeTruthy();
});

test('the ink status says what is wrong, and offers Try again when the ink could not be shown', async () => {
  const retry = jest.fn();
  await render(<PageInkStatus lost={0} problem="Ink couldn't be shown on this page." failed onShow={() => undefined} onDelete={() => undefined} onRetry={retry} />);
  expect(screen.getByText("Ink couldn't be shown on this page.")).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Try showing the ink again' }));
  expect(retry).toHaveBeenCalledTimes(1);
  await screen.rerender(<PageInkStatus lost={1} problem={null} failed={false} onShow={() => undefined} onDelete={() => undefined} />);
  expect(screen.getByRole('button', { name: 'Show the lost mark' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try showing the ink again' })).toBeNull();
});
