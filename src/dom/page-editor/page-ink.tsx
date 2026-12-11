import type { Editor } from '@tiptap/core';
import type { Transaction } from '@tiptap/pm/state';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';

import { anchorElement, blockAnchorFor, classifyStroke, touch, type AnchorFrame, type TextAnchor } from '@/vendor/drawing';
import { InkLayer, defaultInkTap, useInk, useInkBusy, useInkSurface, useLostInk, type FreedrawElement, type InkAnchor, type InkElement, type InkMode, type InkStrokeShape } from '@/vendor/ink';
import type { InkAnchorFrame } from '@/vendor/ink/store';
import { blockText, boxOf, keyOf, pageBlocks, textAnchorFor, textPlace, wordsNear, type Box, type PageBlock } from '@/vendor/page-ink/anchors';
import { lowerInkUndoBase, releaseInkUndo, setInkUndo } from '@/vendor/page-ink/ink-undo';
import { LayoutPasses, touched, type Dirty } from '@/vendor/page-ink/layout-pass';

import { BLOCK_ID_ATTR, newBlockId, SPACE_ATTR, SPACE_MAX, SPACE_MIN, spaceHeight } from './block-ids';
import type { PageInkCommand, PageInkState } from './commands';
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
    <InkLayer.Root mode={mode} onModeChange={onModeChange}>
      <PageInkBody {...props} />
    </InkLayer.Root>
  );
}

function PageInkBody({ frameId, editor, wrapper, body, controllerRef, inbox, onInk, onInkState, onInkBusy }: PageInkHostProps) {
  const ink = useInk();
  const { replace, reset, drop, releaseLost, deleteElements, relayout, undo, redo, undoDepth, setTool, setStyle, restyleSelection, deleteSelection } = ink;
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
    () => ({ mode: ink.mode, tool: ink.tool, drawingTool: ink.drawingTool, styles: ink.styles, penSeen: ink.penSeen, canUndo: ink.canUndo, canRedo: ink.canRedo, selection: ink.selection ? ink.selection.ids.length : 0, lost: lost.length }),
    [ink.mode, ink.tool, ink.drawingTool, ink.styles, ink.penSeen, ink.canUndo, ink.canRedo, ink.selection, lost.length],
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
  return <PageInkFrame frameId={frameId} editor={editor} wrapper={wrapper} body={body} elements={elements} editable={ink.mode !== 'off'} onChange={onChange} placeFreedRef={placeFreedRef} />;
}

/** A stroke's points never change while it is the same object: their box is worked out once. */
const pointBoxes = new WeakMap<object, { minX: number; minY: number; maxX: number; maxY: number }>();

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

type Pass = {
  blocks: PageBlock[];
  byId: Map<string, PageBlock>;
  origin: DOMRect;
  column: number;
  area: Box | null;
  boxes: Map<Element, Box | null>;
  texts: Map<Element, ReturnType<typeof blockText>>;
  dirty: Dirty;
};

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
}: {
  frameId: string;
  editor: Editor;
  wrapper: HTMLElement;
  body: HTMLElement;
  elements: readonly InkElement[];
  editable: boolean;
  onChange: (changed: InkElement[], meta: { input: 'pen' | 'pointer' }) => void;
  placeFreedRef: RefObject<((element: FreedrawElement) => FreedrawElement | null) | null>;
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
          column: editor.view.dom.clientWidth || body.clientWidth,
          area: right > left ? { x: left - origin.left, y: outer.top - origin.top, w: right - left, h: outer.height } : null,
          boxes: new Map(),
          texts: new Map(),
          dirty,
        };
      }),
    [editor, body, wrapper],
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

  const boxIn = (now: Pass, element: Element) => {
    if (!now.boxes.has(element)) now.boxes.set(element, boxOf(element, now.origin));
    return now.boxes.get(element) ?? null;
  };

  // Marks moved to the block their words went to, written once the layout pass is over.
  const moves = useRef(new Map<string, { element: FreedrawElement; moved: { block: string; start: number; end: number } }>());
  const flushMoves = useCallback(() => {
    const list = [...moves.current.values()].map(({ element, moved }) => reanchored(element, moved));
    moves.current.clear();
    if (!list.length) return;
    replace(frameId, list);
    onChange(list, { input: 'pointer' });
  }, [replace, onChange, frameId]);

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

  const anchorFor = useCallback(
    (stroke: InkStrokeShape): InkAnchor | null => {
      const now = measure();
      if (!now) return null;
      const blocks = now.blocks;
      const tops = blocks.filter((block) => block.index >= 0);
      const words = wordsNear(blocks, now.origin, stroke.bounds);
      const verdict = classifyStroke(stroke, words);
      if (verdict.kind === 'mark') {
        const text = textAnchorFor(words, verdict, blocks);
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
      const id = key ? named(key, blocks) : null;
      return id ? { kind: 'block', id } : null;
    },
    [measure, named, growSpace, passes],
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
          const shifted = before.frame && before.frame !== 'hidden' ? { ...before.frame, x: before.frame.x + box.x - before.box.x, y: before.frame.y + box.y - before.box.y } : before.frame;
          placed.current.set(element.id, { block: anchor.block, box, frame: shifted });
          return shifted;
        }
        const place = textPlace(now.blocks, anchor, element.customData?.ensemble?.at ?? null, now.origin, (dom) => {
          let read = now.texts.get(dom);
          if (!read) now.texts.set(dom, (read = blockText(dom)));
          return read;
        });
        // Only this person's own changes move a mark and save it: others' steps come with their own moves.
        if (place.moved && editable && (now.dirty.local || !now.dirty.remote) && !moves.current.has(element.id)) {
          if (!moves.current.size) queueMicrotask(flushMoves);
          moves.current.set(element.id, { element, moved: place.moved });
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
      // Ink beside a closed toggle's body is shut with it; ink beside its summary stays.
      if (block.node.type.name === 'toggleBlock' && block.node.attrs.collapsed) {
        const summary = block.dom.querySelector('.toggle-block-content > :first-child') ?? block.dom.firstElementChild;
        const shown = summary ? boxIn(now, summary) : null;
        if (shown && box.y + (element.y + points.minY) * scale > shown.y + shown.h + 4) return 'hidden';
      }
      const placedFrame: AnchorFrame = { x: box.x, y: box.y, w: now.column };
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
    [measure, editable, flushMoves],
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

  return createPortal(<InkLayer.Frame id={frameId} elements={elements} onChange={editable ? onChange : undefined} anchorFor={anchorFor} frameFor={frameFor} area={() => wrapper} />, body);
}
