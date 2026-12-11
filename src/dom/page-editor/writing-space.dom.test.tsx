import { Editor, type JSONContent } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';

import { SPACE_DEFAULT } from './block-ids';
import { applySuggestion, editorState, insertBlock } from './editor-commands';
import { pageExtensions } from './extensions';
import { rememberOriginals, toPageDoc, type PageDocument } from './page-doc';
import { armedSpace, endsOnEmptyLine, insertSpaceAfter, isSpace, removeSpace, spacesAllowed, WRITING_SPACE_KEY, writeAtEnd } from './writing-space';

/**
 * Writing spaces in the app's page editor (jest's `dom` project): the web's own tests
 * (ensemblework/ensemble, apps/hub-web/components/editor/writing-space.test.ts), case for case, on the app's
 * editor; a space "selected" here is armed (plugin state, the caret kept in it) instead of the web's block
 * selection. Then the app's own: the keyboard's insertions, paste and Enter on an armed space, a held key, an IME,
 * Remove writing space from the + panel, Insert space and a tap below the text.
 */

type Json = Record<string, unknown>;
const p = (text = '', attrs: Json = {}): Json => ({ type: 'paragraph', attrs, ...(text ? { content: [{ type: 'text', text }] } : {}) });
const space = (text = '', id = 'sp'): Json => p(text, { blockId: id, space: 0.5 });

const editors: Editor[] = [];
function make(content: Json[], allowed = true) {
  const element = document.createElement('div');
  document.body.appendChild(element);
  const editor = new Editor({ element, extensions: pageExtensions({ handlers: () => ({ spacesAllowed: () => allowed }) }), content: { type: 'doc', content } as JSONContent });
  editors.push(editor);
  return editor;
}
afterEach(() => {
  for (const editor of editors.splice(0)) editor.destroy();
  document.body.innerHTML = '';
});

const keyDown = (editor: Editor, key: string, init: KeyboardEventInit = {}) =>
  editor.view.someProp('handleKeyDown', (handle) => handle(editor.view, new KeyboardEvent('keydown', { key, cancelable: true, ...init })));
const press = (editor: Editor, key: string) => keyDown(editor, key);
const spaces = (editor: Editor) => editor.getJSON().content!.map((node) => node.attrs?.space ?? null);
const texts = (editor: Editor) => editor.getJSON().content!.map((node) => (node.content ?? []).map((child) => child.text ?? '').join(''));
const selectedSpacePos = (editor: Editor) => armedSpace(editor.state);
/** Arms the space at `pos`, as a first press beside it does. */
const arm = (editor: Editor, pos: number) => editor.view.dispatch(editor.state.tr.setMeta(WRITING_SPACE_KEY, { arm: pos }));
/** A `beforeinput` the keyboard sends, with the target range from `from` to `to` (document positions). */
function beforeInput(editor: Editor, inputType: string, from?: number, to?: number, extra: Record<string, unknown> = {}) {
  const a = from === undefined ? null : editor.view.domAtPos(from);
  const b = to === undefined ? null : editor.view.domAtPos(to);
  let prevented = false;
  const event = {
    inputType,
    isComposing: false,
    getTargetRanges: () => (a && b ? [{ startContainer: a.node, startOffset: a.offset, endContainer: b.node, endOffset: b.offset }] : []),
    preventDefault: () => (prevented = true),
    ...extra,
  };
  const handled = editor.view.someProp('handleDOMEvents', (handlers) => handlers.beforeinput?.(editor.view, event as unknown as InputEvent));
  return { handled: Boolean(handled), prevented };
}
const region = () => document.querySelector('[role="status"][aria-live="polite"]');
const spoken = async () => {
  await new Promise((resolve) => requestAnimationFrame(resolve));
  return region()?.textContent ?? '';
};
const reset = (editor: Editor, content: Json[]) => editor.commands.setContent({ type: 'doc', content } as JSONContent);

