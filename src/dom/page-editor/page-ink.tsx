import type { Editor } from '@tiptap/core';
import type { Transaction } from '@tiptap/pm/state';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';

import { anchorElement, blockAnchorFor, classifyStroke, findLineMatch, framePoints, placeElement, strokeGroupGap, touch, type AnchorFrame, type AnchorLine, type Extent, type LineMatch, type TextAnchor } from '@/vendor/drawing';
import { InkLayer, defaultInkTap, useInk, useInkBusy, useInkSurface, useLostInk, type FreedrawElement, type InkAnchor, type InkElement, type InkMode, type InkStrokeShape } from '@/vendor/ink';
import { isFreedraw } from '@/vendor/ink/element';
import type { DrawingBackground } from '@/vendor/shared/drawing-backgrounds';
import type { InkAnchorFrame } from '@/vendor/ink/store';
import { blockText, boxOf, describeLine, keyOf, linesOf, nearestLine, pageBlocks, sharedLine, textAnchorFor, textPlace, wordsNear, type BlockLineAt, type Box, type PageBlock } from '@/vendor/page-ink/anchors';
import { lowerInkUndoBase, releaseInkUndo, setInkUndo } from '@/vendor/page-ink/ink-undo';
import { LayoutPasses, touched, type Dirty } from '@/vendor/page-ink/layout-pass';

import { BLOCK_ID_ATTR, newBlockId, SPACE_ATTR, SPACE_MAX, SPACE_MIN, spaceHeight } from './block-ids';
import { useInkGuard } from '../ink-host/use-ink-guard';

import { ERASER_MODES, type InkEraserMode, type InkEraserSize, type PageInkCommand, type PageInkState } from './commands';
import { usePagePaper } from './page-paper';
import type { PageInkInbox } from './page-ink-inbox';
import { inkVars } from './theme-vars';

/**
 * Pen ink on a page or a task's page in the app (docs/SYSTEM_DESIGN.md §3, "Pen ink on a page"): the web's ink
 * layer (src/vendor/ink, copied by scripts/sync-ink.mjs) hosted around the page editor's text, as the web hosts it
 * (ensemblework/ensemble, apps/hub-web/components/editor/page-ink/page-ink-layer.tsx, which this follows step by
 * step). Marks on typed words anchor to the words, other ink to the block beside it, writing below the last
 * block grows a writing space, and ink whose block is gone is listed as lost. Native keeps the ink (its
 * `DrawingSync`, the outbox, catch-up) and draws the tool row: this side only shows what native gives it
 * (`PageInkController`) and hands back what the person changed (`onInk`), with the tool state (`onInkState`).
 */

/** What the editor's handle passes on to the ink while it is mounted. */
export type PageInkController = {
  reset(elements: InkElement[]): void;
  apply(elements: InkElement[]): void;
  drop(ids: string[]): void;
  command(command: PageInkCommand): void;
};

export type PageInkHostProps = {
  /** The page's canvas key (`page:<id>:0`, `task:<id>:0`): known before its drawing exists, so undo keeps its strokes. */
  frameId: string;
  mode: InkMode;
  /**
   * "Pencil types text here", this device's choice kept natively (off by default): on an iPad a pen in `pen` mode is
   * then left to Scribble. Otherwise a pen draws and the text under it is locked (the web's `pen-lock.ts`).
   */
  pencilTypes: boolean;
  /** Pencil only, this device's choice (kept natively, on by default): once a pen was used here, a finger scrolls, even in Draw. */
  pencilOnly?: boolean;
  /** A pen was used on this device before (kept natively): a new web view knows it from the first touch. */
  penSeen?: boolean;
  /**
   * The page can be written (an editable page, whatever the device's drawing tools): marks moved by the person's own
   * text edits are re-anchored and saved, also with the ink only shown (`mode` off), as the web's page host does.
   */
  writes?: boolean;
  /** The eraser's way, this device's (kept natively): whole strokes, or the parts of strokes under it. */
  eraseMode?: InkEraserMode;
  /** The eraser's size, this device's (kept natively). */
  eraserSize?: InkEraserSize;
  /** The page's background (the paper behind the text and its ink), drawn on the editor's root. */
  paper?: DrawingBackground;
  /**
   * How far the page is zoomed (`page-zoom.ts`): the text is drawn scaled and the ink is not, so every box the ink
   * measures is on screen and the column it scales with is the text's width on screen. 1: not zoomed.
   */
  zoom?: number;
  editor: Editor | null;
  /** The editor's root, the ink surface: the side margins and the room below the text take a pen too. */
  wrapper: HTMLElement | null;
  /** The text's own box (positioned): the frame goes in it, so ink scrolls with the text. */
  body: HTMLElement | null;
  controllerRef: RefObject<PageInkController | null>;
  inbox: PageInkInbox;
  onInk?: (changed: InkElement[], input: 'pen' | 'pointer') => void;
  onInkState?: (state: PageInkState) => void;
  onInkBusy?: (busy: boolean) => void;
  onModeChange?: (mode: InkMode) => void;
};

/** Meta on the editor steps ink makes itself (an id, a space grown): they do not give ⌘Z back to the editor. */
const INK_HOST = 'pageInkHost';
/** Room left below a stroke when it grows a writing space, in CSS pixels. */
const SPACE_ROOM = 24;

export function PageInkHost(props: PageInkHostProps) {
  const { mode, onModeChange } = props;
  return (
    // A page has typed text a pen could write into (the web's page host says so too).
    <InkLayer.Root mode={mode} onModeChange={onModeChange} pencilText>
      <PageInkBody {...props} />
    </InkLayer.Root>
  );
}

