import type { Editor as EditorType } from '@tiptap/core';

/*
 * The editor runs in a web view; here it gets a DOM of its own from jsdom (as in editor-commands.test.ts).
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require('jsdom') as typeof import('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
const shared = ['document', 'navigator', 'Node', 'Text', 'Element', 'HTMLElement', 'MutationObserver', 'getSelection', 'getComputedStyle', 'DOMParser', 'Range', 'Selection', 'KeyboardEvent', 'Event', 'CustomEvent', 'requestAnimationFrame', 'cancelAnimationFrame', 'addEventListener', 'removeEventListener'] as const;
const scope = globalThis as unknown as Record<string, unknown>;
for (const name of shared) {
  const value = (dom.window as unknown as Record<string, unknown>)[name];
  scope[name] = typeof value === 'function' && /^[a-z]/.test(name) ? (value as (...args: unknown[]) => unknown).bind(dom.window) : value;
}

/* eslint-disable @typescript-eslint/no-require-imports */
const { Editor } = require('@tiptap/core') as typeof import('@tiptap/core');
const { BLOCK_TYPES, SPACE_TYPES, blockAttrChanges } = require('./block-ids') as typeof import('./block-ids');
const { pageExtensions } = require('./extensions') as typeof import('./extensions');
const { fromEditorNode, rememberOriginals, toEditorDoc, toPageDoc } = require('./page-doc') as typeof import('./page-doc');
/* eslint-enable @typescript-eslint/no-require-imports */

type Json = { type: string; attrs?: Record<string, unknown>; content?: Json[]; text?: string };
const p = (text = '', attrs?: Record<string, unknown>): Json => ({ type: 'paragraph', ...(attrs ? { attrs } : {}), ...(text ? { content: [{ type: 'text', text }] } : {}) });
const make = (...content: Json[]): EditorType =>
  new Editor({ element: document.createElement('div'), extensions: pageExtensions(), content: toEditorDoc({ type: 'doc', content } as never) });
const ids = (editor: EditorType) => editor.getJSON().content!.map((node) => node.attrs?.blockId ?? null);
const enter = (editor: EditorType) =>
  editor.view.someProp('handleKeyDown', (handle) => handle(editor.view, new KeyboardEvent('keydown', { key: 'Enter', cancelable: true })));