test('/space makes an empty line a writing space, or adds one after a line with text or a list', () => {
  const editor = make([p('Intro', { blockId: 'a' }), p('', { blockId: 'b' }), { type: 'bulletList', attrs: { blockId: 'l' }, content: [{ type: 'listItem', content: [p('item')] }] }]);
  editor.commands.setTextSelection(8);
  editor.commands.insertContent('/space');
  applySuggestion(editor, { from: 8, to: 14 }, { type: 'block', block: 'space' });
  expect(spaces(editor)).toEqual([null, SPACE_DEFAULT, null]);
  // The empty line itself became the space, and keeps its id.
  expect(editor.getJSON().content![1]!.attrs!.blockId).toBe('b');
  editor.commands.setTextSelection(3);
  editor.commands.insertWritingSpace();
  expect(spaces(editor)).toEqual([null, SPACE_DEFAULT, SPACE_DEFAULT, null]);
  expect(texts(editor)).toEqual(['Intro', '', '', '']);
  expect(editor.state.selection.$from.parent).toBe(editor.state.doc.child(1));
  // A list item's space goes after the whole list.
  editor.view.dispatch(insertSpaceAfter(editor.state, editor.state.doc.content.size - 3)!);
  expect(editor.state.doc.lastChild!.attrs.space).toBe(SPACE_DEFAULT);
  expect(editor.state.doc.child(editor.state.doc.childCount - 2).type.name).toBe('bulletList');
});

test('typing into a space keeps it a space; Enter at its end starts an ordinary line', () => {
  const editor = make([p('Above', { blockId: 'a' }), space()]);
  editor.commands.setTextSelection(editor.state.doc.content.size - 1);
  editor.commands.insertContent('Handwritten title');
  expect(spaces(editor)).toEqual([null, 0.5]);
  editor.commands.enter();
  expect(spaces(editor)).toEqual([null, 0.5, null]);
  expect(texts(editor)).toEqual(['Above', 'Handwritten title', '']);
});

test('Backspace or Delete next to a space selects it first; a second press removes it', () => {
  const editor = make([p('Above', { blockId: 'a' }), space(), p('Below', { blockId: 'c' })]);
  const at = editor.state.doc.child(0).nodeSize;
  editor.commands.setTextSelection(at + 1);
  press(editor, 'Backspace');
  expect(selectedSpacePos(editor)).toBe(at);
  expect(spaces(editor)).toEqual([null, 0.5, null]);
  press(editor, 'Backspace');
  expect(texts(editor)).toEqual(['Above', 'Below']);
  // From the end of the line above: the space's text is not pulled up.
  reset(editor, [p('Above', { blockId: 'a' }), space('Notes')]);
  editor.commands.setTextSelection(6);
  press(editor, 'Delete');
  expect(selectedSpacePos(editor)).toBe(editor.state.doc.child(0).nodeSize);
  expect(texts(editor)).toEqual(['Above', 'Notes']);
});

test('a second press on a selected space keeps its text, as Remove space does', () => {
  const editor = make([p('Above', { blockId: 'a' }), space('Hand notes'), p('Below', { blockId: 'c' })]);
  const at = editor.state.doc.child(0).nodeSize;
  editor.commands.setTextSelection(at + 1);
  press(editor, 'Backspace');
  expect(selectedSpacePos(editor)).toBe(at);
  press(editor, 'Backspace');
  expect(texts(editor)).toEqual(['Above', 'Hand notes', 'Below']);
  expect(spaces(editor)).toEqual([null, null, null]);
  expect(editor.getJSON().content![1]!.attrs!.blockId).toBe('sp');
});

test('every key that deletes, and each way a deletion reaches a space, selects the space first', () => {
  const editor = make([p('Above', { blockId: 'a' }), space(), p('Below', { blockId: 'c' })]);
  const at = editor.state.doc.child(0).nodeSize;
  for (const init of [{}, { ctrlKey: true }, { shiftKey: true }] as KeyboardEventInit[]) {
    reset(editor, [p('Above', { blockId: 'a' }), space(), p('Below', { blockId: 'c' })]);
    editor.commands.setTextSelection(at + 1);
    keyDown(editor, 'Backspace', init);
    expect([JSON.stringify(init), selectedSpacePos(editor)]).toEqual([JSON.stringify(init), at]);
    if (init.shiftKey) continue;
    reset(editor, [p('Above', { blockId: 'a' }), space(), p('Below', { blockId: 'c' })]);
    editor.commands.setTextSelection(at - 1);
    keyDown(editor, 'Delete', init);
    expect([JSON.stringify(init), selectedSpacePos(editor)]).toEqual([JSON.stringify(init), at]);
  }
  // Delete inside an empty space would take it whole.
  reset(editor, [p('Above', { blockId: 'a' }), space(), p('Below', { blockId: 'c' })]);
  editor.commands.setTextSelection(at + 1);
  press(editor, 'Delete');
  expect(selectedSpacePos(editor)).toBe(at);
  expect(spaces(editor)).toEqual([null, 0.5, null]);
  // Delete at the end of a list or a quote above a space would pull the space into it.
  for (const wrapper of [
    { type: 'bulletList', attrs: { blockId: 'l' }, content: [{ type: 'listItem', content: [p('one')] }, { type: 'listItem', content: [p('two')] }] },
    { type: 'blockquote', attrs: { blockId: 'q' }, content: [p('quoted')] },
  ]) {
    reset(editor, [wrapper, space('Room', 'sp')]);
    const end = editor.state.doc.child(0).nodeSize;
    editor.commands.setTextSelection(end - (wrapper.type === 'bulletList' ? 3 : 2));
    press(editor, 'Delete');
    expect([wrapper.type, selectedSpacePos(editor)]).toEqual([wrapper.type, end]);
    expect(spaces(editor)).toEqual([null, 0.5]);
  }
});

