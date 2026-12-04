/**
 * What the native page screen and the editor's web view say to each other. Plain types only, so
 * both sides import this file: the native toolbar sends commands through the editor's ref, and
 * the editor reports its state and changes through function props.
 */

/** Blocks the + button inserts and the text-style button turns the current block into. */
export type BlockKind =
  | 'paragraph'
  | 'heading1'
  | 'heading2'
  | 'heading3'
  | 'bulletList'
  | 'orderedList'
  | 'taskList'
  | 'codeBlock'
  | 'blockquote'
  | 'divider';

export type MarkKind = 'bold' | 'italic' | 'underline' | 'strike' | 'code';

/**
 * Commands from native to the editor (`ref.current?.insertBlock('taskList')`). They cross the
 * bridge as JSON and return nothing.
 */
export interface PageEditorHandle {
  /** A new block of this kind after the one with the caret (an empty line is turned instead). */
  insertBlock(kind: BlockKind): void;
  /** Turn the block with the caret into this kind. */
  setBlock(kind: BlockKind): void;
  toggleMark(mark: MarkKind): void;
  undo(): void;
  redo(): void;
  focus(): void;
  blur(): void;
  /** Send `onChange` now instead of after the pause (before saving or leaving the page). */
  flush(): void;
}

/** What the toolbar shows: the block with the caret, the marks on, and undo / redo. */
export type PageEditorState = {
  focused: boolean;
  /** `other` inside a table, a quote with several blocks, or a block the phone only shows. */
  block: BlockKind | 'other';
  marks: Record<MarkKind, boolean>;
  canUndo: boolean;
  canRedo: boolean;
  /** An edit is waiting for the typing pause before `onChange` sends it. */
  pending: boolean;
  /** The caret's top and bottom in the editor's content, for keeping it above the keyboard. */
  caret: { top: number; bottom: number } | null;
};

export type PageMentionTarget = { kind: string; id: string; label: string };
