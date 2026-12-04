import type { Editor } from '@tiptap/core';
import type { ResolvedPos } from '@tiptap/pm/model';

import type { BlockKind, MarkKind, PageEditorState } from './commands';
import type { PageNode } from './page-doc';

/**
 * The toolbar's commands and state, run inside the editor's web view (`page-editor.tsx`).
 * Native sends `insertBlock` / `setBlock` / `toggleMark` through the editor's ref.
 */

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
};

const LIST_ITEM: Partial<Record<BlockKind, string>> = { bulletList: 'listItem', orderedList: 'listItem', taskList: 'taskItem' };

/** Turns the block with the caret into `kind`, out of any list or quote it was in. */
export function setBlock(editor: Editor, kind: BlockKind): boolean {
  if (blockKind(editor.state.selection.$from) === kind) return true;
  const chain = editor.chain().focus();
  switch (kind) {
    case 'paragraph':
      return chain.clearNodes().run();
    case 'heading1':
    case 'heading2':
    case 'heading3':
      return chain.clearNodes().setHeading({ level: Number(kind.slice(-1)) as 1 | 2 | 3 }).run();
    case 'bulletList':
      return chain.clearNodes().toggleBulletList().run();
    case 'orderedList':
      return chain.clearNodes().toggleOrderedList().run();
    case 'taskList':
      return chain.clearNodes().toggleTaskList().run();
    case 'codeBlock':
      return chain.clearNodes().setCodeBlock().run();
    case 'blockquote':
      return chain.clearNodes().setBlockquote().run();
    case 'divider':
      return chain.setHorizontalRule().run();
  }
}

/**
 * A new block after the top-level block with the caret, with the caret in it. On an empty line
 * the line itself becomes the block. Before the page was ever touched, the block goes at the end.
 */
export function insertBlock(editor: Editor, kind: BlockKind, touched: boolean): boolean {
  const { $from, empty } = editor.state.selection;
  if (touched && empty && $from.depth === 1 && $from.parent.type.name === 'paragraph' && $from.parent.content.size === 0) {
    return setBlock(editor, kind);
  }
  // In a list of the same kind, + adds an item after the one with the caret.
  const item = LIST_ITEM[kind];
  if (touched && item && blockKind($from) === kind && $from.depth >= 2) {
    return editor.chain().focus().setTextSelection($from.end()).splitListItem(item).scrollIntoView().run();
  }
  const at = touched && $from.depth >= 1 ? $from.after(1) : editor.state.doc.content.size;
  const block = NEW_BLOCK[kind];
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

export function editorState(editor: Editor, focused: boolean, pending: boolean): PageEditorState {
  const { selection } = editor.state;
  let caret: PageEditorState['caret'] = null;
  if (focused) {
    try {
      const coords = editor.view.coordsAtPos(selection.head);
      caret = { top: Math.round(coords.top + window.scrollY), bottom: Math.round(coords.bottom + window.scrollY) };
    } catch {
      caret = null;
    }
  }
  return {
    focused,
    block: blockKind(selection.$from),
    marks: Object.fromEntries(MARKS.map((mark) => [mark, editor.isActive(mark)])) as PageEditorState['marks'],
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo(),
    pending,
    caret,
  };
}
