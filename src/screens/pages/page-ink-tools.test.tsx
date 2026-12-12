import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { PageInkCommand, PageInkState } from '@/dom/page-editor/commands';

import { barLayout, barMenu, INK_ROW_MARGIN, LostInkBar, offersPencilTypes, PageInkRow, PageInkStatus, shownInk, styleCommands, styledTool, toolAfterTap } from './page-ink-tools';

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

test('"Pencil types text here" is offered on an iPad page once a pen was seen, in the bar where it fits', () => {
  expect(offersPencilTypes({ pencilText: true, penSeen: true }, true)).toBe(true);
  expect(offersPencilTypes({ pencilText: true, penSeen: true }, false)).toBe(false);
  expect(offersPencilTypes({ pencilText: false, penSeen: true }, true)).toBe(false);
  expect(offersPencilTypes({ pencilText: true, penSeen: false }, true)).toBe(false);
  // An iPad's bar has room for it; a short upright one puts it in the menu, before Done or the arrows go.
  expect(barLayout({ room: 700, vertical: false, draw: true, inlineAllowed: false, pencil: true })).toMatchObject({ pencil: 'bar', done: 'words', undo: true, redo: true });
  const short = barLayout({ room: 400, vertical: true, draw: true, pencil: true });
  expect(short).toMatchObject({ pencil: 'menu', undo: true, redo: true });
  const toggle = jest.fn();
  const menu = barMenu({ state, mode: 'draw', layout: short, send: noop, onDone: noop, onCollapse: noop, onHide: noop, pencilTypes: { on: true, onChange: toggle } });
  const item = menu.flatMap((group) => group.items).find((entry) => entry.label === 'Pencil types text here')!;
  expect(item.checked).toBe(true);
  item.onPress();
  expect(toggle).toHaveBeenCalledWith(false);
  expect(barLayout({ room: 700, vertical: false, draw: false }).pencil).toBeNull();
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

test('a phone fits the bar: no dividers, colours folded, and Done goes to the menu in Draw', () => {
  const pen = barLayout({ room: PHONE, vertical: false, draw: false });
  expect(pen).toMatchObject({ inline: false, dividers: false, undo: true, redo: true, done: null });
  expect(pen.length).toBeLessThanOrEqual(PHONE);
  const draw = barLayout({ room: PHONE, vertical: false, draw: true });
  expect(draw).toMatchObject({ undo: true, redo: true, done: 'menu' });
  expect(draw.length).toBeLessThanOrEqual(PHONE);
});

test("an iPad's bar has the web's row: dividers and Done in words, and colours and widths inline from 820 pt", () => {
  const top = barLayout({ room: 700, vertical: false, draw: true, inlineAllowed: false });
  expect(top).toMatchObject({ inline: false, dividers: true, done: 'words' });
  const wide = barLayout({ room: 1300, vertical: false, draw: true });
  expect(wide).toMatchObject({ inline: true, dividers: true, done: 'words' });
  expect(wide.length).toBeLessThan(INLINE_ROW_MAX);
  // A page's title shares the top: there the colours stay folded, however wide.
  expect(barLayout({ room: 1300, vertical: false, draw: false, inlineAllowed: false }).inline).toBe(false);
  // Upright at a side: never inline, Done a tick.
  expect(barLayout({ room: 900, vertical: true, draw: true })).toMatchObject({ inline: false, done: 'tick' });
});

/** The web's full row is about 790 px. */
const INLINE_ROW_MAX = 820;

test('a bar too short for everything puts Redo, then Undo, in its menu', () => {
  const short = barLayout({ room: 320, vertical: true, draw: false });
  expect(short).toMatchObject({ undo: true, redo: false });
  expect(short.length).toBeLessThanOrEqual(320);
  const shorter = barLayout({ room: 280, vertical: true, draw: false });
  expect(shorter).toMatchObject({ undo: false, redo: false });
  const menu = barMenu({ state: { ...state, canRedo: true }, mode: 'pen', layout: shorter, send: noop, onDone: noop, onCollapse: noop, onHide: noop });
  expect(menu.flatMap((group) => group.items.map((item) => item.label))).toEqual(['Undo', 'Redo', 'Collapse', 'Hide drawing tools on this device']);
});

test("the eraser's two ways: a chevron beside it on a row (a phone's too), in the menu on an upright bar", () => {
  // A phone's row keeps the chevron with 40 pt targets, as the web's narrowest row.
  const phone = barLayout({ room: PHONE, vertical: false, draw: false, eraserModes: 2 });
  expect(phone).toMatchObject({ eraserOptions: 'bar', targetWidth: 40, undo: true, redo: true });
  expect(phone.length).toBeLessThanOrEqual(PHONE);
  // In Draw on a phone, Done goes to the menu before the chevron does.
  expect(barLayout({ room: PHONE, vertical: false, draw: true, eraserModes: 2 })).toMatchObject({ eraserOptions: 'bar', done: 'menu', undo: true, redo: true });
  // Upright at a side: in the menu.
  const side = barLayout({ room: 700, vertical: true, draw: false, eraserModes: 2 });
  expect(side).toMatchObject({ eraserOptions: 'menu', targetWidth: 44 });
  const chosen: string[] = [];
  const menu = barMenu({ state: { ...state, eraserModes: ['stroke', 'parts'] }, mode: 'pen', layout: side, send: noop, onDone: noop, onCollapse: noop, onHide: noop, erase: { mode: 'stroke', onChange: (mode) => chosen.push(mode) } });
  const eraser = menu.find((group) => group.key === 'eraser')!;
  expect(eraser.items.map((item) => [item.label, Boolean(item.checked)])).toEqual([
    ['Erase whole strokes', true],
    ['Erase parts of strokes', false],
  ]);
  eraser.items[1]!.onPress();
  expect(chosen).toEqual(['parts']);
  // With the chevron in the bar, the menu has no eraser group; one way only offers none.
  expect(barMenu({ state: { ...state, eraserModes: ['stroke', 'parts'] }, mode: 'pen', layout: phone, send: noop, onDone: noop, onCollapse: noop, onHide: noop, erase: { mode: 'stroke', onChange: noop } }).map((group) => group.key)).toEqual(['bar']);
  expect(barLayout({ room: 700, vertical: false, draw: false }).eraserOptions).toBeNull();
});

test('the menu has Background where a drawing has one, Collapse and Hide', () => {
  const layout = barLayout({ room: 700, vertical: false, draw: false });
  const hide = jest.fn();
  const menu = barMenu({ state, mode: 'pen', layout, send: noop, onDone: noop, onCollapse: noop, onHide: hide, onBackground: noop });
  const bar = menu.at(-1)!;
  expect(bar.items.map((item) => item.label)).toEqual(['Background', 'Collapse', 'Hide drawing tools on this device']);
  bar.items.at(-1)!.onPress();
  expect(hide).toHaveBeenCalledTimes(1);
  const plain = barMenu({ state, mode: 'pen', layout, send: noop, onDone: noop, onCollapse: noop, onHide: noop });
  expect(plain.map((group) => group.key)).toEqual(['bar']);
  expect(plain[0]!.items.map((item) => item.label)).toEqual(['Collapse', 'Hide drawing tools on this device']);
});

test('the tools are a radio group with the one in hand selected; tapping it again is the quick switch', async () => {
  const commands: PageInkCommand[] = [];
  const onDone = jest.fn();
  const props = { state, paletteOpen: false, onPalette: noop, onCommand: (command: PageInkCommand) => commands.push(command), onDone, onCollapse: noop, onHide: noop };
  await render(<PageInkRow {...props} mode="pen" layout={barLayout({ room: PHONE, vertical: false, draw: false })} />);
  const radios = screen.getAllByRole('radio');
  expect(radios.map((radio) => radio.props.accessibilityLabel)).toEqual(['Pen', 'Highlighter', 'Eraser', 'Lasso']);
  expect(screen.getByRole('radio', { name: 'Highlighter' })).toBeSelected();
  expect(screen.getByRole('radio', { name: 'Pen' })).not.toBeSelected();
  expect(screen.getByRole('button', { name: 'Redo ink' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Highlighter colour and width: Yellow' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Done drawing' })).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Eraser' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Highlighter' }));
  // Another tool is picked; the tool in hand tapped again is the layer's own switch (it knows the tool before).
  expect(commands).toEqual([{ type: 'tool', tool: 'eraser' }, { type: 'toggleTool' }]);
  // No keyboard-shortcut hints on a touch screen.
  expect(screen.queryByText(/⌘|Ctrl|Shift/)).toBeNull();

  // Draw on an iPad: Done in words, and every other target 44 pt.
  const wide = barLayout({ room: 700, vertical: false, draw: true, inlineAllowed: false });
  await screen.rerender(<PageInkRow {...props} mode="draw" layout={wide} />);
  const width = (element: { props: { style?: unknown } }) => {
    const style = element.props.style;
    return StyleSheet.flatten((typeof style === 'function' ? style({ pressed: false }) : style) as never)?.width;
  };
  const targets = [...screen.getAllByRole('radio'), screen.getByRole('button', { name: 'Undo ink' }), screen.getByRole('button', { name: 'Redo ink' }), screen.getByRole('button', { name: /colour and width/ })];
  expect(targets.map(width)).toEqual(targets.map(() => 44));
  await fireEvent.press(screen.getByRole('button', { name: 'Done drawing' }));
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('the eraser says which way it erases once there are two', async () => {
  await render(
    <PageInkRow
      state={{ ...state, tool: 'eraser', eraserModes: ['stroke', 'parts'] }}
      erase={{ mode: 'parts', onChange: noop }}
      mode="pen"
      layout={barLayout({ room: 700, vertical: false, draw: false, eraserModes: 2 })}
      paletteOpen={false}
      onPalette={noop}
      onCommand={noop}
      onDone={noop}
      onCollapse={noop}
      onHide={noop}
    />,
  );
  expect(screen.getByRole('radio', { name: 'Eraser, parts of strokes' })).toBeSelected();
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
  await render(<PageInkRow state={{ ...state, tool: 'pen', drawingTool: 'pen', heldTool: 'eraser' }} mode="pen" layout={barLayout({ room: 700, vertical: false, draw: false })} paletteOpen={false} onPalette={noop} onCommand={noop} onDone={noop} onCollapse={noop} onHide={noop} />);
  expect(screen.getByRole('radio', { name: 'Eraser' })).toBeSelected();
  expect(screen.getByRole('radio', { name: 'Pen' })).not.toBeSelected();
});