test('Backspace at the very start of the block after an empty space selects the space; a blank caret line goes instead', async () => {
  const editor = make([space(), p('After', { blockId: 'a' })]);
  const region = () => document.querySelector('[role="status"][aria-live="polite"]');
  expect(region()).not.toBeNull();
  const at = editor.state.doc.child(0).nodeSize;
  editor.commands.setTextSelection(at + 1);
  press(editor, 'Backspace');
  expect(selectedSpacePos(editor)).toBe(0);
  expect(spaces(editor)).toEqual([0.5, null]);
  // VoiceOver hears what is selected and what a second press does.
  await new Promise((resolve) => requestAnimationFrame(resolve));
  expect(region()?.textContent).toMatch(/Writing space selected/);
  // A blank caret line after an empty space goes; the caret lands in the space.
  reset(editor, [space(), p('', { blockId: 'blank' }), p('End', { blockId: 'e' })]);
  editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 1);
  press(editor, 'Backspace');
  expect(texts(editor)).toEqual(['', 'End']);
  expect(spaces(editor)).toEqual([0.5, null]);
  expect(editor.state.selection.from).toBe(1);
  // The first line of a list right after an empty space.
  reset(editor, [space(), { type: 'bulletList', attrs: { blockId: 'l' }, content: [{ type: 'listItem', content: [p('one')] }] }]);
  editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 3);
  press(editor, 'Backspace');
  expect(selectedSpacePos(editor)).toBe(0);
});

test("a selection from the line above into a space's text, taken out with a key, leaves the space and its room", () => {
  for (const key of ['Backspace', 'Delete']) {
    const editor = make([p('Above the room', { blockId: 'a' }), space('Room text'), p('Below', { blockId: 'c' })]);
    const at = editor.state.doc.child(0).nodeSize;
    editor.commands.setTextSelection({ from: 1 + 'Above '.length, to: at + 1 + 'Room '.length });
    press(editor, key);
    expect([key, texts(editor)]).toEqual([key, ['Above ', 'text', 'Below']]);
    expect(spaces(editor)).toEqual([null, 0.5, null]);
    expect(editor.state.selection.from).toBe(1 + 'Above '.length);
  }
});

test('any Backspace or Delete while a space is selected alone removes it as Remove space does', () => {
  const editor = make([p('Above', { blockId: 'a' }), space('Kept'), p('Below', { blockId: 'c' })]);
  const at = editor.state.doc.child(0).nodeSize;
  arm(editor, at);
  keyDown(editor, 'Backspace', { altKey: true, shiftKey: true, ctrlKey: true });
  expect(texts(editor)).toEqual(['Above', 'Kept', 'Below']);
  expect(spaces(editor)).toEqual([null, null, null]);
});

test('a blank line beside a space goes before the space does', () => {
  const editor = make([p('Above', { blockId: 'a' }), p('', { blockId: 'blank' }), space('Notes'), p('', { blockId: 'after' })]);
  const at = editor.state.doc.child(0).nodeSize + editor.state.doc.child(1).nodeSize;
  editor.commands.setTextSelection(at + 1);
  press(editor, 'Backspace');
  expect(texts(editor)).toEqual(['Above', 'Notes', '']);
  expect(spaces(editor)).toEqual([null, 0.5, null]);
  expect(editor.state.selection.from).toBe(editor.state.doc.child(0).nodeSize + 1);
  // Delete on a blank line before a space takes the blank line.
  reset(editor, [p('Above', { blockId: 'a' }), p('', { blockId: 'blank' }), space()]);
  editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 1);
  press(editor, 'Delete');
  expect(spaces(editor)).toEqual([null, 0.5]);
  expect(editor.state.doc.childCount).toBe(2);
});

