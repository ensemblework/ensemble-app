import type { PageInkState } from '@/dom/page-editor/commands';

import { applied, expected, PENDING_MS, shownState, stillPending, type PendingCommand } from './ink-optimistic';

const state: PageInkState = {
  mode: 'pen',
  tool: 'pen',
  drawingTool: 'pen',
  styles: { pen: { color: '#1e1e1e', width: 0.5 }, highlighter: { color: '#ffd43b', width: 2.5 } },
  penSeen: true,
  canUndo: false,
  canRedo: false,
  selection: 0,
  lost: 0,
};

test('a picked tool or colour shows at once, and goes once the layer shows it', () => {
  const pending: PendingCommand[] = [
    { at: 0, command: { type: 'tool', tool: 'eraser' } },
    { at: 0, command: { type: 'style', tool: 'pen', color: '#846358' } },
  ];
  const shown = shownState(state, pending);
  expect(shown.tool).toBe('eraser');
  expect(shown.previousTool).toBe('pen');
  expect(shown.styles.pen.color).toBe('#846358');
  expect(stillPending(state, pending, 10)).toHaveLength(2);
  // The layer's state arrives with both: nothing waits any more.
  const landed = { ...state, tool: 'eraser' as const, styles: { ...state.styles, pen: { color: '#846358', width: 0.5 } } };
  expect(stillPending(landed, pending, 20)).toHaveLength(0);
});

test('a command the layer never shows is let go after a second', () => {
  const pending: PendingCommand[] = [{ at: 0, command: { type: 'tool', tool: 'lasso' } }];
  expect(stillPending(state, pending, PENDING_MS - 1)).toHaveLength(1);
  expect(stillPending(state, pending, PENDING_MS)).toHaveLength(0);
});

test('a quick switch is drawn as the tool it switches to; restyling a selection is not drawn ahead', () => {
  expect(expected(state, { type: 'toggleTool' }, 'eraser')).toEqual({ type: 'tool', tool: 'eraser' });
  expect(expected(state, { type: 'toggleTool' })).toBeNull();
  expect(expected(state, { type: 'style', tool: 'pen', color: '#e03131', restyleSelection: true })).toBeNull();
  expect(expected(state, { type: 'undo' })).toBeNull();
  expect(applied(state, { type: 'tool', tool: 'highlighter' }).drawingTool).toBe('highlighter');
  expect(applied(state, { type: 'tool', tool: 'pen' })).toBe(state);
});