describe('block ids and writing spaces', () => {
  it('has the attributes the web schema gives: an id on every block type, a space on paragraphs', () => {
    expect(BLOCK_TYPES).toEqual(expect.arrayContaining(['paragraph', 'heading', 'bulletList', 'table', 'image', 'toggleBlock']));
    expect(SPACE_TYPES).toEqual(['paragraph']);
  });

  it('opening a page leaves it as it was; a change typed here names the block it touched, outside the undo history', () => {
    const editor = make(p('One'), p('Two'));
    expect(ids(editor)).toEqual([null, null]);
    editor.commands.insertContentAt(1, 'x');
    const named = ids(editor);
    expect(named[0]).toMatch(/^[A-Za-z0-9]{12}$/);
    expect(named[1]).toBeNull();
    editor.commands.undo();
    expect(ids(editor)[0]).toBe(named[0]);
    editor.destroy();
  });

  it('keeps one writing space when a space is split in the middle', () => {
    const editor = make(p('Hand notes', { blockId: 'room', space: 0.5 }));
    editor.commands.setTextSelection(5);
    enter(editor);
    const attrs = editor.getJSON().content!.map((node) => node.attrs);
    expect(attrs[0]).toMatchObject({ blockId: 'room', space: 0.5 });
    expect(attrs[1]?.blockId).not.toBe('room');
    expect(attrs[1]?.space).toBeNull();
    editor.destroy();
  });

  it('keeps ids and spaces through editing and saving, and Enter keeps the id with the words', () => {
    const original = { type: 'doc' as const, content: [p('Hello world', { blockId: 'hello' }), p('', { blockId: 'room', space: 0.5 }), p('End', { blockId: 'end' })] };
    const loaded = toEditorDoc(original);
    const editor = new Editor({ element: document.createElement('div'), extensions: pageExtensions(), content: loaded });
    const originals = rememberOriginals(original, editor.getJSON() as never);
    // Enter after "Hello ": the first half keeps the id.
    editor.commands.setTextSelection(7);
    enter(editor);
    expect(ids(editor)[0]).toBe('hello');
    const second = ids(editor)[1];
    expect(second).not.toBe('hello');
    // Enter at the start of "world": the words keep their id.
    editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 1);
    enter(editor);
    expect(ids(editor)[2]).toBe(second);
    const saved = toPageDoc(editor.getJSON() as never, originals);
    expect(saved.content.find((node) => node.attrs?.space)?.attrs).toEqual({ blockId: 'room', space: 0.5 });
    expect(saved.content.at(-1)).toEqual(original.content[2]);
    expect(new Set(saved.content.map((node) => node.attrs?.blockId)).size).toBe(saved.content.length);
    editor.destroy();
  });

  it('Enter at the start of a line, then Undo: the line keeps its id, and a space its room', () => {
    for (const attrs of [{ blockId: 'words' }, { blockId: 'words', space: 0.5 }]) {
      const editor = make(p('Before', { blockId: 'before' }), p('Hand notes', attrs), p('After', { blockId: 'after' }));
      editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 1);
      enter(editor);
      expect(ids(editor)[2]).toBe('words');
      const fresh = ids(editor)[1];
      expect(fresh).not.toBe('words');
      editor.commands.undo();
      expect(editor.getJSON().content!.map((node) => [node.attrs?.blockId, node.attrs?.space ?? null])).toEqual([['before', null], ['words', attrs.space ?? null], ['after', null]]);
      editor.commands.redo();
      expect(ids(editor)).toEqual(['before', fresh, 'words', 'after']);
      editor.destroy();
    }
  });

  it('words copied from inside a quote to past it, pasted into an empty quote line, join that quote', () => {
    const quote = (id: string, ...content: Json[]): Json => ({ type: 'blockquote', attrs: { blockId: id }, content });
    const editor = make(quote('q1', p('Quoted words here')), p('After the quote', { blockId: 'after' }), quote('q2', p('')));
    const doc = editor.state.doc;
    const slice = doc.slice(2 + 'Quoted '.length, doc.child(0).nodeSize + 1 + 'After the quote'.length);
    expect(slice.openStart).toBe(2);
    editor.commands.setTextSelection(doc.child(0).nodeSize + doc.child(1).nodeSize + 2);
    const pasted = editor.view.someProp('transformPasted', (transform) => transform(slice, editor.view, false)) ?? slice;
    editor.view.dispatch(editor.state.tr.replaceSelection(pasted));
    const content = editor.getJSON().content!;
    expect(content.map((node) => node.type)).toEqual(['blockquote', 'paragraph', 'blockquote', 'paragraph']);
    expect(content[2]!.attrs?.blockId).toBe('q2');
    const blocks: string[] = [];
    editor.state.doc.forEach((node) => blocks.push(node.textContent));
    expect(blocks).toEqual(['Quoted words here', 'After the quote', 'words here', 'After the quote']);
    editor.destroy();
  });

  it('Backspace right after a Markdown shortcut gives the characters back; Enter after a bold line stays bold', () => {
    const type = (editor: EditorType, text: string) => {
      for (const character of text) {
        const { from, to } = editor.state.selection;
        const handled = editor.view.someProp('handleTextInput', (handle) => handle(editor.view, from, to, character, () => editor.state.tr.insertText(character, from, to)));
        if (!handled) editor.view.dispatch(editor.state.tr.insertText(character, from, to));
      }
    };
    const backspace = (editor: EditorType) =>
      editor.view.someProp('handleKeyDown', (handle) => handle(editor.view, new KeyboardEvent('keydown', { key: 'Backspace', cancelable: true })));
    for (const shortcut of ['# ', '> ', '- ', '1. ', '[] ']) {
      const editor = make(p('Intro', { blockId: 'intro' }), p('', { blockId: 'line' }));
      editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 1);
      type(editor, shortcut);
      backspace(editor);
      expect([editor.state.doc.child(1).type.name, editor.state.doc.child(1).textContent]).toEqual(['paragraph', shortcut]);
      editor.destroy();
    }
    const bold = make({ type: 'paragraph', attrs: { blockId: 'styled' }, content: [{ type: 'text', text: 'Styled', marks: [{ type: 'bold' }] }] } as unknown as Json);
    bold.commands.setTextSelection(bold.state.doc.content.size - 1);
    enter(bold);
    expect((bold.state.storedMarks ?? []).map((mark) => mark.type.name)).toEqual(['bold']);
    bold.destroy();
  });

  it('shows a space as room, its height in column widths', () => {
    const editor = make(p('', { blockId: 'room', space: 0.4 }));
    const room = editor.view.dom.querySelector('p[data-space]') as HTMLElement;
    expect(room.getAttribute('data-space')).toBe('0.4');
    expect(room.getAttribute('style')).toContain('--space: 0.4');
    expect(fromEditorNode(editor.getJSON().content![0] as never)).toEqual({ type: 'paragraph', attrs: { blockId: 'room', space: 0.4 } });
    editor.destroy();
  });

  it('renames a later copy, drops a nested duplicate and keeps spaces in range', () => {
    const editor = make(
      p('a', { blockId: 'dup' }),
      p('b', { blockId: 'dup' }),
      { type: 'bulletList', attrs: { blockId: 'list' }, content: [{ type: 'listItem', content: [p('c', { blockId: 'dup' })] }] },
      p('', { blockId: 'big', space: 50 }),
    );
    let n = 0;
    const changes = blockAttrChanges(editor.state.doc, () => `new${++n}`);
    expect(changes).toEqual([
      { pos: 3, attr: 'blockId', value: 'new1' },
      { pos: 8, attr: 'blockId', value: null },
      { pos: 13, attr: 'space', value: 10 },
    ]);
    editor.destroy();
  });
});
