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
  | 'toggle'
  /** A writing space (room for the pen), offered with drawings on. */
  | 'space';

export type MarkKind = 'bold' | 'italic' | 'underline' | 'strike' | 'code';

/**
 * Text highlights (the web's `highlight` mark, shared-types `page-highlight.ts` in ensemblework/ensemble). A page
 * stores the colour's name, never a hex value, so each theme draws its own tint.
 */
export const HIGHLIGHT_COLORS = ['yellow', 'green', 'blue', 'pink'] as const;
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number];
export const DEFAULT_HIGHLIGHT: HighlightColor = 'yellow';
export const HIGHLIGHT_LABELS: Record<HighlightColor, string> = { yellow: 'Yellow', green: 'Green', blue: 'Blue', pink: 'Pink' };

/** A stored or typed colour as one of the four; anything else (an old or foreign value) is yellow. */
export function highlightColor(value: unknown): HighlightColor {
  const name = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return (HIGHLIGHT_COLORS as readonly string[]).includes(name) ? (name as HighlightColor) : DEFAULT_HIGHLIGHT;
}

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
  | { type: 'pageLink'; pageId: string; label: string }
  /** The writing space the caret is in goes (one with text becomes an ordinary line). */
  | { type: 'removeSpace' };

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
  /** Highlight the selection in this colour (Aa → Highlight yellow…). */
  setHighlight(color: HighlightColor): void;
  /** Take the highlight off the selection (Aa → Remove highlight). */
  unsetHighlight(): void;
  /** Move the list item with the caret in (under the item above) or out one level. */
  indent(): void;
  outdent(): void;
  /** Type `@` (with a space before it when needed), which opens the mention list. */
  startMention(): void;
  /** Put the pick from the `@` or `/` list in place of what was typed after the trigger. */
  applySuggestion(choice: SuggestionChoice): void;
  /** The writing space the caret is in, or the one armed, goes (+ panel → Remove writing space); nothing before the page is touched. */
  removeSpace(): void;
  /** A page link block after the caret's block (+ panel → Page). */
  insertPageLink(link: { pageId: string; label: string }): void;
  undo(): void;
  redo(): void;
  focus(): void;
  blur(): void;
  /** Send `onChange` now instead of after the pause (before saving or leaving the page). */
  flush(): void;
  /**
   * Pen ink (while the page has ink on): the page's live elements whole, in parts. Once every part of a
   * generation has landed the editor says so (`onInkLoaded`); native sends again (a new generation of the same
   * `ask`) until it does. The editor starts its ink from an ask once: a later generation of an ask it already took
   * is only acknowledged, so its undo and any stroke made since stay.
   */
  inkLoad(load: PageInkLoad): void;
  /** Copies from elsewhere, set as given (another device's changes, the server's copy that won). */
  inkApply(elements: InkElementJson[]): void;
  /** Elements that were never stored and never can be: off the page and out of undo. */
  inkDrop(ids: string[]): void;
  /** A tool row command. */
  inkCommand(command: PageInkCommand): void;
}

/** What the toolbar shows: the block with the caret, the marks on, and undo / redo. */
export type PageEditorState = {
  focused: boolean;
  /** `other` inside a table, a quote with several blocks, or a block the phone only shows. */
  block: BlockKind | 'other';
  marks: Record<MarkKind, boolean>;
  /** The highlight colour over all of the selection; null when none, only some, or several colours. */
  highlight: HighlightColor | null;
  /** Some of the selection is highlighted (Remove highlight has something to do). */
  highlighted: boolean;
  canUndo: boolean;
  canRedo: boolean;
  /** The caret is in a list item that can move in, or out. */
  canIndent: boolean;
  canOutdent: boolean;
  /** An edit is waiting for the typing pause before `onChange` sends it. */
  pending: boolean;
  /** The caret is in a writing space, or one is armed, on a page the person has touched (+ offers Remove writing space). */
  inSpace: boolean;
  /** That space has text (Remove keeps it as a line). */
  spaceHasText: boolean;
  /** The caret's top and bottom in the editor's content, for keeping it above the keyboard. */
  caret: { top: number; bottom: number } | null;
};

export type PageMentionTarget = { kind: string; id: string; label: string };

/** An ink element as it crosses the bridge (Excalidraw's freedraw JSON; the sync's `StoredElement`). */
export type InkElementJson = { id: string; type: string; version: number; versionNonce: number; index?: string | null; isDeleted?: boolean; [field: string]: unknown };

export type InkToolName = 'pen' | 'highlighter' | 'eraser' | 'lasso';
export type InkDrawingTool = 'pen' | 'highlighter';
export type InkModeName = 'pen' | 'draw' | 'off';

/** What the page's ink layer reports to the native tool row. */
export type PageInkState = {
  mode: InkModeName;
  tool: InkToolName;
  /** The pen or highlighter last in hand: the eraser and lasso go back to it. */
  drawingTool: InkDrawingTool;
  styles: Readonly<Record<InkDrawingTool, { color: string; width: number }>>;
  /** A pen has touched this page: the tool row shows, and a pen draws without Draw. */
  penSeen: boolean;
  canUndo: boolean;
  canRedo: boolean;
  /** Strokes the lasso holds. */
  selection: number;
  /** Marks whose block or words are gone ("N marks lost their place"). */
  lost: number;
  /**
   * The eraser's ways the ink layer offers: whole strokes, and parts of strokes (absent: whole strokes only, and the
   * bar offers no choice). Which one is in use is this device's choice, kept natively and given to the layer.
   */
  eraserModes?: readonly InkEraserMode[];
  /** The tool picked before the one in hand: tapping the tool in hand again goes back to it (the web's quick switch). */
  previousTool?: InkToolName | null;
  /** A tool a pen's own buttons hold for now (its eraser end, its barrel button): shown in hand meanwhile. */
  heldTool?: InkToolName | null;
  /** The page has text a pen could write into: on an iPad the bar offers "Pencil types text here". */
  pencilText?: boolean;
  /** "Draw with finger" is on: a finger draws too (offered once a pen was seen). */
  fingerDraws?: boolean;
};

/** Whole strokes the eraser touches, or only the parts of strokes under it (the web's `EraseMode`). */
export type InkEraserMode = 'stroke' | 'parts';

/** The eraser's ways the ink layer offers (both, since the web's two erasers). */
export const ERASER_MODES: readonly InkEraserMode[] = ['stroke', 'parts'];

/** How far the eraser reaches on screen (the web's `EraserSize`: Small, Medium, Large, Extra large). */
export type InkEraserSize = 'small' | 'medium' | 'large' | 'huge';

/** The native tool row's commands to the page's ink layer. */
export type PageInkCommand =
  | { type: 'tool'; tool: InkToolName }
  /** The tool in hand tapped again: back to the one before it (the web's `toggleTool`). */
  | { type: 'toggleTool' }
  /** "Draw with finger": a finger draws too, without Draw (the web's `setFingerDraws`). */
  | { type: 'fingerDraws'; on: boolean }
  | { type: 'style'; tool: InkDrawingTool; color?: string; width?: number; restyleSelection?: boolean }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'deleteSelection' }
  | { type: 'showLost' }
  | { type: 'deleteLost' };

/**
 * One part of the page's ink sent whole (its live strokes; a big page goes in several). `ask` names why native
 * sent it (the editor started, the sync read the page again): every resend of one ask carries the same `ask` and a
 * newer `generation`.
 */
export type PageInkLoad = { ask: number; generation: number; part: number; parts: number; elements: InkElementJson[] };
