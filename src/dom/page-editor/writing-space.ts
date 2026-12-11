import { Extension, type Editor } from '@tiptap/core';
import { keydownHandler } from '@tiptap/pm/keymap';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';

import { SPACE_ATTR, SPACE_DEFAULT, spaceHeight } from './block-ids';

/**
 * Writing spaces in the app's page editor: a port of the web's (ensemblework/ensemble,
 * apps/hub-web/components/editor/writing-space.ts, docs/stylus-drawing-build.md D2 "Room to write"), rule for
 * rule. A paragraph with a `space` attribute is blank room for the pen, as tall as `space` column widths
 * (editor.css). Typing into one keeps its height as a minimum, with the text at its top. Insert space (`/` or + →
 * Writing space, with drawings on) adds one; removing one is always a choice: Remove writing space in the + panel,
 * or a deletion next to it (any key that deletes, or the keyboard's own), which first selects it so a second press
 * removes it. A blank line beside a space goes before the space does.
 *
 * One difference from the web: the web selects a space with its block selection, which also swallows typing and
 * the keyboard's insertions while a block is selected. This editor has no block selection, and a selection over
 * the whole paragraph would be a DOM range that dictation, a QuickType pick, an IME's composition or a paste would
 * replace, space and all. So here a space is never selected as a range: it is armed (plugin state, drawn with an
 * outline) with the caret in it, and the next press of a deleting key removes it; anything else (typing, Enter,
 * dictation, paste, moving the caret) lands in the space or moves on, and disarms it. A held deleting key never
 * removes a space: the person lets go and presses again.
 */
export type WritingSpaceOptions = {
  /** Whether Insert space is offered: drawings is on. Spaces already on a page always show, and keep their guard. */
  allowed: () => boolean;
};

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    writingSpace: {
      /** At the caret: an empty top-level line becomes a writing space; otherwise one goes after the caret's block. */
      insertWritingSpace: () => ReturnType;
      /** The writing space the caret is in, or the one armed: an empty one goes, one with text becomes a line. */
      removeWritingSpace: () => ReturnType;
    };
  }
}

type SpaceState = { armed: number | null };
export const WRITING_SPACE_KEY = new PluginKey<SpaceState>('writingSpace');

export function isSpace(node: PMNode | null | undefined): boolean {
  return Boolean(node) && node!.type.name === 'paragraph' && spaceHeight(node!.attrs[SPACE_ATTR]) !== null;
}

/** Whether this editor offers Insert space. */
export function spacesAllowed(editor: Editor): boolean {
  const extension = editor.extensionManager.extensions.find((item) => item.name === 'writingSpace');
  const options = extension?.options as WritingSpaceOptions | undefined;
  return Boolean(options?.allowed()) && editor.isEditable && SPACE_ATTR in (editor.schema.nodes.paragraph?.spec.attrs ?? {});
}

/** The top-level writing space armed for removal (a deletion beside it pressed once), or null. */
export function armedSpace(state: EditorState): number | null {
  const armed = WRITING_SPACE_KEY.getState(state)?.armed ?? null;
  if (armed === null || armed > state.doc.content.size) return null;
  return isSpace(state.doc.nodeAt(armed)) && state.doc.resolve(armed).depth === 0 ? armed : null;
}

/** The top-level writing space the caret is in, or the one armed: its position, or null. */
export function spaceAtCaret(state: EditorState): number | null {
  const armed = armedSpace(state);
  if (armed !== null) return armed;
  const { $from } = state.selection;
  return $from.depth >= 1 && isSpace($from.node(1)) ? $from.before(1) : null;
}

/** The position after the top-level block that holds `pos` (a block's own position counts as inside it). */
function afterTopBlock(doc: PMNode, pos: number): number {
  const $pos = doc.resolve(pos);
  if ($pos.depth === 0) return pos + (doc.nodeAt(pos)?.nodeSize ?? 0);
  return $pos.after(1);
}

/** A writing space after the top-level block holding `pos`, with the caret in it. */
export function insertSpaceAfter(state: EditorState, pos: number, height = SPACE_DEFAULT): Transaction | null {
  const paragraph = state.schema.nodes.paragraph;
  if (!paragraph || !(SPACE_ATTR in (paragraph.spec.attrs ?? {}))) return null;
  const at = afterTopBlock(state.doc, pos);
  const tr = state.tr.insert(at, paragraph.create({ [SPACE_ATTR]: height }));
  return tr.setSelection(TextSelection.create(tr.doc, at + 1)).scrollIntoView();
}