function PageInkBody({ frameId, mode, pencilTypes, pencilOnly, penSeen, eraseMode = 'stroke', eraserSize = 'medium', writes, paper = 'none', zoom = 1, editor, wrapper, body, controllerRef, inbox, onInk, onInkState, onInkBusy }: PageInkHostProps) {
  const ink = useInk();
  useInkGuard({ mode, pencilOnly, penSeen, eraserSize });
  const { replace, reset, drop, releaseLost, deleteElements, relayout, undo, redo, undoDepth, setTool, toggleTool, setStyle, restyleSelection, deleteSelection, setPencilTypes, setFingerDraws } = ink;
  // The device's choice is native's (the app's key-value store); the layer's own copy follows it.
  useEffect(() => {
    setPencilTypes(pencilTypes);
  }, [pencilTypes, setPencilTypes]);
  const { setEraseMode } = ink;
  useEffect(() => {
    setEraseMode(eraseMode);
  }, [eraseMode, setEraseMode]);
  usePagePaper(wrapper, paper, zoom);
  // A new zoom is a new column on screen: the ink is placed again, as for a wider screen.
  const zoomRef = useRef(zoom);
  useLayoutEffect(() => {
    if (zoomRef.current === zoom) return;
    zoomRef.current = zoom;
    relayout(frameId);
  }, [zoom, relayout, frameId]);
  const zoomOf = useCallback(() => zoomRef.current, []);
  const busy = useInkBusy();
  const lost = useLostInk(frameId);
  const latest = useRef({ onInk, onInkState, onInkBusy });
  useLayoutEffect(() => {
    latest.current = { onInk, onInkState, onInkBusy };
  });

  // The page's ink as native gave it, with this person's changes on top: the frame merges it by version.
  const [elements, setElements] = useState<readonly InkElement[]>(() => inbox.current() ?? []);
  const [loaded, setLoaded] = useState(() => inbox.current() !== null);
  // Taken: from now on what native sends comes here (`controllerRef`), and the web view keeps the page once.
  useEffect(() => inbox.clear(), [inbox]);
  const merge = useCallback((changed: readonly InkElement[], gone: ReadonlySet<string> = new Set()) => {
    setElements((now) => {
      const byId = new Map(now.map((element) => [element.id, element]));
      for (const element of changed) byId.set(element.id, element);
      for (const id of gone) byId.delete(id);
      return [...byId.values()];
    });
  }, []);

  // Show anchors each freed stroke to the block nearest where it last was (`place` comes from the frame).
  const placeFreedRef = useRef<((element: FreedrawElement) => FreedrawElement | null) | null>(null);
  const lostRef = useRef(lost);
  useLayoutEffect(() => {
    lostRef.current = lost;
  });

  useLayoutEffect(() => {
    controllerRef.current = {
      reset: (next) => {
        setElements(next);
        setLoaded(true);
        reset(frameId, next);
      },
      apply: (next) => {
        merge(next);
        replace(frameId, next);
      },
      drop: (ids) => {
        merge([], new Set(ids));
        drop(frameId, ids);
      },
      command: (command) => {
        if (command.type === 'tool') setTool(command.tool);
        else if (command.type === 'toggleTool') toggleTool();
        else if (command.type === 'fingerDraws') setFingerDraws(command.on);
        else if (command.type === 'style') {
          setStyle(command.tool, { ...(command.color ? { color: command.color } : {}), ...(command.width ? { width: command.width } : {}) });
          if (command.restyleSelection) restyleSelection({ ...(command.color ? { strokeColor: command.color } : {}), ...(command.width ? { strokeWidth: command.width } : {}) }, command.tool);
        } else if (command.type === 'undo') undo();
        else if (command.type === 'redo') redo();
        else if (command.type === 'deleteSelection') deleteSelection();
        else if (command.type === 'showLost') releaseLost(frameId, undefined, placeFreedRef.current ?? undefined);
        else if (command.type === 'deleteLost') deleteElements(frameId, lostRef.current.map((element) => element.id));
      },
    };
    return () => {
      controllerRef.current = null;
    };
  });
  // The ink's colours and controls follow the app's dark page, as the web's do in its dark theme.
  useEffect(() => {
    const root = document.documentElement;
    const before = root.dataset.theme;
    root.dataset.theme = 'dark';
    for (const [name, value] of Object.entries(inkVars)) root.style.setProperty(name, value);
    return () => {
      if (before === undefined) delete root.dataset.theme;
      else root.dataset.theme = before;
      for (const name of Object.keys(inkVars)) root.style.removeProperty(name);
    };
  }, []);

  // What native draws: the tool row, Undo and Redo, and "N marks lost their place".
  const state = useMemo<PageInkState>(
    () => ({
      mode: ink.mode,
      tool: ink.tool,
      drawingTool: ink.drawingTool,
      previousTool: ink.previousTool,
      heldTool: ink.heldTool,
      eraserModes: ERASER_MODES,
      styles: ink.styles,
      penSeen: ink.penSeen,
      pencilText: ink.pencilText,
      fingerDraws: ink.fingerDraws,
      canUndo: ink.canUndo,
      canRedo: ink.canRedo,
      selection: ink.selection ? ink.selection.ids.length : 0,
      lost: lost.length,
    }),
    [ink.mode, ink.tool, ink.drawingTool, ink.previousTool, ink.heldTool, ink.styles, ink.penSeen, ink.pencilText, ink.fingerDraws, ink.canUndo, ink.canRedo, ink.selection, lost.length],
  );
  const sent = useRef('');
  useEffect(() => {
    const key = JSON.stringify(state);
    if (key === sent.current) return;
    sent.current = key;
    latest.current.onInkState?.(state);
  }, [state]);
  // A stroke, erase, lasso or move in progress: native holds its own scrolling still meanwhile (and never after the ink goes).
  useEffect(() => {
    latest.current.onInkBusy?.(busy);
  }, [busy]);
  useEffect(() => () => latest.current.onInkBusy?.(false), []);

  // The editor's root is the surface: the editor inside it never remounts when ink arrives or goes.
  useInkSurface(wrapper, { className: 'page-ink-surface', onTap: defaultInkTap });

  // ⌘Z from a hardware keyboard after a pen stroke is ink's (`ink-undo.ts`); the page's own typing gives it back.
  const depth = useRef(undoDepth);
  useLayoutEffect(() => {
    depth.current = undoDepth;
  }, [undoDepth]);
  useEffect(() => {
    if (!editor) return;
    setInkUndo(editor, { undo: (again) => (again ? redo() : undo()), depth: () => depth.current });
    return () => setInkUndo(editor, null);
  }, [editor, undo, redo]);
  useEffect(() => {
    if (editor) lowerInkUndoBase(editor, undoDepth);
  }, [editor, undoDepth]);

  // Room below the last block to write in, once a pen is seen or Draw is on (a page without ink is unchanged): the
  // web's 40% of the view. The web view here is as tall as its content, so the room is 40% of the screen instead.
  const room = Boolean(ink.mode !== 'off' && (ink.penSeen || ink.mode === 'draw'));
  useEffect(() => {
    if (!body || !room) return;
    body.setAttribute('data-ink-room', '');
    body.style.setProperty('padding-bottom', `${Math.round((window.screen?.height || 800) * 0.4)}px`);
    return () => {
      body.removeAttribute('data-ink-room');
      body.style.removeProperty('padding-bottom');
    };
  }, [body, room]);

  // The margin's width changes with the screen: margin ink is placed and clamped again.
  useEffect(() => {
    if (!wrapper || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => relayout(frameId));
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [wrapper, relayout, frameId]);

  const onChange = useCallback(
    (changed: InkElement[], meta: { input: 'pen' | 'pointer' }) => {
      merge(changed);
      latest.current.onInk?.(changed, meta.input);
    },
    [merge],
  );

  if (!loaded || !editor || !wrapper || !body) return null;
  return <PageInkFrame frameId={frameId} editor={editor} wrapper={wrapper} body={body} elements={elements} editable={writes ?? ink.mode !== 'off'} onChange={onChange} placeFreedRef={placeFreedRef} zoomOf={zoomOf} />;
}

/** A stroke's points never change while it is the same object: their box is worked out once. */
const pointBoxes = new WeakMap<object, { minX: number; minY: number; maxX: number; maxY: number }>();

/**
 * A kept line's key for the pass's cache of found lines: the same words and neighbours in the same block are found
 * once. Made once per line object (strokes are immutable), as every stroke beside a long list asks on every
 * keystroke in it.
 */
const lineKeys = new WeakMap<AnchorLine, string>();
function lineKey(block: PageBlock, line: AnchorLine): string {
  let key = lineKeys.get(line);
  if (key === undefined) lineKeys.set(line, (key = [keyOf(block), line.quote, line.prefix ?? '\u0001', line.suffix ?? '\u0001', line.start].join('\u0000')));
  return key;
}

/** How long after a stroke the next one is still the same burst of writing (one note's strokes share its line). */
const BURST_MS = 1_500;

/** A stroke's centre line's box where `place` draws it (its own box, scaled and moved; turned strokes go point by point). */
function centreBox(element: FreedrawElement, place: Pick<AnchorFrame, 'x' | 'y'> & { scaleX: number; scaleY: number }): Extent {
  if (element.angle) {
    const points = framePoints(element, place);
    return { minX: Math.min(...points.map(([x]) => x)), minY: Math.min(...points.map(([, y]) => y)), maxX: Math.max(...points.map(([x]) => x)), maxY: Math.max(...points.map(([, y]) => y)) };
  }
  const box = pointsBox(element);
  return { minX: place.x + box.minX * place.scaleX, minY: place.y + box.minY * place.scaleY, maxX: place.x + box.maxX * place.scaleX, maxY: place.y + box.maxY * place.scaleY };
}

/** The top and bottom of some centre lines together (a mark's copies). */
function spanOf(lines: readonly (readonly { y: number }[])[]): { minY: number; maxY: number } {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const line of lines) {
    for (const point of line) {
      if (point.y < minY) minY = point.y;
      if (point.y > maxY) maxY = point.y;
    }
  }
  return { minY, maxY };
}

