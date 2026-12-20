import type { Editor } from '@tiptap/core';
import type { ResolvedPos } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';
import { BLOCK_ID_ATTR, SPACE_DEFAULT } from './block-ids';
import type { BlockKind, HighlightColor, MarkKind, PageEditorState, SuggestionChoice } from './commands';
import { hasHighlight, selectionHighlight } from './highlight';
import type { PageNode } from './page-doc';
import { spaceAtCaret, spacesAllowed } from './writing-space';

/**
 * The toolbar's commands and state, run inside the editor's web view (`page-editor.tsx`).
 * Native sends `insertBlock` / `setBlock` / `toggleMark` / `indent` … through the editor's ref.
 */

const cell = (type: 'tableHeader' | 'tableCell'): PageNode => ({ type, content: [{ type: 'paragraph' }] });

/** Each kind as a fresh block, and where the caret goes in it (from the block's start). */
const NEW_BLOCK: Record<BlockKind, { content: PageNode[]; caret: number }> = {
  paragraph: { content: [{ type: 'paragraph' }], caret: 1 },
  heading1: { content: [{ type: 'heading', attrs: { level: 1 } }], caret: 1 },
  heading2: { content: [{ type: 'heading', attrs: { level: 2 } }], caret: 1 },
  heading3: { content: [{ type: 'heading', attrs: { level: 3 } }], caret: 1 },
  bulletList: { content: [{ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] }], caret: 3 },
  orderedList: { content: [{ type: 'orderedList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] }], caret: 3 },
  taskList: { content: [{ type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph' }] }] }], caret: 3 },
  codeBlock: { content: [{ type: 'codeBlock' }], caret: 1 },
  blockquote: { content: [{ type: 'blockquote', content: [{ type: 'paragraph' }] }], caret: 2 },
  divider: { content: [{ type: 'horizontalRule' }, { type: 'paragraph' }], caret: 2 },
  // As on the web: a header and one row of data, the smallest thing that still reads as a table.
  table: {
    content: [
      {
        type: 'table',
        content: [
          { type: 'tableRow', content: [cell('tableHeader'), cell('tableHeader')] },
          { type: 'tableRow', content: [cell('tableCell'), cell('tableCell')] },
        ],
      },
      { type: 'paragraph' },
    ],
    caret: 4,
  },
  toggle: { content: [{ type: 'toggleBlock', content: [{ type: 'paragraph' }] }], caret: 2 },
  // Inserted by `insertWritingSpace` (writing-space.ts), which keeps the web's rules; this is its shape.
  space: { content: [{ type: 'paragraph', attrs: { space: SPACE_DEFAULT } }], caret: 1 },
};

const LIST_ITEM: Partial<Record<BlockKind, string>> = { bulletList: 'listItem', orderedList: 'listItem', taskList: 'taskItem' };

/** Kinds that turn the line itself (Aa); the rest are put in as new blocks. */
const TEXT_STYLES = new Set<BlockKind>(['paragraph', 'heading1', 'heading2', 'heading3', 'bulletList', 'orderedList', 'taskList', 'codeBlock', 'blockquote']);

/**
 * The block with the caret keeps its id through a change of kind (clearNodes and the new kind make it anew), in
 * the same change, so ink anchored to it stays on it. Not when the id is still on the page elsewhere.
 */
function keepingId(editor: Editor): (props: { tr: Transaction }) => boolean {
  const { $from } = editor.state.selection;
  const id = $from.depth >= 1 ? $from.node(1).attrs[BLOCK_ID_ATTR] : null;
  return ({ tr }) => {
    if (typeof id !== 'string' || tr.selection.$from.depth < 1) return true;
    let used = false;
    tr.doc.forEach((node) => (used ||= node.attrs[BLOCK_ID_ATTR] === id));
    if (!used) tr.setNodeAttribute(tr.selection.$from.before(1), BLOCK_ID_ATTR, id);
    return true;
  };
}

/** Turns the block with the caret into `kind`, out of any list or quote it was in, keeping its id. */
export function setBlock(editor: Editor, kind: BlockKind): boolean {
  if (blockKind(editor.state.selection.$from) === kind) return true;
  const keep = keepingId(editor);
  const chain = editor.chain().focus();
  switch (kind) {
    case 'paragraph':
      return chain.clearNodes().command(keep).run();
    case 'heading1':
    case 'heading2':
    case 'heading3':
      return chain.clearNodes().setHeading({ level: Number(kind.slice(-1)) as 1 | 2 | 3 }).command(keep).run();
    case 'bulletList':
      return chain.clearNodes().toggleBulletList().command(keep).run();
    case 'orderedList':
      return chain.clearNodes().toggleOrderedList().command(keep).run();
    case 'taskList':
      return chain.clearNodes().toggleTaskList().command(keep).run();
    case 'codeBlock':
      return chain.clearNodes().setCodeBlock().command(keep).run();
    case 'blockquote':
      return chain.clearNodes().setBlockquote().command(keep).run();
    case 'divider':
      return chain.setHorizontalRule().run();
    case 'table':
    case 'toggle':
    case 'space':
      return insertBlock(editor, kind, true);
  }
}

/** The caret is on an empty line of its own (not inside a list, quote or table). */
function onEmptyLine(editor: Editor): boolean {
  const { $from, empty } = editor.state.selection;
  return empty && $from.depth === 1 && $from.parent.type.name === 'paragraph' && $from.parent.content.size === 0;
}

/**
 * A new block after the top-level block with the caret, with the caret in it. On an empty line
 * the line itself becomes the block. Before the page was ever touched, the block goes at the end.
 */
export function insertBlock(editor: Editor, kind: BlockKind, touched: boolean): boolean {
  // A writing space as the web makes one: an empty line becomes it, else it goes after the caret's block (at the
  // end of a page never touched).
  if (kind === 'space') {
    if (!spacesAllowed(editor)) return false;
    const chain = touched ? editor.chain().focus() : editor.chain().focus('end');
    return chain.insertWritingSpace().run();
  }
  const { $from } = editor.state.selection;
  const block = NEW_BLOCK[kind];
  if (touched && onEmptyLine(editor)) {
    const start = $from.before(1);
    return editor
      .chain()
      .insertContentAt({ from: start, to: $from.after(1) }, block.content)
      .setTextSelection(start + block.caret)
      .scrollIntoView()
      .focus()
      .run();
  }
  // In a list of the same kind, + adds an item after the one with the caret.
  const item = LIST_ITEM[kind];
  if (touched && item && blockKind($from) === kind && $from.depth >= 2) {
    return editor.chain().focus().setTextSelection($from.end()).splitListItem(item).scrollIntoView().run();
  }
  const at = touched && $from.depth >= 1 ? $from.after(1) : editor.state.doc.content.size;
  return editor
    .chain()
    .insertContentAt(at, block.content)
    .setTextSelection(at + block.caret)
    .scrollIntoView()
    .focus()
    .run();
}

export function toggleMark(editor: Editor, mark: MarkKind): boolean {
  return editor.chain().focus().toggleMark(mark).run();
}

export function setHighlight(editor: Editor, color: HighlightColor): boolean {
  return editor.chain().focus().setHighlight(color).run();
}

export function unsetHighlight(editor: Editor): boolean {
  return editor.chain().focus().unsetHighlight().run();
}

/** The list item type the caret is in (`listItem` or `taskItem`), or null. */
function listItemAt($pos: ResolvedPos): string | null {
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    const name = $pos.node(depth).type.name;
    if (name === 'listItem' || name === 'taskItem') return name;
  }
  return null;
}

export function indent(editor: Editor): boolean {
  const item = listItemAt(editor.state.selection.$from);
  return item ? editor.chain().focus().sinkListItem(item).run() : false;
}

export function outdent(editor: Editor): boolean {
  const item = listItemAt(editor.state.selection.$from);
  return item ? editor.chain().focus().liftListItem(item).run() : false;
}

/** Types `@` at the caret, with a space before it when it would join a word (so the list opens). */
export function startMention(editor: Editor): boolean {
  const { $from } = editor.state.selection;
  const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 1), $from.parentOffset, undefined, '￼');
  const text = before && !/\s/.test(before) ? ' @' : '@';
  return editor.chain().focus().insertContent(text).run();
}

/**
 * The pick from the `@` or `/` list, in place of the typed range (the trigger and what follows
 * it), as the web's suggestion commands do (`components/editor/extensions.ts`).
 */
export function applySuggestion(editor: Editor, range: { from: number; to: number }, choice: SuggestionChoice): boolean {
  const chain = editor.chain().focus();
  switch (choice.type) {
    case 'mention':
      return chain
        .insertContentAt(range, [
          { type: 'mention', attrs: { id: choice.id, label: choice.label, kind: choice.kind } },
          { type: 'text', text: ' ' },
        ])
        .run();
    case 'text':
      return chain.insertContentAt(range, choice.text).run();
    case 'pageLink':
      return chain.deleteRange(range).run() && insertPageLink(editor, choice, true);
    case 'block':
      if (!chain.deleteRange(range).run()) return false;
      if (TEXT_STYLES.has(choice.block)) return setBlock(editor, choice.block);
      return insertBlock(editor, choice.block, true);
    case 'removeSpace':
      return chain.deleteRange(range).removeWritingSpace().run();
  }
}

/** A link to a page, as its own block: on an empty line, the line; else after the caret's block. */
export function insertPageLink(editor: Editor, link: { pageId: string; label: string }, touched: boolean): boolean {
  const node = { type: 'pageLink', attrs: { pageId: link.pageId, label: link.label || 'Untitled' } };
  const { $from } = editor.state.selection;
  if (touched && onEmptyLine(editor)) {
    return editor.chain().insertContentAt({ from: $from.before(1), to: $from.after(1) }, [node, { type: 'paragraph' }]).focus().run();
  }
  const at = touched && $from.depth >= 1 ? $from.after(1) : editor.state.doc.content.size;
  return editor.chain().insertContentAt(at, node).focus().run();
}

/** The block kind at a position, as the text-style button names it. */
export function blockKind($pos: ResolvedPos): PageEditorState['block'] {
  const parent = $pos.parent;
  if (parent.type.name === 'heading') return `heading${parent.attrs.level as 1 | 2 | 3}`;
  if (parent.type.name === 'codeBlock') return 'codeBlock';
  if (parent.type.name !== 'paragraph') return 'other';
  for (let depth = $pos.depth - 1; depth > 0; depth -= 1) {
    const name = $pos.node(depth).type.name;
    if (name === 'bulletList' || name === 'orderedList' || name === 'taskList' || name === 'blockquote') return name;
    if (name === 'tableCell' || name === 'tableHeader' || name === 'toggleBlock' || name === 'agentBlock') return 'other';
  }
  return 'paragraph';
}

const MARKS: MarkKind[] = ['bold', 'italic', 'underline', 'strike', 'code'];

/**
 * `root`: the editor's outer element. The caret is measured from its top, which is the web view's
 * top on the phone and wherever the editor sits in the page in the web preview.
 */
export function editorState(editor: Editor, focused: boolean, pending: boolean, root?: Element | null, touched = true): PageEditorState {
  const { selection } = editor.state;
  let caret: PageEditorState['caret'] = null;
  if (focused) {
    try {
      const coords = editor.view.coordsAtPos(selection.head);
      const origin = root ? root.getBoundingClientRect().top : -window.scrollY;
      caret = { top: Math.round(coords.top - origin), bottom: Math.round(coords.bottom - origin) };
    } catch {
      caret = null;
    }
  }
  const item = listItemAt(selection.$from);
  const can = editor.can();
  const space = spaceAtCaret(editor.state);
  return {
    focused,
    block: blockKind(selection.$from),
    marks: Object.fromEntries(MARKS.map((mark) => [mark, editor.isActive(mark)])) as PageEditorState['marks'],
    highlight: selectionHighlight(editor),
    highlighted: hasHighlight(editor),
    canUndo: can.undo(),
    canRedo: can.redo(),
    canIndent: item ? can.sinkListItem(item) : false,
    canOutdent: item ? can.liftListItem(item) : false,
    pending,
    // Before the page is touched the selection sits at its start: no space there was chosen.
    inSpace: touched && space !== null,
    spaceHasText: touched && space !== null && Boolean(editor.state.doc.nodeAt(space)?.content.size),
    caret,
  };
}
