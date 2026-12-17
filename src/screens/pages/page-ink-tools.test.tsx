import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { PageInkCommand, PageInkState } from '@/dom/page-editor/commands';

import { barLayout, barMenu, INK_ROW_MARGIN, InkPill, LostInkBar, offersPencilTypes, PageInkRow, PageInkStatus, shownInk, styleCommands, styledTool, toolAfterTap } from './page-ink-tools';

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

const noop = () => undefined;

test('the bar offers the colours of the pen or highlighter in hand, as the dark page draws them', () => {
  expect(styledTool({ tool: 'highlighter', drawingTool: 'pen' })).toBe('highlighter');
  expect(styledTool({ tool: 'eraser', drawingTool: 'highlighter' })).toBe('highlighter');
  expect(styledTool({ tool: 'lasso', drawingTool: 'pen' })).toBe('pen');
  // A pen's black draws light on the dark page; a highlighter keeps its colour.
  expect(shownInk('#1e1e1e', 'pen')).not.toBe('#1e1e1e');
  expect(shownInk('#ffd43b', 'highlighter')).toBe('#ffd43b');
});

test("the quick switch is the web's: the tool in hand tapped again goes back to the one before it", () => {
  // Pen, then eraser: tapping the eraser goes back to the pen, and the pen (eraser before it) to the eraser.
  expect(toolAfterTap({ tool: 'eraser', drawingTool: 'pen', previousTool: 'pen' }, 'eraser')).toBe('pen');
  expect(toolAfterTap({ tool: 'pen', drawingTool: 'pen', previousTool: 'eraser' }, 'pen')).toBe('eraser');
  // The lasso goes back to whatever was before it.
  expect(toolAfterTap({ tool: 'lasso', drawingTool: 'pen', previousTool: 'highlighter' }, 'lasso')).toBe('highlighter');
  // Nothing before: to the eraser, and from the eraser to the pen or highlighter in hand.
  expect(toolAfterTap({ tool: 'highlighter', drawingTool: 'highlighter', previousTool: null }, 'highlighter')).toBe('eraser');
  expect(toolAfterTap({ tool: 'eraser', drawingTool: 'highlighter' }, 'eraser')).toBe('highlighter');
  // Another tool is just that tool.
  expect(toolAfterTap({ tool: 'pen', drawingTool: 'pen' }, 'lasso')).toBe('lasso');
});

test('a colour picked while erasing picks the pen back up; with strokes selected it restyles them instead', () => {
  expect(styleCommands({ ...state, tool: 'eraser', drawingTool: 'pen' }, { color: '#e03131' })).toEqual([
    { type: 'style', tool: 'pen', color: '#e03131', restyleSelection: false },
    { type: 'tool', tool: 'pen' },
  ]);
  expect(styleCommands({ ...state, tool: 'lasso', drawingTool: 'pen', selection: 2 }, { width: 0.9 })).toEqual([{ type: 'style', tool: 'pen', width: 0.9, restyleSelection: true }]);
  expect(styleCommands({ ...state, tool: 'pen', drawingTool: 'pen' }, { color: '#1971c2' })).toEqual([{ type: 'style', tool: 'pen', color: '#1971c2', restyleSelection: false }]);
});

/** The narrowest phone the app supports (an iPhone SE or mini), less the bar's margin each side. */
const PHONE = 375 - 2 * INK_ROW_MARGIN;

const handlers = { send: noop, onDone: noop, onMinimise: noop, onHide: noop };

test("a phone's row is the web's: 40 pt targets, no grip, no eraser options, no dividers; Done goes to More on a 375 pt phone", () => {
  const pen = barLayout({ room: PHONE, vertical: false, draw: false, eraserModes: 2 });
  expect(pen).toMatchObject({ tight: true, targetWidth: 40, grip: false, eraserOptions: false, dividers: false, inline: false, undo: true, redo: true, done: null });
  expect(pen.length).toBeLessThanOrEqual(PHONE);
  const draw = barLayout({ room: PHONE, vertical: false, draw: true, eraserModes: 2 });
  expect(draw).toMatchObject({ undo: true, redo: true, done: 'menu' });
  // A 390 pt row (an iPhone 16) has the web's tick.
  expect(barLayout({ room: 390, vertical: false, draw: true, eraserModes: 2 }).done).toBe('tick');
});

test("an iPad's row has the grip, the eraser options, dividers and Done in words; colours inline from 900 pt", () => {
  const top = barLayout({ room: 700, vertical: false, draw: true, inlineAllowed: false, eraserModes: 2 });
  expect(top).toMatchObject({ tight: false, targetWidth: 44, grip: true, eraserOptions: true, dividers: true, inline: false, done: 'words' });
  expect(barLayout({ room: 899, vertical: false, draw: false }).inline).toBe(false);
  const wide = barLayout({ room: 1300, vertical: false, draw: true, eraserModes: 2 });
  expect(wide).toMatchObject({ inline: true, done: 'words' });
  expect(wide.length).toBeLessThan(900);
  // A page's title shares the top: there the colours stay folded, however wide.
  expect(barLayout({ room: 1300, vertical: false, draw: false, inlineAllowed: false }).inline).toBe(false);
  // In a column: the grip and the eraser options stay, colours fold, Done is a tick.
  expect(barLayout({ room: 900, vertical: true, draw: true, eraserModes: 2 })).toMatchObject({ grip: true, eraserOptions: true, inline: false, done: 'tick', targetWidth: 44 });
});