function pointsBox(element: Pick<FreedrawElement, 'points'>) {
  const known = pointBoxes.get(element.points);
  if (known) return known;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of element.points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const box = Number.isFinite(minX) ? { minX, minY, maxX, maxY } : { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  pointBoxes.set(element.points, box);
  return box;
}

/** The element with its text anchor moved to another block (the words went there with a split or a join). */
function reanchored(element: FreedrawElement, moved: { block: string; start: number; end: number }): FreedrawElement {
  const data = element.customData?.ensemble;
  const anchor = data?.anchor as TextAnchor;
  return touch({ ...element, customData: { ...element.customData, ensemble: { ...data, anchor: { ...anchor, block: moved.block, start: moved.start, end: moved.end } } } });
}

/** How long the person's editing pauses before a note whose line it weakened keeps that line again. */
const RELINE_MS = 1_500;

/** The element keeping `line` as it reads now; its y moves by `shift` (drawn units) with `line.dy`, so it stays where it is. */
function relined(element: FreedrawElement, line: AnchorLine, shift: number): FreedrawElement {
  const data = element.customData?.ensemble;
  const anchor = data?.anchor;
  if (anchor?.kind !== 'block') return element;
  return touch({ ...element, y: element.y + shift, customData: { ...element.customData, ensemble: { ...data, anchor: { ...anchor, line } } } });
}

type Pass = {
  blocks: PageBlock[];
  byId: Map<string, PageBlock>;
  origin: DOMRect;
  column: number;
  area: Box | null;
  boxes: Map<Element, Box | null>;
  texts: Map<Element, ReturnType<typeof blockText>>;
  /** A block's lines (`linesOf`), and a kept line found among them (`findLineMatch`), once per pass. */
  lines: Map<Element, BlockLineAt[]>;
  found: Map<string, LineMatch | null>;
  dirty: Dirty;
};

// A pass's reads, each made once per layout pass (a block's text, a box, a block's lines, where a kept line is among
// them): with many notes beside a long list, every stroke on it asks the same questions.

/** A block's text, read once per layout pass. */
const readIn = (now: Pass) => (dom: Element) => {
  let read = now.texts.get(dom);
  if (!read) now.texts.set(dom, (read = blockText(dom)));
  return read;
};
function boxIn(now: Pass, element: Element) {
  if (!now.boxes.has(element)) now.boxes.set(element, boxOf(element, now.origin));
  return now.boxes.get(element) ?? null;
}
function linesIn(now: Pass, block: PageBlock) {
  let lines = now.lines.get(block.dom);
  if (!lines) now.lines.set(block.dom, (lines = linesOf(block.dom, readIn(now))));
  return lines;
}
function lineMatchIn(now: Pass, block: PageBlock, line: AnchorLine): LineMatch | null {
  const key = lineKey(block, line);
  let match = now.found.get(key);
  if (match === undefined) now.found.set(key, (match = findLineMatch(linesIn(now, block), line)));
  return match;
}
function lineIndexIn(now: Pass, block: PageBlock, line: AnchorLine) {
  return lineMatchIn(now, block, line)?.index ?? -1;
}
/** The top of the line a block anchor keeps, now: "hidden" when it has no layout (a closed toggle's body), undefined when no line is it. */
function lineTopIn(now: Pass, block: PageBlock, line: AnchorLine): number | 'hidden' | undefined {
  const index = lineIndexIn(now, block, line);
  const found = linesIn(now, block)[index];
  if (!found) return undefined;
  return boxIn(now, found.dom)?.y ?? 'hidden';
}

/** A stroke beside a block, where the frame draws it now, and the index of the line it keeps (null for none). */
type PlacedNote = { id: string; box: Extent; line: number | null };

/**
 * The page's frame, in the text's box (through a portal): ink scrolls with the text. The web's `PageInkFrame`,
 * with the page's own web view as the scroller (native scrolls around it).
 */
function PageInkFrame({
  frameId,
  editor,
  wrapper,
  body,
  elements,
  editable,
  onChange,
  placeFreedRef,
  zoomOf,
}: {
  frameId: string;
  editor: Editor;
  wrapper: HTMLElement;
  body: HTMLElement;
  elements: readonly InkElement[];
  editable: boolean;
  onChange: (changed: InkElement[], meta: { input: 'pen' | 'pointer' }) => void;
  placeFreedRef: RefObject<((element: FreedrawElement) => FreedrawElement | null) | null>;
  /** The page's zoom now (the column on screen is the text's width times it). */
  zoomOf: () => number;
}) {
  const { reflow, replace } = useInk();

  // Block positions, boxes and text are read once per layout pass: frameFor runs once per stroke.
  const passes = useMemo(
    () =>
      new LayoutPasses<Pass>((dirty) => {
        const blocks = pageBlocks(editor.view);
        const origin = body.getBoundingClientRect();
        // Margin ink is kept where it can be seen: the editor's root, inside the web view.
        const outer = wrapper.getBoundingClientRect();
        const left = Math.max(outer.left, 0);
        const right = Math.min(outer.right, window.innerWidth);
        return {
          blocks,
          byId: new Map(blocks.filter((block) => block.id).map((block) => [block.id!, block])),
          origin,
          // The text's width on screen: zoomed text is drawn scaled, and the boxes above are read on screen too.
          column: (editor.view.dom.clientWidth || body.clientWidth) * zoomOf(),
          area: right > left ? { x: left - origin.left, y: outer.top - origin.top, w: right - left, h: outer.height } : null,
          boxes: new Map(),
          texts: new Map(),
          lines: new Map(),
          found: new Map(),
          dirty,
        };
      }),
    [editor, body, wrapper, zoomOf],
  );
  const measure = useCallback(() => passes.read(), [passes]);

  // The blocks laid out anew since the frame's last pass: edited, or moved or resized on screen. Ink on the others
  // keeps its place without a question (`reflow`'s `only`); a new column, a new visible area or a change that
  // touched every block (an attribute step, a resize) re-places it all. (The web's, ensemblework/ensemble#567 and
  // #569; the phone's editor has no co-editors' carets, so nothing else lays a block out anew.)
  const lastLayout = useRef<{ column: number; area: Box | null; boxes: Map<string, Box> } | null>(null);
  // Marks last placed in another block than the one they name (a split moved their words): until their move is
  // written, the block they name says nothing about where they are, so they are always placed again.
  const unsettled = useRef(new Set<string>());
  // Strokes deleted (erased, or gone with their page) leave the set.
  useEffect(() => {
    const live = new Set(elements.filter((element) => !element.isDeleted).map((element) => element.id));
    for (const id of unsettled.current) if (!live.has(id)) unsettled.current.delete(id);
  }, [elements]);
  const mayHaveMoved = useCallback((now: Pass): ((anchor: InkAnchor, element: FreedrawElement) => boolean) | undefined => {
    const last = lastLayout.current;
    const boxes = new Map<string, Box>();
    const changed = new Set<string>();
    for (const block of now.blocks) {
      if (block.index < 0 || !block.id) continue;
      const box = boxOf(block.dom, now.origin);
      if (!box) continue;
      boxes.set(block.id, box);
      const before = last?.boxes.get(block.id);
      if (!before || before.x !== box.x || before.y !== box.y || before.w !== box.w || before.h !== box.h || touched(now.dirty, block)) changed.add(block.id);
    }
    const area = now.area;
    const sameArea = last && (last.area === area || (last.area && area && last.area.x === area.x && last.area.y === area.y && last.area.w === area.w && last.area.h === area.h));
    const all = !last || now.dirty.full || last.column !== now.column || !sameArea;
    lastLayout.current = { column: now.column, area, boxes };
    if (all) return undefined;
    return (anchor, element) => {
      const id = anchor.kind === 'block' ? anchor.id : anchor.kind === 'text' ? anchor.block : null;
      return id === null || changed.has(id) || !boxes.has(id) || unsettled.current.has(element.id);
    };
  }, []);

  // What changed since the last layout pass (`layout-pass.ts`): marks in blocks no change touched move with their block's box.
  const frame = useRef(0);
  useEffect(() => {
    const schedule = () => {
      if (frame.current) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        // Only ink on blocks the pass touched or moved is re-placed, at once, and drawn again only when a stroke moved.
        const now = passes.take();
        reflow(frameId, now ? mayHaveMoved(now) : undefined);
      });
    };
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      if (!transaction.docChanged) return;
      passes.note(transaction);
      // The page's own typing gives ⌘Z back to the editor; ink's own steps (an id, a space grown) do not.
      if (!transaction.getMeta(INK_HOST) && !transaction.getMeta('preventUpdate')) releaseInkUndo(editor);
      schedule();
    };
    editor.on('transaction', onTransaction);
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            passes.noteResize();
            schedule();
          });
    observer?.observe(body);
    observer?.observe(editor.view.dom);
    // Words also move without an edit or a resize: a web font arriving (font-display: swap), or the page's type
    // settings changing (text size, theme). Both re-place all the ink. Other writes to the root's style (this
    // layer's own colours) change no type and move nothing; what changes the column's geometry the ResizeObserver
    // above sees.
    const relaid = () => {
      passes.noteResize();
      schedule();
    };
    const typography = () => {
      const style = getComputedStyle(editor.view.dom);
      return [style.fontFamily, style.fontSize, style.letterSpacing, style.wordSpacing, style.lineHeight].join('|');
    };
    let typed = typography();
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.addEventListener?.('loadingdone', relaid);
    const settings =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver(() => {
            const now = typography();
            if (now === typed) return;
            typed = now;
            relaid();
          });
    settings?.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme', 'data-page-width'] });
    return () => {
      editor.off('transaction', onTransaction);
      fonts?.removeEventListener?.('loadingdone', relaid);
      settings?.disconnect();
      observer?.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [editor, body, reflow, frameId, passes, mayHaveMoved]);

  // The page's strokes as the frame has them now, for a new stroke to join the note it is written into: the host's
  // copy, and each change the moment the layer makes it (a quick second stroke comes before a render).
  const elementsNow = useRef<{ from: readonly InkElement[] | null; byId: Map<string, InkElement>; version: number }>({ from: null, byId: new Map(), version: 0 });
  useLayoutEffect(() => {
    if (elementsNow.current.from === elements) return;
    elementsNow.current = { from: elements, byId: new Map(elements.map((element) => [element.id, element])), version: elementsNow.current.version + 1 };
  }, [elements]);
  // The lines handed out in the last moment: one burst of writing (a note's strokes) and strokes moved together (a
  // lasso's, anchored one by one before any is saved) share a line.
  const handedOut = useRef<{ block: string; box: Extent; line: number; at: number }[]>([]);
  // Each block's notes where they are drawn now (their frames as `frameFor` gives them, margin clamp included), once
  // per layout pass and change of the page's strokes.
  const frameForNow = useRef<((anchor: InkAnchor, element: FreedrawElement) => InkAnchorFrame) | null>(null);
  const notesNow = useRef<{ pass: Pass | null; version: number; byBlock: Map<string, PlacedNote[]> }>({ pass: null, version: -1, byBlock: new Map() });

  // Marks moved to the block their words went to, written once the layout pass is over.
  const moves = useRef(new Map<string, FreedrawElement>());
  const flushMoves = useCallback(() => {
    const list = [...moves.current.values()];
    moves.current.clear();
    if (!list.length) return;
    replace(frameId, list);
    onChange(list, { input: 'pointer' });
  }, [replace, onChange, frameId]);

  // Notes whose line the person's own edits left found but less sure (an item added beside it, its words edited),
  // kept again as the line reads now once the editing pauses: the next edit still finds it, and the note never snaps
  // back to where it was drawn. Others' edits write nothing. (The web's page-ink-layer.tsx, `relineLater`.)
  const relinePending = useRef(new Set<string>());
  const relineTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRelines = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    flushRelines.current = () => {
      relineTimer.current = null;
      const ids = [...relinePending.current];
      relinePending.current.clear();
      const now = measure();
      if (!now || !editable) return;
      const list: FreedrawElement[] = [];
      for (const id of ids) {
        const element = elementsNow.current.byId.get(id);
        if (!element || element.isDeleted || !isFreedraw(element)) continue;
        const anchor = element.customData?.ensemble?.anchor;
        if (anchor?.kind !== 'block' || !anchor.line) continue;
        const block = now.byId.get(anchor.id);
        const box = block ? boxIn(now, block.dom) : null;
        if (!block || !box) continue;
        const match = lineMatchIn(now, block, anchor.line);
        const lines = linesIn(now, block);
        const lineBox = match && match.rank < 4 && lines.length > 1 ? boxIn(now, lines[match.index]!.dom) : null;
        if (!match || !lineBox) continue;
        const drawnWidth = element.customData?.ensemble?.w;
        const scale = drawnWidth && drawnWidth > 0 ? now.column / drawnWidth : 1;
        const fresh = describeLine(lines, match.index, (lineBox.y - box.y) / scale);
        if (fresh) list.push(relined(element, fresh, fresh.dy - anchor.line.dy));
      }
      if (!list.length) return;
      replace(frameId, list);
      onChange(list, { input: 'pointer' });
    };
  });
  const relineLater = useCallback((id: string) => {
    relinePending.current.add(id);
    if (relineTimer.current) clearTimeout(relineTimer.current);
    relineTimer.current = setTimeout(() => flushRelines.current(), RELINE_MS);
  }, []);
  useEffect(
    () => () => {
      if (relineTimer.current) clearTimeout(relineTimer.current);
    },
    [],
  );

  /** The id of a top-level block the stroke anchors to, naming it now when the page was saved before ids (`#<index>`). */
  const named = useCallback(
    (key: string, blocks: readonly PageBlock[]): string | null => {
      if (!key.startsWith('#')) return key;
      if (!editable) return null;
      const block = blocks.find((item) => item.index === Number(key.slice(1)));
      const node = block ? editor.state.doc.nodeAt(block.pos) : null;
      if (!block || !node) return null;
      const id = newBlockId();
      editor.view.dispatch(editor.state.tr.setNodeAttribute(block.pos, BLOCK_ID_ATTR, id).setMeta('addToHistory', false).setMeta(INK_HOST, true));
      passes.invalidate();
      return id;
    },
    [editor, editable, passes],
  );

  /** A stroke below the last block: the writing space there grows to hold it, or one is added. Its id, or null. */
  const growSpace = useCallback(
    (bounds: InkStrokeShape['bounds'], last: PageBlock, lastBox: Box, column: number): string | null => {
      if (!editable) return null;
      const paragraph = editor.schema.nodes.paragraph;
      if (!paragraph || !(SPACE_ATTR in (paragraph.spec.attrs ?? {})) || column <= 0) return null;
      const isSpace = last.node.type === paragraph && spaceHeight(last.node.attrs[SPACE_ATTR]) !== null;
      if (isSpace) {
        const id = named(keyOf(last), [last]);
        if (!id) return null;
        const needed = Math.min(SPACE_MAX, (bounds.maxY + SPACE_ROOM - lastBox.y) / column);
        if (needed > (last.node.attrs[SPACE_ATTR] as number)) editor.view.dispatch(editor.state.tr.setNodeAttribute(last.pos, SPACE_ATTR, spaceHeight(needed)).setMeta('addToHistory', false).setMeta(INK_HOST, true));
        return id;
      }
      const id = newBlockId();
      const height = Math.min(SPACE_MAX, Math.max(SPACE_MIN, (bounds.maxY + SPACE_ROOM - (lastBox.y + lastBox.h)) / column));
      const end = editor.state.doc.content.size;
      editor.view.dispatch(editor.state.tr.insert(end, paragraph.create({ [BLOCK_ID_ATTR]: id, [SPACE_ATTR]: spaceHeight(height) })).setMeta('addToHistory', false).setMeta(INK_HOST, true));
      return id;
    },
    [editor, editable, named],
  );

  /** The strokes beside `block` where the frame draws them now, each with its line (null for none); strokes whose line is not found are left out. */
  const notesIn = useCallback((now: Pass, block: PageBlock, lines: readonly BlockLineAt[]): PlacedNote[] => {
    const cache = notesNow.current;
    if (cache.pass !== now || cache.version !== elementsNow.current.version) notesNow.current = { pass: now, version: elementsNow.current.version, byBlock: new Map() };
    const known = notesNow.current.byBlock.get(block.id!);
    if (known) return known;
    const notes: PlacedNote[] = [];
    for (const element of elementsNow.current.byId.values()) {
      if (element.isDeleted || !isFreedraw(element)) continue;
      const anchor = element.customData?.ensemble?.anchor;
      if (anchor?.kind !== 'block' || anchor.id !== block.id) continue;
      const line = anchor.line ? lineIndexIn(now, block, anchor.line) : null;
      if (line !== null && !lines[line]) continue;
      const frame = frameForNow.current?.(anchor, element);
      if (!frame || frame === 'hidden' || Array.isArray(frame)) continue;
      notes.push({ id: element.id, box: centreBox(element, placeElement(element, () => frame)), line });
    }
    notesNow.current.byBlock.set(block.id!, notes);
    return notes;
  }, []);
  /** The line of the note a stroke beside `block` belongs to: an index into `lines`, null for a note on the block itself, undefined for none. */
  const noteLine = useCallback(
    (now: Pass, block: PageBlock, lines: readonly BlockLineAt[], bounds: Extent, moving: ReadonlySet<string>, at: number): number | null | undefined => {
      handedOut.current = handedOut.current.filter((given) => at - given.at < BURST_MS);
      const given = handedOut.current.filter((entry) => entry.block === block.id);
      // A burst's note is the strokes handed the same line: a second line of writing joins one of two strokes or more.
      const recent = given.map((entry) => ({ box: entry.box, line: entry.line, recent: true, strokes: given.filter((other) => other.line === entry.line).length }));
      const placed = notesIn(now, block, lines).filter((note) => !moving.has(note.id));
      const heights = [bounds.maxY - bounds.minY, ...recent.map((note) => note.box.maxY - note.box.minY)];
      return sharedLine(bounds, [...recent, ...placed], strokeGroupGap(heights));
    },
    [notesIn],
  );
  /**
   * Which of a block's lines a stroke beside it keeps (`AnchorLine`, its `dy` measured now), or null for none: the
   * line of a note it belongs to (`sharedLine`: written in the same burst, or overlapping the note), or else the line
   * nearest its middle. So a note written over two of a list's lines stays one, beside its first, and notes written
   * apart beside neighbouring items keep their own. Lines are kept only in a block of more than one.
   */
  const lineFor = useCallback(
    (now: Pass, block: PageBlock, bounds: Extent, moving: ReadonlySet<string>): AnchorLine | null => {
      const lines = linesIn(now, block);
      const top = boxIn(now, block.dom);
      if (lines.length < 2 || !top) return null;
      const at = performance.now();
      const shared = block.id ? noteLine(now, block, lines, bounds, moving, at) : undefined;
      if (shared === null) return null;
      const index = shared ?? nearestLine(lines, (bounds.minY + bounds.maxY) / 2, (dom) => boxIn(now, dom));
      const box = lines[index] ? boxIn(now, lines[index].dom) : null;
      const line = box ? describeLine(lines, index, box.y - top.y) : null;
      if (line && block.id) handedOut.current.push({ block: block.id, box: bounds, line: index, at });
      return line;
    },
    [noteLine],
  );

  const anchorFor = useCallback(
    (stroke: InkStrokeShape): InkAnchor | null => {
      const now = measure();
      if (!now) return null;
      const blocks = now.blocks;
      const tops = blocks.filter((block) => block.index >= 0);
      // A mark drawn once per line of its words (a wrapped mark the person moved) goes by every copy: the words under
      // all of them, fitted to the first line, so it is drawn on each line again.
      const copies = stroke.copies ?? [];
      const span = copies.length ? spanOf([stroke.points, ...copies]) : stroke.bounds;
      const words = wordsNear(blocks, now.origin, span);
      const verdict = classifyStroke(stroke, words);
      if (verdict.kind === 'mark') {
        const more = copies.map((points) => classifyStroke({ points, highlighter: stroke.highlighter }, words));
        const joined = copies.length > 0 && more.every((one) => one.kind === 'mark');
        const marked = joined ? [...new Set([...verdict.words, ...more.flatMap((one) => (one.kind === 'mark' ? one.words : []))])].sort((a, b) => a - b) : verdict.words;
        const text = textAnchorFor(words, marked, blocks, now.origin, { read: readIn(now), perLine: joined });
        const id = text ? named(text.block, blocks) : null;
        if (text && id) return { ...text, block: id };
      }
      const boxes = tops.flatMap((block) => {
        const box = boxIn(now, block.dom);
        return box ? [{ id: keyOf(block), ...box }] : [];
      });
      const last = tops.at(-1);
      const lastBox = boxes.at(-1);
      if (last && lastBox && stroke.bounds.minY > lastBox.y + lastBox.h + 2) {
        const grown = growSpace(stroke.bounds, last, lastBox, now.column);
        passes.invalidate();
        if (grown) return { kind: 'block', id: grown };
      }
      const { bounds } = stroke;
      const key = blockAnchorFor({ x: bounds.minX, y: bounds.minY, w: bounds.maxX - bounds.minX, h: bounds.maxY - bounds.minY }, boxes);
      // Beside a line inside a block of several (a list item, a quote's line), the ink keeps that line too, read
      // before naming the block (naming can redraw its element).
      const chosen = key ? tops.find((block) => keyOf(block) === key) : undefined;
      const line = chosen ? lineFor(now, chosen, bounds, new Set(stroke.moving ?? [])) : null;
      const id = key ? named(key, blocks) : null;
      return id ? { kind: 'block', id, ...(line ? { line } : {}) } : null;
    },
    [measure, named, growSpace, passes, lineFor],
  );

  // Where each mark was placed last, and its block's box then: a mark in a block no change touched moves with it.
  const placed = useRef(new Map<string, { block: string; box: Box; frame: InkAnchorFrame }>());

  const frameFor = useCallback(
    (anchor: InkAnchor, element: FreedrawElement): InkAnchorFrame => {
      const now = measure();
      if (!now) return null;
      if (anchor.kind === 'text') {
        const own = now.byId.get(anchor.block);
        const before = placed.current.get(element.id);
        const box = own ? boxIn(now, own.dom) : null;
        if (own && box && before && before.block === anchor.block && !touched(now.dirty, own)) {
          const dx = box.x - before.box.x;
          const dy = box.y - before.box.y;
          const move = (frame: AnchorFrame): AnchorFrame => ({ ...frame, x: frame.x + dx, y: frame.y + dy });
          const shifted: InkAnchorFrame = !before.frame || before.frame === 'hidden' ? before.frame : Array.isArray(before.frame) ? before.frame.map(move) : move(before.frame as AnchorFrame);
          placed.current.set(element.id, { block: anchor.block, box, frame: shifted });
          return shifted;
        }
        const place = textPlace(now.blocks, anchor, element.customData?.ensemble?.at ?? null, now.origin, readIn(now));
        // Only this person's own changes move a mark and save it: others' steps come with their own moves.
        if (place.moved && editable && (now.dirty.local || !now.dirty.remote) && !moves.current.has(element.id)) {
          if (!moves.current.size) queueMicrotask(flushMoves);
          moves.current.set(element.id, reanchored(element, place.moved));
        }
        if (own && box && !place.moved) placed.current.set(element.id, { block: anchor.block, box, frame: place.frame });
        else placed.current.delete(element.id);
        if (place.moved) unsettled.current.add(element.id);
        else unsettled.current.delete(element.id);
        return place.frame;
      }
      if (anchor.kind !== 'block') return null;
      const block = now.byId.get(anchor.id);
      if (!block) return null;
      const box = boxIn(now, block.dom);
      if (!box) return 'hidden';
      const drawnWidth = element.customData?.ensemble?.w;
      const scale = drawnWidth && drawnWidth > 0 ? now.column / drawnWidth : 1;
      const points = pointsBox(element);
      // Ink beside a line inside the block follows that line (`frame.line`); a line with no layout (in a closed toggle)
      // hides it. A line no longer there leaves the ink where it was drawn in the block: not lost, and never on another
      // line's words.
      const lineTop = anchor.line ? lineTopIn(now, block, anchor.line) : undefined;
      if (lineTop === 'hidden') return 'hidden';
      if (anchor.line && typeof lineTop === 'number' && editable && now.dirty.local && (lineMatchIn(now, block, anchor.line)?.rank ?? 4) < 4) relineLater(element.id);
      // Ink beside a closed toggle's body is shut with it; ink beside its summary stays.
      if (lineTop === undefined && block.node.type.name === 'toggleBlock' && block.node.attrs.collapsed) {
        const summary = block.dom.querySelector('.toggle-block-content > :first-child') ?? block.dom.firstElementChild;
        const shown = summary ? boxIn(now, summary) : null;
        if (shown && box.y + (element.y + points.minY) * scale > shown.y + shown.h + 4) return 'hidden';
      }
      const placedFrame: AnchorFrame = { x: box.x, y: box.y, w: now.column, ...(lineTop !== undefined ? { line: lineTop } : {}) };
      // Margin ink stays where it can be seen: a phone, with no margin, keeps it at the edge rather than off-screen.
      if (now.area) {
        const left = placedFrame.x + (element.x + points.minX) * scale;
        const right = placedFrame.x + (element.x + points.maxX) * scale;
        const areaRight = now.area.x + now.area.w;
        if (right > areaRight && right - left <= now.area.w) placedFrame.x -= right - areaRight;
        else if (left < now.area.x && right - left <= now.area.w) placedFrame.x += now.area.x - left;
      }
      return placedFrame;
    },
    [measure, editable, flushMoves, relineLater],
  );
  useLayoutEffect(() => {
    frameForNow.current = frameFor;
  }, [frameFor]);

  // Each change the moment the layer makes it, for the next stroke's note (a quick second stroke comes before a render).
  const onFrameChange = useCallback(
    (changed: InkElement[], meta: { input: 'pen' | 'pointer' }) => {
      for (const element of changed) elementsNow.current.byId.set(element.id, element);
      if (changed.length) elementsNow.current.version += 1;
      onChange(changed, meta);
    },
    [onChange],
  );

  // Show: the stroke anchors to the top-level block nearest where it last was, at today's column width.
  useEffect(() => {
    placeFreedRef.current = (element) => {
      const now = measure();
      const at = element.customData?.ensemble?.at;
      if (!now || !at) return null;
      let best: { block: PageBlock; box: Box; gap: number } | null = null;
      for (const block of now.blocks) {
        if (block.index < 0 || (!block.id && !editable)) continue;
        const box = boxIn(now, block.dom);
        if (!box) continue;
        const gap = at.y < box.y ? box.y - at.y : at.y > box.y + box.h ? at.y - box.y - box.h : 0;
        if (!best || gap < best.gap) best = { block, box, gap };
      }
      const id = best ? (best.block.id ?? named(keyOf(best.block), now.blocks)) : null;
      if (!best || !id) return null;
      return anchorElement(element, { kind: 'block', id }, { x: best.box.x, y: best.box.y, w: now.column }, at);
    };
    return () => {
      placeFreedRef.current = null;
    };
  });

  return createPortal(<InkLayer.Frame id={frameId} elements={elements} onChange={editable ? onFrameChange : undefined} anchorFor={anchorFor} frameFor={frameFor} area={() => wrapper} />, body);
}