/**
 * Remove space for the writing space at `pos`: an empty one goes, one with text becomes an ordinary
 * paragraph. Its ink stays anchored to its id, so Undo brings it back with the room.
 */
export function removeSpace(state: EditorState, pos: number): Transaction | null {
  const node = state.doc.nodeAt(pos);
  if (!node || !isSpace(node)) return null;
  const tr = state.tr;
  if (node.content.size) return tr.setNodeAttribute(pos, SPACE_ATTR, null);
  if (state.doc.childCount === 1 && state.doc.firstChild === node) return tr.setNodeAttribute(pos, SPACE_ATTR, null);
  tr.delete(pos, pos + node.nodeSize);
  return tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(pos, tr.doc.content.size)), -1)).scrollIntoView();
}

/** Removes the space at `pos`, and says so to VoiceOver. */
function dispatchRemoval(state: EditorState, pos: number, dispatch: ((tr: Transaction) => void) | undefined): boolean {
  const tr = removeSpace(state, pos);
  if (!tr) return false;
  dispatch?.(tr);
  if (dispatch) announce('Writing space removed.');
  return true;
}

/** A blank ordinary line: what a deletion takes before it takes a space. */
function blankLine(node: PMNode | null | undefined): boolean {
  return Boolean(node) && node!.type.name === 'paragraph' && !node!.content.size && !isSpace(node);
}

/**
 * Says what happened to a space to screen readers (VoiceOver in the web view): one polite live region, there from
 * the first editor's mount (a region added as it speaks is often not read), with the words set on the next frame.
 */
let liveRegion: HTMLElement | null = null;
let regionUsers = 0;
function mountRegion(doc: Document): () => void {
  regionUsers += 1;
  if (!liveRegion || !liveRegion.isConnected) {
    liveRegion = doc.createElement('div');
    liveRegion.setAttribute('aria-live', 'polite');
    liveRegion.setAttribute('role', 'status');
    liveRegion.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
    doc.body.append(liveRegion);
  }
  return () => {
    regionUsers -= 1;
    if (regionUsers > 0) return;
    liveRegion?.remove();
    liveRegion = null;
  };
}
function announce(message: string): void {
  const region = liveRegion;
  if (!region) return;
  region.textContent = '';
  const say = () => (region.textContent = message);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(say);
  else say();
}

/**
 * Arms the top-level writing space at `pos` for a second press to remove. The caret stays where it is when it is
 * in the space already, else goes to the end of the space's text: what is typed next lands in the space.
 */
function armSpace(state: EditorState, pos: number, dispatch: ((tr: Transaction) => void) | undefined): boolean {
  const node = state.doc.nodeAt(pos);
  if (!node || !isSpace(node)) return false;
  const tr = state.tr.setMeta(WRITING_SPACE_KEY, { arm: pos });
  const inside = state.selection.empty && state.selection.from > pos && state.selection.from < pos + node.nodeSize;
  if (!inside) tr.setSelection(TextSelection.create(state.doc, pos + 1 + node.content.size));
  dispatch?.(tr.scrollIntoView());
  if (dispatch) announce('Writing space selected. Press Backspace or Delete again to remove it.');
  return true;
}

/**
 * Where a deletion from `from` to `to` would take a top-level space's room: its start joined into the block
 * before it, or an empty space taken whole. The space's position and the blank line to take instead, if any.
 */
function spaceAtStake(doc: PMNode, from: number, to: number): { space: number; blank: number | null } | null {
  if (from >= to) return null;
  const first = doc.resolve(from).index(0);
  const last = doc.resolve(to).index(0);
  let pos = 0;
  for (let index = 0; index < doc.childCount; index += 1) {
    const node = doc.child(index);
    if (index >= Math.max(0, first - 1) && index <= last + 1 && isSpace(node)) {
      const start = pos + 1;
      const joined = from < start && to >= start;
      const taken = !node.content.size && from <= start && to >= start;
      if (joined || taken) {
        const before = index > 0 ? doc.child(index - 1) : null;
        const after = index + 1 < doc.childCount ? doc.child(index + 1) : null;
        // A blank line beside the space goes first: before it when the deletion runs backwards into it.
        let blank: number | null = null;
        if (joined && blankLine(before)) blank = pos - before!.nodeSize;
        else if (!joined && blankLine(after)) blank = pos + node.nodeSize;
        return { space: pos, blank };
      }
    }
    if (index > last + 1) break;
    pos += node.nodeSize;
  }
  return null;
}

