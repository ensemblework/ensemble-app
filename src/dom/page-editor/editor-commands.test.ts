import type { Editor as EditorType } from '@tiptap/core';

import type { PageSuggestion } from './commands';

/*
 * The editor runs in a web view; here it gets a DOM of its own from jsdom. (The React Native
 * preset's setup cannot run in Jest's jsdom environment.)
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom') as typeof import('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
const shared = ['document', 'navigator', 'Node', 'Text', 'Element', 'HTMLElement', 'MutationObserver', 'getSelection', 'getComputedStyle', 'DOMParser', 'Range', 'Selection', 'KeyboardEvent', 'Event', 'CustomEvent', 'ClipboardEvent', 'DragEvent', 'requestAnimationFrame', 'cancelAnimationFrame', 'addEventListener', 'removeEventListener'] as const;
const scope = globalThis as unknown as Record<string, unknown>;
for (const name of shared) {
  const value = (dom.window as unknown as Record<string, unknown>)[name];
  scope[name] = typeof value === 'function' && /^[a-z]/.test(name) ? (value as (...args: unknown[]) => unknown).bind(dom.window) : value;
}

/* eslint-disable @typescript-eslint/no-require-imports */
const { Editor } = require('@tiptap/core') as typeof import('@tiptap/core');
const { applySuggestion, editorState, indent, insertBlock, outdent, setHighlight, startMention, unsetHighlight } = require('./editor-commands') as typeof import('./editor-commands');
const { pageExtensions } = require('./extensions') as typeof import('./extensions');
const { activeSuggestion } = require('./suggestions') as typeof import('./suggestions');
const { toPageDoc } = require('./page-doc') as typeof import('./page-doc');
/* eslint-enable @typescript-eslint/no-require-imports */

function editorWith(content: object, reports: (PageSuggestion | null)[] = []): EditorType {
  return new Editor({
    element: document.createElement('div'),
    extensions: pageExtensions({ handlers: () => ({ suggest: (suggestion) => reports.push(suggestion) }) }),
    content,
  });
}