test("the keyboard's own deletion into a space (the iPad's on-screen keyboard, or a key before the caret moved) selects it instead", () => {
  const editor = make([p('Above', { blockId: 'a' }), space('Notes'), p('Below', { blockId: 'c' })]);
  const at = editor.state.doc.child(0).nodeSize;
  const from = editor.view.domAtPos(at - 1);
  const to = editor.view.domAtPos(at + 1);
  let prevented = false;
  const event = { inputType: 'deleteContentBackward', getTargetRanges: () => [{ startContainer: from.node, startOffset: from.offset, endContainer: to.node, endOffset: to.offset }], preventDefault: () => (prevented = true) };
  const handled = editor.view.someProp('handleDOMEvents', (handlers) => handlers.beforeinput?.(editor.view, event as unknown as InputEvent));
  expect([Boolean(handled), prevented]).toEqual([true, true]);
  expect(selectedSpacePos(editor)).toBe(at);
  expect(texts(editor)).toEqual(['Above', 'Notes', 'Below']);
  // A deletion inside the space's text is left to the keyboard (once the caret moved: while the space is armed, the
  // next deletion is the second press, and removes it).
  editor.commands.setTextSelection(at + 3);
  const inside = editor.view.domAtPos(at + 3);
  const plain = { ...event, getTargetRanges: () => [{ startContainer: inside.node, startOffset: inside.offset - 1, endContainer: inside.node, endOffset: inside.offset }] };
  expect(editor.view.someProp('handleDOMEvents', (handlers) => handlers.beforeinput?.(editor.view, plain as unknown as InputEvent))).toBeFalsy();
});

test('/space on a space keeps its height; a space turned into a list is a space no more, and Undo brings it back', () => {
  const editor = make([p('Intro', { blockId: 'a' }), p('', { blockId: 'room', space: 1.5 })]);
  editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 1);
  expect(editor.commands.insertWritingSpace()).toBe(true);
  expect(spaces(editor)).toEqual([null, 1.5]);
  expect(editor.commands.toggleBulletList()).toBe(true);
  const list = editor.getJSON().content![1]!;
  expect(list.type).toBe('bulletList');
  expect(JSON.stringify(list).includes('"space":1.5')).toBe(false);
  expect(editor.commands.undo()).toBe(true);
  expect(spaces(editor)).toEqual([null, 1.5]);
});

test('Remove space: an empty space goes, one with text becomes an ordinary line, the only line stays', () => {
  const editor = make([p('Above', { blockId: 'a' }), space(), space('Kept text', 'sq')]);
  const at = editor.state.doc.child(0).nodeSize;
  editor.view.dispatch(removeSpace(editor.state, at)!);
  expect(texts(editor)).toEqual(['Above', 'Kept text']);
  editor.view.dispatch(removeSpace(editor.state, at)!);
  expect(spaces(editor)).toEqual([null, null]);
  expect(editor.getJSON().content![1]!.attrs!.blockId).toBe('sq');
  expect(removeSpace(editor.state, 0)).toBeNull();
  reset(editor, [space()]);
  editor.view.dispatch(removeSpace(editor.state, 0)!);
  expect(spaces(editor)).toEqual([null]);
  expect(editor.state.doc.childCount).toBe(1);
});

test('Insert space is offered only with drawings on; a space shows its room either way', () => {
  const off = make([space('x')], false);
  const on = make([p('x')], true);
  expect(spacesAllowed(off)).toBe(false);
  expect(spacesAllowed(on)).toBe(true);
  expect(isSpace(off.state.doc.firstChild)).toBe(true);
  const room = off.view.dom.querySelector<HTMLElement>('p[data-space]')!;
  expect(room.getAttribute('data-space')).toBe('0.5');
  expect(room.getAttribute('style') ?? '').toMatch(/--space: ?0.5/);
  on.setEditable(false);
  expect(spacesAllowed(on)).toBe(false);
});

test('the space the caret is in is marked, so it shows its outline', () => {
  const editor = make([p('Above', { blockId: 'a' }), space()]);
  editor.commands.setTextSelection(2);
  expect(editor.view.dom.querySelector('.is-current-space')).toBeNull();
  editor.commands.setTextSelection(editor.state.doc.content.size - 1);
  expect(editor.view.dom.querySelector('p[data-space].is-current-space')).not.toBeNull();
});