/** Takes the blank line at `pos` out, leaving the caret where it was. */
function dropBlank(state: EditorState, pos: number, dispatch: ((tr: Transaction) => void) | undefined, caret?: number): boolean {
  const node = state.doc.nodeAt(pos);
  if (!node) return false;
  const tr = state.tr.delete(pos, pos + node.nodeSize);
  const selection = caret === undefined ? state.selection.map(tr.doc, tr.mapping) : TextSelection.near(tr.doc.resolve(Math.min(caret, tr.doc.content.size)));
  dispatch?.(tr.setSelection(selection).scrollIntoView());
  return true;
}

/**
 * A deletion that would take a space's room arms the space (or takes a blank line beside it) instead. A blank
 * line taken leaves the caret in the space, at its start when the line was above it, whatever caret the editor
 * last saw (the keyboard's own deletion may come before the editor sees the caret move).
 */
function guard(state: EditorState, stake: { space: number; blank: number | null } | null, dispatch: ((tr: Transaction) => void) | undefined): boolean {
  if (!stake) return false;
  if (stake.blank !== null) return dropBlank(state, stake.blank, dispatch, stake.blank < stake.space ? stake.blank + 1 : stake.space + 1);
  return armSpace(state, stake.space, dispatch);
}

/**
 * A selection that runs from before a space into its text, taken out with a key: the part before the space and
 * the part in it go apart, so the space is not joined into the block above and keeps its room.
 */
function rangeIntoSpace(state: EditorState, dispatch: ((tr: Transaction) => void) | undefined): boolean {
  const { selection } = state;
  if (!(selection instanceof TextSelection) || selection.empty) return false;
  const { $from, $to } = selection;
  if ($to.depth < 1 || !isSpace($to.node(1))) return false;
  const start = $to.before(1);
  if ($from.pos >= start) return false;
  const tr = state.tr.delete(start + 1, $to.pos).delete($from.pos, start);
  dispatch?.(tr.setSelection(TextSelection.create(tr.doc, $from.pos)).scrollIntoView());
  return true;
}

/** Backspace and its kin at the caret. */
function deleteBackward(state: EditorState, dispatch: ((tr: Transaction) => void) | undefined): boolean {
  const armed = armedSpace(state);
  if (armed !== null) return dispatchRemoval(state, armed, dispatch);
  if (rangeIntoSpace(state, dispatch)) return true;
  const { $from, empty } = state.selection;
  if (!empty || $from.depth < 1 || $from.parentOffset > 0) return false;
  // Only at the very start of a top-level block (a line, or the first line of a list, quote or toggle).
  for (let depth = $from.depth - 1; depth >= 1; depth -= 1) if ($from.index(depth) !== 0) return false;
  const index = $from.index(0);
  const before = index > 0 ? state.doc.child(index - 1) : null;
  const top = $from.before(1);
  // At a space's start: the block above would take it in.
  if ($from.depth === 1 && isSpace($from.parent)) return guard(state, { space: top, blank: blankLine(before) ? top - before!.nodeSize : null }, dispatch);
  // Right after an empty space: ProseMirror would clear the empty block above. A blank caret line goes instead.
  if (!isSpace(before) || before!.content.size) return false;
  if ($from.depth === 1 && blankLine($from.parent)) {
    const tr = state.tr.delete(top, top + $from.parent.nodeSize);
    dispatch?.(tr.setSelection(TextSelection.create(tr.doc, top - 1)).scrollIntoView());
    return true;
  }
  return armSpace(state, top - before!.nodeSize, dispatch);
}