const doc = (...content: object[]) => ({ type: 'doc', content });
const paragraph = (text?: string) => (text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' });

/** Types text at the caret as the keyboard does, so the suggestion plugins see it. */
function type(editor: EditorType, text: string) {
  for (const char of text) {
    const { from, to } = editor.state.selection;
    const handled = editor.view.someProp('handleTextInput', (handler) => handler(editor.view, from, to, char, () => editor.state.tr.insertText(char, from, to)));
    if (!handled) editor.view.dispatch(editor.state.tr.insertText(char, from, to));
  }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('@ and /', () => {
  it('reports what is typed after @, and puts the picked mention and a space in its place', async () => {
    const reports: (PageSuggestion | null)[] = [];
    const editor = editorWith(doc(paragraph('Ask ')), reports);
    editor.commands.focus('end');
    type(editor, '@mi');
    await tick();
    expect(reports.at(-1)).toEqual({ kind: 'mention', query: 'mi', from: 5 });
    const active = activeSuggestion(editor)!;
    expect(active).toMatchObject({ kind: 'mention', range: { from: 5, to: 8 } });
    applySuggestion(editor, active.range, { type: 'mention', kind: 'people', id: 'p-mira', label: 'Mira Chen' });
    expect(editor.getJSON().content![0]).toMatchObject({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Ask ' },
        { type: 'mention', attrs: expect.objectContaining({ id: 'p-mira', label: 'Mira Chen', kind: 'people' }) },
        { type: 'text', text: ' ' },
      ],
    });
    await tick();
    expect(reports.at(-1)).toBeNull();
    editor.destroy();
  });

  it('turns the line into the block a / command names', async () => {
    const editor = editorWith(doc(paragraph()));
    editor.commands.focus('end');
    type(editor, '/h2');
    await tick();
    const active = activeSuggestion(editor)!;
    expect(active).toMatchObject({ kind: 'slash', query: 'h2' });
    applySuggestion(editor, active.range, { type: 'block', block: 'heading2' });
    expect(editor.getJSON().content![0]).toMatchObject({ type: 'heading', attrs: { level: 2 } });
    editor.destroy();
  });

  it('keeps @ open for a name with spaces, and lets it go a few words on', async () => {
    const editor = editorWith(doc(paragraph()));
    editor.commands.focus('end');
    type(editor, '@mira chen');
    await tick();
    expect(activeSuggestion(editor)).toMatchObject({ kind: 'mention', query: 'mira chen' });
    type(editor, ' said we should');
    await tick();
    expect(activeSuggestion(editor)).toBeNull();
    editor.destroy();
  });

  it('leaves @ and / alone in code', async () => {
    const editor = editorWith(doc({ type: 'codeBlock', content: [{ type: 'text', text: 'cd ' }] }));
    editor.commands.focus('end');
    type(editor, '/usr @x');
    await tick();
    expect(activeSuggestion(editor)).toBeNull();
    editor.destroy();
  });

  it('starts a mention with a space when it would join a word', () => {
    const editor = editorWith(doc(paragraph('Hello')));
    editor.commands.focus('end');
    startMention(editor);
    expect(editor.getText()).toBe('Hello @');
    editor.destroy();
  });
});

describe('the toolbar', () => {
  it('turns an empty line into a table, with the caret in its first cell', () => {
    const editor = editorWith(doc(paragraph('Above'), paragraph()));
    editor.commands.focus('end');
    insertBlock(editor, 'table', true);
    const json = editor.getJSON();
    expect(json.content!.map((node) => node.type)).toEqual(['paragraph', 'table', 'paragraph']);
    expect(editor.state.selection.$from.parent.type.name).toBe('paragraph');
    expect(editor.state.selection.$from.node(-1).type.name).toBe('tableHeader');
    editor.destroy();
  });

  it('indents a list item under the one above, and back out', () => {
    const list = { type: 'bulletList', content: [{ type: 'listItem', content: [paragraph('One')] }, { type: 'listItem', content: [paragraph('Two')] }] };
    const editor = editorWith(doc(list));
    editor.commands.focus('end');
    expect(editorState(editor, true, false)).toMatchObject({ block: 'bulletList', canIndent: true, canOutdent: true });
    expect(indent(editor)).toBe(true);
    expect(editor.getJSON().content![0]!.content).toHaveLength(1);
    expect(outdent(editor)).toBe(true);
    expect(editor.getJSON().content![0]!.content).toHaveLength(2);
    editor.destroy();
  });
});

describe('highlights', () => {
  const highlighted = (text: string, color: unknown) => ({ type: 'text', text, marks: [{ type: 'highlight', attrs: { color } }] });
  /** The first line's text as the page saves it. */
  const saved = (editor: EditorType) => toPageDoc(editor.getJSON() as never).content[0]!.content;

  it('keeps a highlight and its colour through the editor, and draws it as a mark', () => {
    const page = doc({ type: 'paragraph', content: [{ type: 'text', text: 'A ' }, highlighted('key', 'pink'), { type: 'text', text: ' point' }] });
    const editor = editorWith(page);
    expect(saved(editor)![1]).toEqual(highlighted('key', 'pink'));
    const mark = editor.view.dom.querySelector('mark');
    expect(mark?.className).toBe('pe-highlight');
    expect(mark?.getAttribute('data-color')).toBe('pink');
    expect(mark?.textContent).toBe('key');
    editor.destroy();
  });

  it('draws an unknown colour as yellow, and reads a pasted <mark>', () => {
    const editor = editorWith(doc({ type: 'paragraph', content: [highlighted('odd', '#ffff00')] }));
    expect(editor.view.dom.querySelector('mark')?.getAttribute('data-color')).toBe('yellow');
    editor.commands.setContent('<p><mark data-color="blue">sky</mark> and <mark>sun</mark></p>');
    const marks = editor.getJSON().content![0]!.content!.filter((node) => node.marks).map((node) => [node.text, node.marks![0]!.attrs!.color]);
    expect(marks).toEqual([
      ['sky', 'blue'],
      ['sun', 'yellow'],
    ]);
    editor.destroy();
  });

  it('highlights the selection, reports it to the toolbar, and takes it off', () => {
    const editor = editorWith(doc(paragraph('Revenue grew')));
    editor.commands.setTextSelection({ from: 1, to: 8 });
    expect(editorState(editor, true, false)).toMatchObject({ highlight: null, highlighted: false });
    expect(setHighlight(editor, 'green')).toBe(true);
    expect(saved(editor)![0]).toEqual(highlighted('Revenue', 'green'));
    expect(editorState(editor, true, false)).toMatchObject({ highlight: 'green', highlighted: true });
    // Part highlighted: no one colour over all of it, but Remove highlight has something to do.
    editor.commands.setTextSelection({ from: 1, to: 13 });
    expect(editorState(editor, true, false)).toMatchObject({ highlight: null, highlighted: true });
    expect(unsetHighlight(editor)).toBe(true);
    expect(saved(editor)).toEqual([{ type: 'text', text: 'Revenue grew' }]);
    editor.destroy();
  });

  it('toggles the last colour picked (the shortcut)', () => {
    const editor = editorWith(doc(paragraph('One two')));
    editor.commands.setTextSelection({ from: 1, to: 4 });
    setHighlight(editor, 'blue');
    editor.commands.setTextSelection({ from: 5, to: 8 });
    editor.commands.toggleHighlight();
    expect(saved(editor)![2]).toEqual(highlighted('two', 'blue'));
    editor.commands.toggleHighlight();
    expect(saved(editor)![1]).toEqual({ type: 'text', text: ' two' });
    editor.destroy();
  });
});