test('Undo after removing a space with Backspace brings back the space and nothing else changes', () => {
  const editor = make([p('Intro', { blockId: 'a' }), space(), p('Totals', { blockId: 't', space: 0.25 }), p('Next line', { blockId: 'n' })]);
  editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 1);
  press(editor, 'Backspace');
  press(editor, 'Backspace');
  expect(texts(editor)).toEqual(['Intro', 'Totals', 'Next line']);
  expect(editor.commands.undo()).toBe(true);
  expect(texts(editor)).toEqual(['Intro', '', 'Totals', 'Next line']);
  expect(spaces(editor)).toEqual([null, 0.5, 0.25, null]);
});

test("cut over a selection from above into a space's text puts it on the clipboard and leaves the space and its room", () => {
  const editor = make([p('Above the room', { blockId: 'a' }), space('Room text'), p('Below', { blockId: 'c' })]);
  const at = editor.state.doc.child(0).nodeSize;
  editor.commands.setTextSelection({ from: 1 + 'Above '.length, to: at + 1 + 'Room '.length });
  const data: Record<string, string> = {};
  let prevented = false;
  const event = { type: 'cut', clipboardData: { clearData: () => undefined, setData: (type: string, value: string) => (data[type] = value) }, preventDefault: () => (prevented = true) };
  const handled = editor.view.someProp('handleDOMEvents', (handlers) => handlers.cut?.(editor.view, event as unknown as ClipboardEvent));
  expect([Boolean(handled), prevented]).toEqual([true, true]);
  expect(data['text/plain'] ?? '').toMatch(/the room[\s\S]*Room/);
  expect(texts(editor)).toEqual(['Above ', 'text', 'Below']);
  expect(spaces(editor)).toEqual([null, 0.5, null]);
});

test("the keyboard's deletion of a blank line below an empty space leaves the caret in the space, whatever caret the editor last saw", () => {
  const editor = make([p('Above', { blockId: 'a' }), space(), p('', { blockId: 'blank' }), p('Below', { blockId: 'c' })]);
  const at = editor.state.doc.child(0).nodeSize;
  editor.commands.setTextSelection(2);
  const from = editor.view.domAtPos(at + 1);
  const to = editor.view.domAtPos(at + editor.state.doc.child(1).nodeSize + 1);
  const event = { inputType: 'deleteContentBackward', getTargetRanges: () => [{ startContainer: from.node, startOffset: from.offset, endContainer: to.node, endOffset: to.offset }], preventDefault: () => undefined };
  expect(editor.view.someProp('handleDOMEvents', (handlers) => handlers.beforeinput?.(editor.view, event as unknown as InputEvent))).toBeTruthy();
  expect(texts(editor)).toEqual(['Above', '', 'Below']);
  expect(spaces(editor)).toEqual([null, 0.5, null]);
  expect(editor.state.selection.from).toBe(at + 1);
});

// The app's own.

test('Remove writing space from the + panel, and the state that offers it', () => {
  const editor = make([p('Above', { blockId: 'a' }), space('Room'), p('Below', { blockId: 'c' })]);
  editor.commands.setTextSelection(3);
  expect(editorState(editor, true, false).inSpace).toBe(false);
  expect(editor.commands.removeWritingSpace()).toBe(false);
  const at = editor.state.doc.child(0).nodeSize;
  editor.commands.setTextSelection(at + 2);
  expect(editorState(editor, true, false).inSpace).toBe(true);
  // From the panel, as a suggestion row picked: the space with text becomes a line, its id kept.
  expect(applySuggestion(editor, { from: at + 2, to: at + 2 }, { type: 'removeSpace' })).toBe(true);
  expect(spaces(editor)).toEqual([null, null, null]);
  expect(editor.getJSON().content![1]!.attrs!.blockId).toBe('sp');
});

test('+ Writing space before the page was touched goes at the end; once touched, after the caret', () => {
  const editor = make([p('One', { blockId: 'a' }), p('Two', { blockId: 'b' })]);
  editor.commands.setTextSelection(2);
  expect(insertBlock(editor, 'space', false)).toBe(true);
  expect(spaces(editor)).toEqual([null, null, SPACE_DEFAULT]);
  editor.commands.setTextSelection(2);
  expect(insertBlock(editor, 'space', true)).toBe(true);
  expect(spaces(editor)).toEqual([null, SPACE_DEFAULT, null, SPACE_DEFAULT]);
});

