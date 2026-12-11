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
const { NodeSelection } = require('@tiptap/pm/state') as typeof import('@tiptap/pm/state');
const { BLOCK_TYPES, SPACE_TYPES, blockAttrChanges } = require('./block-ids') as typeof import('./block-ids');
const { pageExtensions } = require('./extensions') as typeof import('./extensions');
const { setBlock } = require('./editor-commands') as typeof import('./editor-commands');
const { dropEvent } = require('./soft-history') as typeof import('./soft-history');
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

  it('a space is a top-level paragraph\'s only: below the top level it goes, as the web\'s rules have it', () => {
    const editor = make(p('Intro', { blockId: 'a' }), p('Room', { blockId: 'b', space: 1.5 }));
    const schema = editor.schema;
    // A page stored with a space inside a list (an older editor, or a paste): the space attribute is cleared.
    const nested = schema.nodeFromJSON({ type: 'doc', content: [{ type: 'bulletList', attrs: { blockId: 'l' }, content: [{ type: 'listItem', content: [{ type: 'paragraph', attrs: { space: 1.5 }, content: [{ type: 'text', text: 'x' }] }] }] }] });
    const changes = blockAttrChanges(nested);
    expect(changes).toEqual([{ pos: 2, attr: 'space', value: null }]);
    // Turned into a list in the editor: a space no more.
    editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 2);
    expect(editor.commands.toggleBulletList()).toBe(true);
    expect(JSON.stringify(editor.getJSON()).includes('"space":1.5')).toBe(false);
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

  it('a block keeps its id through every block style, Ctrl+Alt+0 over several blocks too', () => {
    const editor = make(p('Words', { blockId: 'words' }), p('Other', { blockId: 'other' }));
    editor.commands.setTextSelection(2);
    for (const kind of ['heading1', 'bulletList', 'paragraph', 'codeBlock', 'blockquote', 'paragraph'] as const) {
      setBlock(editor, kind);
      expect([kind, editor.state.doc.child(0).attrs.blockId]).toEqual([kind, 'words']);
    }
    editor.commands.setContent(toEditorDoc({ type: 'doc', content: [{ type: 'heading', attrs: { level: 2, blockId: 'head' }, content: [{ type: 'text', text: 'Title' }] }, p('Body', { blockId: 'body' })] } as never));
    editor.commands.setTextSelection({ from: 1, to: editor.state.doc.content.size - 1 });
    expect(editor.commands.setParagraph()).toBe(true);
    expect(editor.getJSON().content!.map((node) => [node.type, node.attrs?.blockId])).toEqual([['paragraph', 'head'], ['paragraph', 'body']]);
    editor.destroy();
  });

  it('Undo and Redo fail softly: an event that no longer applies is dropped, and the page stays as it is', () => {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { redoDepth } = require('@tiptap/pm/history') as typeof import('@tiptap/pm/history');
    /* eslint-enable @typescript-eslint/no-require-imports */
    // Enter at the start of a line (the empty half's new id is part of the change), then Undo. The Redo event's
    // id step is made to throw as a stale step does on a device ("Position 3 out of range").
    const staleRedo = (soft: boolean) => {
      const editor = new Editor({
        element: document.createElement('div'),
        extensions: pageExtensions().filter((extension) => soft || (extension.name !== 'softHistory' && extension.name !== 'softHistoryInput')),
        content: toEditorDoc({ type: 'doc', content: [p('One', { blockId: 'one' }), p('Two', { blockId: 'two' })] } as never),
      });
      editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 1);
      enter(editor);
      editor.commands.undo();
      const history = (editor.state as unknown as Record<string, { undone: { items: { forEach(f: (item: { step?: { apply: unknown; constructor: { name: string } } }) => void): void } } }>)['history$']!;
      history.undone.items.forEach((item) => {
        if (item.step && item.step.constructor.name === 'AttrStep') item.step.apply = () => { throw new RangeError('Position 3 out of range'); };
      });
      return editor;
    };
    const plain = staleRedo(false);
    expect(() => plain.commands.redo()).toThrow(/out of range/);
    plain.destroy();
    const soft = staleRedo(true);
    const before = soft.getJSON();
    expect(redoDepth(soft.state)).toBe(1);
    expect(() => soft.commands.redo()).not.toThrow();
    expect(soft.getJSON()).toEqual(before);
    expect(redoDepth(soft.state)).toBe(0);
    // The toolbar's undo and the browser's own (beforeinput historyRedo) take the same path.
    const again = staleRedo(true);
    let prevented = false;
    const event = { inputType: 'historyRedo', preventDefault: () => (prevented = true) } as unknown as InputEvent;
    expect(again.view.someProp('handleDOMEvents', (handlers) => handlers.beforeinput?.(again.view, event))).toBe(true);
    expect(prevented).toBe(true);
    expect(redoDepth(again.state)).toBe(0);
    again.destroy();
    soft.destroy();
    expect(typeof dropEvent).toBe('function');
  });

  it('Select All, Delete, `1. a`, select `a`, then Undo, Undo, Undo brings the deleted lines back, as before', () => {
    const type = (editor: EditorType, text: string) => {
      for (const character of text) {
        const { from, to } = editor.state.selection;
        const handled = editor.view.someProp('handleTextInput', (handle) => handle(editor.view, from, to, character, () => editor.state.tr.insertText(character, from, to)));
        if (!handled) editor.view.dispatch(editor.state.tr.insertText(character, from, to));
      }
    };
    const key = (editor: EditorType, name: string) => editor.view.someProp('handleKeyDown', (handle) => handle(editor.view, new KeyboardEvent('keydown', { key: name, cancelable: true })));
    const editor = make(p('First line', { blockId: 'first' }), p('Second line', { blockId: 'second' }), p('Third line', { blockId: 'third' }));
    editor.commands.selectAll();
    key(editor, 'Delete');
    type(editor, '1. a');
    const end = editor.state.selection.from;
    editor.commands.setTextSelection({ from: end - 1, to: end });
    expect(() => {
      editor.commands.undo();
      editor.commands.undo();
      editor.commands.undo();
    }).not.toThrow();
    const lines: string[] = [];
    editor.state.doc.forEach((node) => lines.push(node.textContent));
    expect(lines).toEqual(['First line', 'Second line', 'Third line']);
    editor.destroy();
  });

  it('a Markdown shortcut at the start of a line keeps its id on the new block, as the web editor', () => {
    const type = (editor: EditorType, text: string) => {
      for (const character of text) {
        const { from, to } = editor.state.selection;
        const handled = editor.view.someProp('handleTextInput', (handle) => handle(editor.view, from, to, character, () => editor.state.tr.insertText(character, from, to)));
        if (!handled) editor.view.dispatch(editor.state.tr.insertText(character, from, to));
      }
    };
    for (const shortcut of ['# ', '> ', '- ', '1. ', '[] ']) {
      const editor = make(p('', { blockId: 'line' }), p('Other', { blockId: 'other' }));
      editor.commands.setTextSelection(1);
      type(editor, shortcut);
      expect([shortcut, ids(editor)]).toEqual([shortcut, ['line', 'other']]);
      const nested: string[] = [];
      editor.state.doc.descendants((node, _pos, parent) => {
        if (parent !== editor.state.doc && typeof node.attrs.blockId === 'string') nested.push(node.attrs.blockId);
        return true;
      });
      expect(nested).toEqual([]);
      editor.destroy();
    }
  });

  it("a deleted block's id does not pass to the block that takes its place, whatever it says", () => {
    const replaced = make(p('Gone words', { blockId: 'gone' }), p('Kept', { blockId: 'kept' }));
    replaced.view.dispatch(replaced.state.tr.replaceWith(0, replaced.state.doc.child(0).nodeSize, replaced.schema.nodes.paragraph!.create(null, replaced.schema.text('Something else'))));
    expect(ids(replaced)[0]).not.toBe('gone');
    replaced.destroy();
    // An unnamed line below (a page saved before ids) does not take it either, whether its words hold the deleted
    // block's, sit inside them, or both lines are empty.
    for (const [gone, next] of [['Yes, ship it', 'Yes'], ['Budget', 'Budget review on Friday'], ['', '']]) {
      const editor = make(p(gone, { blockId: 'gone' }), p(next), p('Kept', { blockId: 'kept' }));
      editor.view.dispatch(editor.state.tr.delete(0, editor.state.doc.child(0).nodeSize));
      const [id] = ids(editor);
      expect(id).toBeTruthy();
      expect(id).not.toBe('gone');
      editor.destroy();
    }
  });

  it("deleted blocks' ids do not pass to an unnamed line below: several lines at once, or a block picked and deleted", () => {
    // Two lines deleted together, with an unnamed line after them.
    const two = make(p('One', { blockId: 'one' }), p('Two', { blockId: 'two' }), p('Alpha beta gamma'));
    two.view.dispatch(two.state.tr.delete(0, two.state.doc.child(0).nodeSize + two.state.doc.child(1).nodeSize));
    const [left] = ids(two);
    expect(two.state.doc.child(0).textContent).toBe('Alpha beta gamma');
    expect(left).toBeTruthy();
    expect(['one', 'two']).not.toContain(left);
    two.destroy();
    // A block picked as a whole (NodeSelection) and deleted, with an unnamed line after it.
    const picked = make(p('Picked', { blockId: 'picked' }), p('Unnamed line'));
    picked.view.dispatch(picked.state.tr.setSelection(NodeSelection.create(picked.state.doc, 0)));
    picked.commands.deleteSelection();
    const [next] = ids(picked);
    expect(picked.state.doc.child(0).textContent).toBe('Unnamed line');
    expect(next).toBeTruthy();
    expect(next).not.toBe('picked');
    picked.destroy();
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