/** Delete and its kin at the caret. */
function deleteForward(state: EditorState, dispatch: ((tr: Transaction) => void) | undefined): boolean {
  const armed = armedSpace(state);
  if (armed !== null) return dispatchRemoval(state, armed, dispatch);
  if (rangeIntoSpace(state, dispatch)) return true;
  const { $from, empty } = state.selection;
  if (!empty || $from.depth < 1 || $from.parentOffset < $from.parent.content.size) return false;
  // An empty space the caret is in would go whole.
  if ($from.depth === 1 && isSpace($from.parent) && !$from.parent.content.size) {
    const pos = $from.before(1);
    const after = state.doc.nodeAt(pos + $from.parent.nodeSize);
    return guard(state, { space: pos, blank: blankLine(after) ? pos + $from.parent.nodeSize : null }, dispatch);
  }
  // At the very end of a top-level block (a line, or the last line of a list, quote or toggle), the space
  // after it would be pulled up into it. A blank line there goes the usual way.
  for (let depth = $from.depth - 1; depth >= 1; depth -= 1) if ($from.index(depth) !== $from.node(depth).childCount - 1) return false;
  const after = $from.after(1);
  if (!isSpace(state.doc.nodeAt(after))) return false;
  if ($from.depth === 1 && blankLine($from.parent)) return false;
  return armSpace(state, after, dispatch);
}

/** Every binding ProseMirror and TipTap give a deletion (TipTap's own keymap), each guarded the same way. */
const MAC = typeof navigator !== 'undefined' && /Mac|iP(hone|[oa]d)/.test(navigator.platform);
const BACKWARD_KEYS = ['Backspace', 'Mod-Backspace', 'Shift-Backspace', ...(MAC ? ['Ctrl-h', 'Alt-Backspace'] : [])];
const FORWARD_KEYS = ['Delete', 'Mod-Delete', ...(MAC ? ['Ctrl-d', 'Ctrl-Alt-Backspace', 'Alt-Delete', 'Alt-d'] : [])];
const deletingKeys = keydownHandler(
  Object.fromEntries([...BACKWARD_KEYS.map((key) => [key, deleteBackward] as const), ...FORWARD_KEYS.map((key) => [key, deleteForward] as const)]),
);
/**
 * Whether the keymap binds the key to one of these deletions, asked of the keymap itself: a key's name can differ from
 * its binding (Option+D on a Mac keyboard arrives as "∂" and is matched as Alt-d by its key code).
 */
const boundDeletion = keydownHandler(Object.fromEntries([...BACKWARD_KEYS, ...FORWARD_KEYS].map((key) => [key, () => true])));

/** A deletion the keyboard is about to make itself (`beforeinput`), as document positions. */
function targetRange(view: EditorView, event: InputEvent): { from: number; to: number } | null {
  const range = event.getTargetRanges?.()[0];
  if (!range) return null;
  try {
    const a = view.posAtDOM(range.startContainer, range.startOffset);
    const b = view.posAtDOM(range.endContainer, range.endOffset);
    return { from: Math.min(a, b), to: Math.max(a, b) };
  } catch {
    return null;
  }
}