// The review of the port: an armed space is never a range the keyboard can replace.

test('an armed space keeps the caret in it: the keyboard inserts, dictation, QuickType, Enter and paste land in the space', async () => {
  const editor = make([p('Above', { blockId: 'a' }), space('Notes'), p('Below', { blockId: 'c' })]);
  const at = editor.state.doc.child(0).nodeSize;
  // Arm it from the line above (Delete at its end): the caret goes to the end of the space's text.
  editor.commands.setTextSelection(at - 1);
  press(editor, 'Delete');
  expect(selectedSpacePos(editor)).toBe(at);
  expect(editor.state.selection).toBeInstanceOf(TextSelection);
  expect([editor.state.selection.empty, editor.state.selection.from]).toEqual([true, at + 1 + 'Notes'.length]);
  expect(editor.view.dom.querySelector('p[data-space].is-armed-space')).not.toBeNull();
  expect(await spoken()).toMatch(/Writing space selected/);
  // Text the keyboard inserts itself (a letter, dictation, a QuickType pick) is the keyboard's: not stopped.
  for (const inputType of ['insertText', 'insertReplacementText']) expect(beforeInput(editor, inputType, undefined, undefined, { data: ' more' })).toEqual({ handled: false, prevented: false });
  editor.commands.insertContent(' more');
  expect(texts(editor)).toEqual(['Above', 'Notes more', 'Below']);
  expect(spaces(editor)).toEqual([null, 0.5, null]);
  expect(selectedSpacePos(editor)).toBeNull();
  // Paste over an armed space goes in at the caret: the space keeps its room and its id.
  arm(editor, at);
  // (jsdom has no ClipboardEvent: a stand-in for the one the paste came with.)
  editor.view.pasteText(' pasted', { preventDefault: () => undefined, clipboardData: null } as unknown as ClipboardEvent);
  expect(texts(editor)).toEqual(['Above', 'Notes more pasted', 'Below']);
  expect(editor.getJSON().content![1]!.attrs).toMatchObject({ blockId: 'sp', space: 0.5 });
  // Enter at its end starts an ordinary line, as in any space.
  arm(editor, at);
  editor.commands.enter();
  expect(spaces(editor)).toEqual([null, 0.5, null, null]);
});

test("the keyboard's own deletion on an armed space (no key event first) removes it as Remove space does", async () => {
  const editor = make([p('Above', { blockId: 'a' }), space('Kept'), p('Below', { blockId: 'c' })]);
  const at = editor.state.doc.child(0).nodeSize;
  editor.commands.setTextSelection(at + 1);
  arm(editor, at);
  expect(beforeInput(editor, 'deleteContentBackward', at + 1, at + 1)).toEqual({ handled: true, prevented: true });
  expect(texts(editor)).toEqual(['Above', 'Kept', 'Below']);
  expect(spaces(editor)).toEqual([null, null, null]);
  expect(await spoken()).toBe('Writing space removed.');
});

test("every deletion the keyboard sends beside or in an empty space arms it first; a cut of a selection is left alone", () => {
  const editor = make([p('Above', { blockId: 'a' }), space(), p('Below', { blockId: 'c' })]);
  const reset2 = () => {
    reset(editor, [p('Above', { blockId: 'a' }), space(), p('Below', { blockId: 'c' })]);
    return editor.state.doc.child(0).nodeSize;
  };
  for (const inputType of ['deleteContentBackward', 'deleteWordBackward', 'deleteSoftLineBackward', 'deleteHardLineBackward', 'deleteContentForward']) {
    // From the end of the line above into the empty space.
    let at = reset2();
    editor.commands.setTextSelection(at - 1);
    expect([inputType, beforeInput(editor, inputType, at - 1, at + 1).prevented, selectedSpacePos(editor)]).toEqual([inputType, true, at]);
    // Inside the empty space, to the start of the line after.
    at = reset2();
    editor.commands.setTextSelection(at + 1);
    expect([inputType, beforeInput(editor, inputType, at + 1, at + 3).prevented, selectedSpacePos(editor)]).toEqual([inputType, true, at]);
    // From the start of the line after, back into the empty space.
    at = reset2();
    editor.commands.setTextSelection(at + 3);
    expect([inputType, beforeInput(editor, inputType, at + 1, at + 3).prevented, selectedSpacePos(editor)]).toEqual([inputType, true, at]);
    expect(spaces(editor)).toEqual([null, 0.5, null]);
  }
  // A cut of a text selection is the editor's own.
  const at = reset2();
  editor.commands.setTextSelection({ from: 2, to: 4 });
  const selection = document.getSelection();
  selection?.removeAllRanges();
  const range = document.createRange();
  range.selectNodeContents(editor.view.dom.querySelector('p')!);
  selection?.addRange(range);
  expect(beforeInput(editor, 'deleteByCut', 1, at + 1).handled).toBe(false);
});

