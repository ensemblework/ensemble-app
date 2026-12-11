import { fireEvent, render, screen } from '@testing-library/react-native';

import type { PageInkCommand, PageInkState } from '@/dom/page-editor/commands';
import { INK_ROW_MARGIN, inkRowWidth, LostInkBar, PageInkRow } from './page-ink-tools';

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
  await fireEvent.press(screen.getByRole('button', { name: 'Done drawing' }));
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('the lost-marks buttons say what they act on', async () => {
  await render(<LostInkBar count={2} onShow={() => undefined} onDelete={() => undefined} />);
  expect(screen.getByText('2 marks lost their place')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Show lost marks' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Delete lost marks' })).toBeTruthy();
});