export const WritingSpace = Extension.create<WritingSpaceOptions>({
  name: 'writingSpace',
  // Before the editor's own keymaps: a deletion beside a space is guarded, and an armed space removed.
  priority: 1001,
  addOptions() {
    return { allowed: () => false };
  },
  addCommands() {
    return {
      insertWritingSpace:
        () =>
        ({ state, dispatch }) => {
          const { $from, empty } = state.selection;
          const paragraph = state.schema.nodes.paragraph;
          if (!paragraph || !(SPACE_ATTR in (paragraph.spec.attrs ?? {}))) return false;
          // A space already there keeps its height.
          if (empty && $from.depth === 1 && isSpace($from.parent) && !$from.parent.content.size) return true;
          // An empty top-level line becomes the space; anywhere else one goes after the caret's block.
          if (empty && $from.depth === 1 && $from.parent.type === paragraph && !$from.parent.content.size) {
            dispatch?.(state.tr.setNodeAttribute($from.before(1), SPACE_ATTR, SPACE_DEFAULT).scrollIntoView());
            if (dispatch) announce('Writing space added.');
            return true;
          }
          const tr = insertSpaceAfter(state, $from.pos);
          if (!tr) return false;
          dispatch?.(tr);
          if (dispatch) announce('Writing space added.');
          return true;
        },
      removeWritingSpace:
        () =>
        ({ state, dispatch }) => {
          const pos = spaceAtCaret(state);
          return pos !== null && dispatchRemoval(state, pos, dispatch);
        },
    };
  },
  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin<SpaceState>({
        key: WRITING_SPACE_KEY,
        // Armed until the text or the caret changes (anything typed, said or pasted lands in the space and disarms it).
        state: {
          init: () => ({ armed: null }),
          apply(tr, value, before, after) {
            const meta = tr.getMeta(WRITING_SPACE_KEY) as { arm?: number | null } | undefined;
            if (meta && 'arm' in meta) return { armed: meta.arm ?? null };
            if (value.armed === null) return value;
            if (tr.docChanged || !after.selection.eq(before.selection)) return { armed: null };
            return value;
          },
        },
        view: (view) => ({ destroy: mountRegion(view.dom.ownerDocument) }),
        props: {
          // The deleting keys, with their event: a held key (`repeat`) never removes an armed space, and any
          // Backspace or Delete while a space is armed removes it, whatever the modifiers.
          handleKeyDown(view, event) {
            if (event.key !== 'Backspace' && event.key !== 'Delete' && !boundDeletion(view, event)) return false;
            if (event.repeat && armedSpace(view.state) !== null) return true;
            const armed = armedSpace(view.state);
            if (armed !== null && (event.key === 'Backspace' || event.key === 'Delete')) return dispatchRemoval(view.state, armed, view.dispatch);
            return deletingKeys(view, event);
          },
          handleDOMEvents: {
            // Cut over a selection that runs from above into a space's text: what ProseMirror puts on the
            // clipboard, then the two parts taken out apart, as a key deletion does.
            cut(view, event) {
              const clipboard = (event as ClipboardEvent).clipboardData;
              if (!clipboard || !view.editable || !rangeIntoSpace(view.state, undefined)) return false;
              const { dom, text } = view.serializeForClipboard(view.state.selection.content());
              event.preventDefault();
              clipboard.clearData();
              clipboard.setData('text/html', dom.innerHTML);
              clipboard.setData('text/plain', text);
              return rangeIntoSpace(view.state, (tr) => view.dispatch(tr.setMeta('uiEvent', 'cut')));
            },
            // The keyboard's own deletions (the iPad's on-screen keyboard sends them this way, and a key pressed
            // before the editor saw the caret move): one beside a space arms it, one on an armed space removes it.
            // An IME's composition is the keyboard's own business, never guarded.
            beforeinput(view, event) {
              const input = event as InputEvent;
              if (!input.inputType.startsWith('delete') || !view.editable) return false;
              if (view.composing || input.isComposing) return false;
              const armed = armedSpace(view.state);
              if (armed !== null) {
                input.preventDefault();
                return dispatchRemoval(view.state, armed, view.dispatch);
              }
              const selection = view.dom.ownerDocument.getSelection();
              if (selection && !selection.isCollapsed) return false;
              const range = targetRange(view, input);
              const stake = range && spaceAtStake(view.state.doc, range.from, range.to);
              if (!stake) return false;
              input.preventDefault();
              return guard(view.state, stake, view.dispatch);
            },
          },
          // The space the caret is in shows its outline, so it reads as room rather than a gap; an armed one shows
          // the selected outline.
          decorations(state) {
            if (!editor.isEditable) return null;
            const armed = armedSpace(state);
            if (armed !== null) {
              const node = state.doc.nodeAt(armed)!;
              return DecorationSet.create(state.doc, [Decoration.node(armed, armed + node.nodeSize, { class: 'is-current-space is-armed-space' })]);
            }
            const { $from } = state.selection;
            if ($from.depth < 1) return null;
            const top = $from.node(1);
            if (!isSpace(top)) return null;
            const pos = $from.before(1);
            return DecorationSet.create(state.doc, [Decoration.node(pos, pos + top.nodeSize, { class: 'is-current-space' })]);
          },
        },
      }),
    ];
  },
});

/** The page already ends on an empty line (a writing space is room for the pen, not a line to type on). */
export function endsOnEmptyLine(doc: PMNode): boolean {
  const last = doc.lastChild;
  return Boolean(last && last.type.name === 'paragraph' && last.childCount === 0 && spaceHeight(last.attrs[SPACE_ATTR]) === null);
}

/**
 * Puts the caret on the page's last empty line, adding that line first when the page ends on something else (a
 * writing space, an image, a list, a line of text): a tap below the text, as the web's `writeAtEnd`
 * (`components/editor/trailing-block.ts`).
 */
export function writeAtEnd(editor: Editor): boolean {
  const { view } = editor;
  const tr = view.state.tr;
  const paragraph = view.state.schema.nodes.paragraph;
  if (paragraph && !endsOnEmptyLine(tr.doc)) tr.insert(tr.doc.content.size, paragraph.create());
  tr.setSelection(TextSelection.create(tr.doc, tr.doc.content.size - 1)).scrollIntoView();
  view.dispatch(tr);
  view.focus();
  return true;
}