test("an IME's composition is never guarded, and a held deleting key never removes an armed space", () => {
  const editor = make([p('Above', { blockId: 'a' }), space(), p('Below', { blockId: 'c' })]);
  const at = editor.state.doc.child(0).nodeSize;
  editor.commands.setTextSelection(at + 1);
  expect(beforeInput(editor, 'deleteCompositionText', at - 1, at + 1, { isComposing: true })).toEqual({ handled: false, prevented: false });
  expect(selectedSpacePos(editor)).toBeNull();
  // Held Backspace from the line below: the first press arms the space, the repeats do nothing more.
  editor.commands.setTextSelection(at + editor.state.doc.child(1).nodeSize + 1);
  keyDown(editor, 'Backspace');
  expect(selectedSpacePos(editor)).toBe(at);
  for (let i = 0; i < 3; i += 1) expect(keyDown(editor, 'Backspace', { repeat: true })).toBe(true);
  expect(spaces(editor)).toEqual([null, 0.5, null]);
  expect(texts(editor)).toEqual(['Above', '', 'Below']);
  // Let go and press again: it goes.
  keyDown(editor, 'Backspace');
  expect(texts(editor)).toEqual(['Above', 'Below']);
});

test('on a Mac keyboard, Option+D, Ctrl-d and Ctrl-h are guarded as Delete and Backspace are', () => {
  // The editor, its keymaps and the guard loaded afresh on a Mac, where TipTap binds Alt-d, Ctrl-d and Ctrl-h.
  const platform = jest.spyOn(window.navigator, 'platform', 'get').mockReturnValue('MacIntel');
  try {
    jest.isolateModules(() => {
      const { Editor: MacEditor } = jest.requireActual<typeof import('@tiptap/core')>('@tiptap/core');
      const { pageExtensions: macExtensions } = jest.requireActual<typeof import('./extensions')>('./extensions');
      const { armedSpace: macArmed, WRITING_SPACE_KEY: macKey } = jest.requireActual<typeof import('./writing-space')>('./writing-space');
      const element = document.createElement('div');
      document.body.appendChild(element);
      const editor = new MacEditor({ element, extensions: macExtensions({ handlers: () => ({ spacesAllowed: () => true }) }), content: { type: 'doc', content: [p('Above', { blockId: 'a' }), space(), p('Below', { blockId: 'c' })] } as JSONContent });
      editors.push(editor as unknown as Editor);
      const mac = editor as unknown as Editor;
      const at = mac.state.doc.child(0).nodeSize;
      // Option+D: "∂" with Alt, the D key's code; the keymap reads it as Alt-d (delete forward).
      const optionD = (repeat = false) => {
        const event = new KeyboardEvent('keydown', { key: '∂', altKey: true, keyCode: 68, repeat, cancelable: true });
        if (event.keyCode !== 68) Object.defineProperty(event, 'keyCode', { value: 68 });
        return mac.view.someProp('handleKeyDown', (handle) => handle(mac.view, event));
      };

      // At the end of the line above, Option+D would join the space into it: it arms the space instead.
      mac.commands.setTextSelection(at - 1);
      expect(optionD()).toBe(true);
      expect(macArmed(mac.state)).toBe(at);
      expect([spaces(mac), texts(mac)]).toEqual([[null, 0.5, null], ['Above', '', 'Below']]);
      // Held, it does nothing more; pressed again, the armed space goes as Delete takes it.
      expect(optionD(true)).toBe(true);
      expect(spaces(mac)).toEqual([null, 0.5, null]);
      expect(optionD()).toBe(true);
      expect(texts(mac)).toEqual(['Above', 'Below']);

      // A selected (armed) space with writing in it: Option+D removes the space and keeps the text, as Remove space does.
      reset(mac, [p('Above', { blockId: 'a' }), space('Notes'), p('Below', { blockId: 'c' })]);
      mac.view.dispatch(mac.state.tr.setMeta(macKey, { arm: at }));
      expect(macArmed(mac.state)).toBe(at);
      expect(optionD()).toBe(true);
      expect([spaces(mac), texts(mac)]).toEqual([[null, null, null], ['Above', 'Notes', 'Below']]);

      // Ctrl-d from the line above and Ctrl-h from the line below arm it; Ctrl-h held never removes it.
      reset(mac, [p('Above', { blockId: 'a' }), space(), p('Below', { blockId: 'c' })]);
      mac.commands.setTextSelection(at - 1);
      expect(keyDown(mac, 'd', { ctrlKey: true, keyCode: 68 })).toBe(true);
      expect(macArmed(mac.state)).toBe(at);
      reset(mac, [p('Above', { blockId: 'a' }), space(), p('Below', { blockId: 'c' })]);
      mac.commands.setTextSelection(at + mac.state.doc.child(1).nodeSize + 1);
      expect(keyDown(mac, 'h', { ctrlKey: true, keyCode: 72 })).toBe(true);
      expect(macArmed(mac.state)).toBe(at);
      for (let i = 0; i < 3; i += 1) expect(keyDown(mac, 'h', { ctrlKey: true, keyCode: 72, repeat: true })).toBe(true);
      expect([spaces(mac), texts(mac)]).toEqual([[null, 0.5, null], ['Above', '', 'Below']]);
    });
  } finally {
    platform.mockRestore();
  }
});

