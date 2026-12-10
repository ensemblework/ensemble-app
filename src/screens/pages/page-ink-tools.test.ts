import { shownInk, styledTool } from './page-ink-tools';

test('the tool row offers the colours of the pen or highlighter in hand, as the dark page draws them', () => {
  expect(styledTool({ tool: 'highlighter', drawingTool: 'pen' })).toBe('highlighter');
  expect(styledTool({ tool: 'eraser', drawingTool: 'highlighter' })).toBe('highlighter');
  expect(styledTool({ tool: 'lasso', drawingTool: 'pen' })).toBe('pen');
  // A pen's black draws light on the dark page; a highlighter keeps its colour.
  expect(shownInk('#1e1e1e', 'pen')).not.toBe('#1e1e1e');
  expect(shownInk('#ffd43b', 'highlighter')).toBe('#ffd43b');
});
