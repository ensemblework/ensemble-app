/**
 * What the native page screen and the editor's web view say to each other. Plain types only, so
 * both sides import this file: the native toolbar sends commands through the editor's ref, and
 * the editor reports its state and changes through function props.
 */

/** Blocks the + panel inserts and `/` turns the line into. The first ten are text styles (Aa). */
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
  | 'divider'
  | 'table'
  | 'toggle';

export type MarkKind = 'bold' | 'italic' | 'underline' | 'strike' | 'code';

/**
 * `@` or `/` typed in the page (the web's suggestion menus): what follows it, up to the caret.
 * The phone draws the list natively above the keyboard and sends the pick back with
 * `applySuggestion`. Null when the caret leaves it.
 */
export type PageSuggestion = {
  kind: 'mention' | 'slash';
  query: string;
  /** Where the trigger was typed: a new `@` or `/` starts a new list (one closed by hand stays closed). */
  from: number;
};

/** What a pick from the `@` or `/` list puts in the page, in place of what was typed. */
export type SuggestionChoice =
  /** A mention chip and a space: a person, task, page, project, date… (`/api/entities`). */
  | { type: 'mention'; kind: string; id: string; label: string }
  /** Text instead, such as `@people:` to narrow the list to one kind. */
  | { type: 'text'; text: string }
  /** A slash command: the line becomes this block. */
  | { type: 'block'; block: BlockKind }
  /** A page made inside this one, as a link block. */
  | { type: 'pageLink'; pageId: string; label: string };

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
  /** Move the list item with the caret in (under the item above) or out one level. */
  indent(): void;
  outdent(): void;
  /** Type `@` (with a space before it when needed), which opens the mention list. */
  startMention(): void;
  /** Put the pick from the `@` or `/` list in place of what was typed after the trigger. */
  applySuggestion(choice: SuggestionChoice): void;
  /** A page link block after the caret's block (+ panel → Page). */
  insertPageLink(link: { pageId: string; label: string }): void;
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
  /** The caret is in a list item that can move in, or out. */
  canIndent: boolean;
  canOutdent: boolean;
  /** An edit is waiting for the typing pause before `onChange` sends it. */
  pending: boolean;
  /** The caret's top and bottom in the editor's content, for keeping it above the keyboard. */
  caret: { top: number; bottom: number } | null;
};

export type PageMentionTarget = { kind: string; id: string; label: string };