test('Insert space says it was added; Undo and Redo keep its id; Undo of /space gives the line back', async () => {
  const editor = make([p('Intro', { blockId: 'a' }), p('', { blockId: 'b' })]);
  editor.commands.setTextSelection(3);
  editor.commands.insertWritingSpace();
  expect(await spoken()).toBe('Writing space added.');
  const id = editor.getJSON().content![1]!.attrs!.blockId;
  expect(id).toEqual(expect.any(String));
  editor.commands.undo();
  expect(spaces(editor)).toEqual([null, null]);
  editor.commands.redo();
  expect(editor.getJSON().content![1]!.attrs).toMatchObject({ blockId: id, space: SPACE_DEFAULT });
  // `/space` on the empty line: Undo gives the plain line back.
  const line = editor.state.doc.child(0).nodeSize + editor.state.doc.child(1).nodeSize;
  editor.commands.setTextSelection(line + 1);
  editor.commands.insertContent('/space');
  applySuggestion(editor, { from: line + 1, to: line + 7 }, { type: 'block', block: 'space' });
  expect(spaces(editor)).toEqual([null, SPACE_DEFAULT, SPACE_DEFAULT]);
  editor.commands.undo();
  expect(spaces(editor)[2]).toBeNull();
});

test('with drawings off, + Writing space does nothing; a removed space saves as an explicit null', () => {
  const off = make([p('One', { blockId: 'a' })], false);
  off.commands.setTextSelection(2);
  expect(insertBlock(off, 'space', true)).toBe(false);
  expect(spaces(off)).toEqual([null]);
  const editor = make([p('Above', { blockId: 'a' }), space('Room text'), p('Below', { blockId: 'c' })]);
  const originals = rememberOriginals(editor.getJSON() as PageDocument, editor.getJSON() as PageDocument);
  editor.view.dispatch(removeSpace(editor.state, editor.state.doc.child(0).nodeSize)!);
  const saved = toPageDoc(editor.getJSON() as PageDocument, originals);
  expect(saved.content[1]).toMatchObject({ attrs: { blockId: 'sp', space: null } });
});

test("a tap below the text writes on a line of its own, never inside a writing space at the page's end", () => {
  const editor = make([p('Intro', { blockId: 'a' }), space()]);
  expect(endsOnEmptyLine(editor.state.doc)).toBe(false);
  writeAtEnd(editor);
  expect(spaces(editor)).toEqual([null, 0.5, null]);
  expect(editor.state.selection.$from.parent).toBe(editor.state.doc.lastChild);
  // Already on an empty line: no new one.
  writeAtEnd(editor);
  expect(editor.state.doc.childCount).toBe(3);
});

test('before the page is touched no space counts as chosen (the caret sits at its start)', () => {
  const editor = make([space('Top'), p('Below', { blockId: 'c' })]);
  editor.commands.setTextSelection(1);
  expect(editorState(editor, false, false, null, false)).toMatchObject({ inSpace: false, spaceHasText: false });
  expect(editorState(editor, true, false, null, true)).toMatchObject({ inSpace: true, spaceHasText: true });
});