test('a bar too short for everything puts Redo, then Undo, in More', () => {
  const short = barLayout({ room: 380, vertical: true, draw: false });
  expect(short).toMatchObject({ undo: true, redo: false });
  expect(short.length).toBeLessThanOrEqual(380);
  const shorter = barLayout({ room: 330, vertical: true, draw: false });
  expect(shorter).toMatchObject({ undo: false, redo: false });
  const menu = barMenu({ ...handlers, state: { ...state, canRedo: true }, mode: 'pen', layout: shorter });
  expect(menu[0]!.items.map((item) => item.label)).toEqual(['Undo', 'Redo']);
});

test("More drawing options are in the web's order: Minimise, Move to, Eraser, Pencil only, Pencil types text here, Background, Hide", () => {
  const layout = barLayout({ room: 700, vertical: false, draw: false, eraserModes: 2 });
  const moves = (['Top', 'Bottom', 'Left', 'Right'] as const).map((title) => ({ title, label: `Move to the ${title.toLowerCase()}`, icon: 'dockTop' as const, checked: title === 'Top', onPress: noop }));
  const chosen: string[] = [];
  const hide = jest.fn();
  const menu = barMenu({
    ...handlers,
    onHide: hide,
    state: { ...state, eraserModes: ['stroke', 'parts'], penSeen: true, pencilText: true },
    mode: 'pen',
    layout,
    moves,
    erase: { mode: 'stroke', onChange: (mode) => chosen.push(mode) },
    pencilOnly: { on: true, onChange: noop },
    pencilTypes: { on: true, onChange: noop },
    onBackground: noop,
  });
  expect(menu.map((group) => [group.title ?? '', group.items.map((item) => `${item.label}${item.checked ? ' ✓' : ''}`)])).toEqual([
    ['', ['Minimise']],
    ['Move to', ['Top ✓', 'Bottom', 'Left', 'Right']],
    ['Eraser', ['Erase whole strokes ✓', 'Erase parts of strokes']],
    ['', ['Pencil only ✓', 'Pencil types text here ✓']],
    ['', ['Background']],
    ['', ['Hide drawing tools on this device']],
  ]);
  menu[2]!.items[1]!.onPress();
  expect(chosen).toEqual(['parts']);
  menu.at(-1)!.items[0]!.onPress();
  expect(hide).toHaveBeenCalledTimes(1);
  // Before a pen is seen: no Pencil only or Pencil types text here; one eraser way: no Eraser section.
  const plain = barMenu({ ...handlers, state: { ...state, penSeen: false }, mode: 'pen', layout, pencilOnly: { on: true, onChange: noop } });
  expect(plain.map((group) => group.items.map((item) => item.label))).toEqual([['Minimise'], ['Hide drawing tools on this device']]);
});

test('"Pencil types text here" is offered on an iPad page once a pen was seen', () => {
  expect(offersPencilTypes({ pencilText: true, penSeen: true }, true)).toBe(true);
  expect(offersPencilTypes({ pencilText: true, penSeen: true }, false)).toBe(false);
  expect(offersPencilTypes({ pencilText: false, penSeen: true }, true)).toBe(false);
  expect(offersPencilTypes({ pencilText: true, penSeen: false }, true)).toBe(false);
});

test("the tools are a radio group with the one in hand selected and the web's labels; tapping it again is the quick switch", async () => {
  const commands: PageInkCommand[] = [];
  const onDone = jest.fn();
  const props = { state, paletteOpen: false, onPalette: noop, onCommand: (command: PageInkCommand) => commands.push(command), onDone, onMinimise: noop, onHide: noop };
  await render(<PageInkRow {...props} mode="pen" layout={barLayout({ room: PHONE, vertical: false, draw: false })} />);
  const radios = screen.getAllByRole('radio');
  expect(radios.map((radio) => radio.props.accessibilityLabel)).toEqual(['Pen', 'Highlighter', 'Eraser', 'Lasso']);
  expect(screen.getByRole('radio', { name: 'Highlighter' })).toBeSelected();
  expect(screen.getByRole('radio', { name: 'Highlighter' }).props.accessibilityHint).toBe('Tap again for Eraser');
  expect(screen.getByRole('button', { name: 'Redo' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Highlighter colour and width' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Eraser' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Highlighter' }));
  // Another tool is picked; the tool in hand tapped again is the layer's own switch (it knows the tool before).
  expect(commands).toEqual([{ type: 'tool', tool: 'eraser' }, { type: 'toggleTool' }]);
  // No keyboard-shortcut hints on a touch screen.
  expect(screen.queryByText(/⌘|Ctrl|Shift/)).toBeNull();
  // A phone's row: 40 pt targets.
  const width = (element: { props: { style?: unknown } }) => {
    const style = element.props.style;
    return StyleSheet.flatten((typeof style === 'function' ? style({ pressed: false }) : style) as never)?.width;
  };
  const targets = [...screen.getAllByRole('radio'), screen.getByRole('button', { name: 'Undo' }), screen.getByRole('button', { name: 'Redo' }), screen.getByRole('button', { name: /colour and width/ })];
  expect(targets.map(width)).toEqual(targets.map(() => 40));

  // Draw on an iPad: Done in words, 44 pt targets.
  await screen.rerender(<PageInkRow {...props} mode="draw" layout={barLayout({ room: 700, vertical: false, draw: true, inlineAllowed: false })} />);
  expect(screen.getAllByRole('radio').map(width)).toEqual([44, 44, 44, 44]);
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(onDone).toHaveBeenCalledTimes(1);
});

test("a tool a pen's own button holds shows in hand while held", async () => {
  await render(<PageInkRow state={{ ...state, tool: 'pen', drawingTool: 'pen', heldTool: 'eraser' }} mode="pen" layout={barLayout({ room: 700, vertical: false, draw: false })} paletteOpen={false} onPalette={noop} onCommand={noop} onDone={noop} onMinimise={noop} onHide={noop} />);
  expect(screen.getByRole('radio', { name: 'Eraser' })).toBeSelected();
  expect(screen.getByRole('radio', { name: 'Pen' })).not.toBeSelected();
});

test('the pill says the tool in hand and its colour, as the web\'s', async () => {
  await render(<InkPill state={{ ...state, tool: 'pen', drawingTool: 'pen' }} onExpand={noop} />);
  expect(screen.getByRole('button', { name: 'Drawing tools: Pen, Black. Show the tools' })).toBeTruthy();
  await screen.rerender(<InkPill state={{ ...state, tool: 'lasso', drawingTool: 'pen' }} onExpand={noop} />);
  expect(screen.getByRole('button', { name: 'Drawing tools: Lasso. Show the tools' })).toBeTruthy();
});

test('the lost-marks buttons say what they act on', async () => {
  await render(<LostInkBar count={2} onShow={noop} onDelete={noop} />);
  expect(screen.getByText('2 marks lost their place')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Show lost marks' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Delete lost marks' })).toBeTruthy();
});

test('the ink status says what is wrong, and offers Try again when the ink could not be shown', async () => {
  const retry = jest.fn();
  await render(<PageInkStatus lost={0} problem="Ink couldn't be shown on this page." failed onShow={noop} onDelete={noop} onRetry={retry} />);
  expect(screen.getByText("Ink couldn't be shown on this page.")).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Try showing the ink again' }));
  expect(retry).toHaveBeenCalledTimes(1);
  await screen.rerender(<PageInkStatus lost={1} problem={null} failed={false} onShow={noop} onDelete={noop} />);
  expect(screen.getByRole('button', { name: 'Show the lost mark' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try showing the ink again' })).toBeNull();
});

test("a tool a pen's own button holds shows in hand while held", async () => {
  await render(<PageInkRow state={{ ...state, tool: 'pen', drawingTool: 'pen', heldTool: 'eraser' }} mode="pen" layout={barLayout({ room: 700, vertical: false, draw: false })} paletteOpen={false} onPalette={noop} onCommand={noop} onDone={noop} onMinimise={noop} onHide={noop} />);
  expect(screen.getByRole('radio', { name: 'Eraser' })).toBeSelected();
  expect(screen.getByRole('radio', { name: 'Pen' })).not.toBeSelected();
});

test('Pencil only is a switch in the bar once a pen was seen, and goes to More before Done does', () => {
  const wide = barLayout({ room: 1000, vertical: false, draw: true, eraserModes: 2, pencilSwitch: true });
  expect(wide).toMatchObject({ pencilOnly: true, done: 'words' });
  expect(barLayout({ room: 1000, vertical: false, draw: true, eraserModes: 2 }).pencilOnly).toBe(false);
  // A phone's row: Done folds to a tick, then the switch goes to More, before Done goes there.
  const phone = barLayout({ room: 375, vertical: false, draw: true, pencilSwitch: true });
  expect(phone.length).toBeLessThanOrEqual(375);
  if (!phone.pencilOnly) expect(phone.done).not.toBe('words');
  const menu = barMenu({ ...handlers, state: { ...state, penSeen: true }, mode: 'draw', layout: { ...phone, pencilOnly: false }, pencilOnly: { on: false, onChange: noop } });
  expect(menu.flatMap((group) => group.items.map((item) => item.label))).toContain('Pencil only');
  const inBar = barMenu({ ...handlers, state: { ...state, penSeen: true }, mode: 'draw', layout: wide, pencilOnly: { on: true, onChange: noop } });
  expect(inBar.flatMap((group) => group.items.map((item) => item.label))).not.toContain('Pencil only');
});
