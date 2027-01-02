'use dom';

import { IS_DOM, type DOMProps } from 'expo/dom';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import type { AnchorFrame } from '@/vendor/drawing';
import { InkLayer, defaultInkTap, useInk, useInkBusy, useInkSurface, useLostInk, type InkAnchor, type InkElement, type InkMode, type InkStrokeShape } from '@/vendor/ink';
import { colors } from '@/theme/tokens';
import { paperStyle } from '@/vendor/draw/paper';
import type { DrawingBackground } from '@/vendor/shared/drawing-backgrounds';

import { fingersDrawIn, usePinchZoom } from '../ink-host/pinch-zoom';
import { useInkGuard } from '../ink-host/use-ink-guard';
import { ERASER_MODES, type InkElementJson, type InkEraserMode, type InkEraserSize, type InkModeName, type PageInkCommand, type PageInkState } from '../page-editor/commands';
import { inkVars } from '../page-editor/theme-vars';
import { blockUnder, clearedBackdrop, fitScale, readPicture, type Picture } from './picture';

/**
 * A block diagram with pen ink on it (docs/SYSTEM_DESIGN.md §3, "Diagrams"): the hub's picture of the diagram (its
 * editor's layout, without the ink) drawn at the screen's width, and the web's ink layer (src/vendor/ink) over it in
 * diagram coordinates, as the web's editor puts it in React Flow's viewport (ensemblework/ensemble,
 * apps/hub-web/components/diagrams/diagram-ink.tsx). Ink drawn inside a block hangs on it (`nodeAnchorFor`, from the
 * boxes the picture marks); other ink is free. Native keeps the ink (the diagram's `DrawingSync`) and draws the tool
 * row: this side shows what native gives it (`elements`) and hands back what the person changed (`onInk`).
 */

/** What the native tool row asks of the ink, numbered so the same command twice runs twice. */
export type DiagramInkCommand = PageInkCommand | { type: 'drop'; ids: string[] } | { type: 'reset' };

export type DiagramCanvasProps = {
  /** The picture's SVG markup (Ensemble's own drawing of the diagram). */
  svg: string;
  /** The diagram's ink: its canvas key and live strokes. Null: no ink layer (drawings off; the picture has the ink). */
  ink: { frameId: string; elements: InkElementJson[] } | null;
  mode: InkModeName;
  /** The eraser's way, this device's (kept natively): whole strokes, or the parts of strokes under it. */
  eraseMode?: InkEraserMode;
  /** The eraser's size, this device's (kept natively). */
  eraserSize?: InkEraserSize;
  /** Pencil only, this device's choice (kept natively, on by default): once a pen was used here, a finger scrolls, even in Draw. */
  pencilOnly?: boolean;
  /** A pen was used on this device before (kept natively): a new web view knows it from the first touch. */
  penSeen?: boolean;
  command: { seq: number; command: DiagramInkCommand } | null;
  onInk?: (changed: InkElementJson[], input: 'pen' | 'pointer') => void;
  onInkState?: (state: PageInkState) => void;
  onInkBusy?: (busy: boolean) => void;
  onInkMode?: (mode: InkModeName) => void;
  /** The picture could not be read (not the hub's): native says so. */
  onUnreadable?: () => void;
  /** Room kept above the picture (an iPad's tool row floats there), in CSS pixels. */
  insetTop?: number;
  /** The diagram's background (the paper under its blocks and ink); none keeps the picture's own snap dots. */
  paper?: DrawingBackground;
  /** The zoom once a pinch settles (1 is the screen's width), for the zoom badge. */
  onZoom?: (zoom: number) => void;
  /** Asks for 100% again (the zoom badge's tap), numbered so the same ask twice runs twice. */
  resetZoom?: number;
  dom?: DOMProps;
};

/** Room around the picture, in CSS pixels. */
const MARGIN = 16;

export default function DiagramCanvas({ svg, ink, mode, eraseMode = 'stroke', eraserSize = 'medium', pencilOnly, penSeen, paper = 'none', command, onInk, onInkState, onInkBusy, onInkMode, onUnreadable, insetTop = 0, onZoom, resetZoom = 0 }: DiagramCanvasProps) {
  const picture = useMemo(() => readPicture(svg), [svg]);
  const cleared = useMemo(() => clearedBackdrop(svg), [svg]);
  const latest = useRef({ onUnreadable });
  useLayoutEffect(() => {
    latest.current = { onUnreadable };
  });
  useEffect(() => {
    if (!picture) latest.current.onUnreadable?.();
  }, [picture]);

  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!scroller) return;
    const measure = () => setWidth(scroller.clientWidth - MARGIN * 2);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scroller]);

  // Two fingers pinch and pan while a pen writes; the picture, its paper and the ink are laid out again at the zoom,
  // so they stay crisp (the diagram's size is its scale, not a stretch).
  const [zoomBox, setZoomBox] = useState<HTMLDivElement | null>(null);
  const { zoom, reset } = usePinchZoom({ scroller, content: zoomBox, enabled: !fingersDrawIn(mode, pencilOnly, penSeen), onZoom });
  const resetSeen = useRef(resetZoom);
  useEffect(() => {
    if (resetZoom === resetSeen.current) return;
    resetSeen.current = resetZoom;
    reset();
  }, [resetZoom, reset]);

  // A background: the picture's own backdrop and dots go, and the paper is drawn under it at the screen's scale.
  const papered = paper === 'none' ? null : cleared;
  if (!picture) return <div style={page} />;
  const scale = fitScale(picture, width) * zoom;
  const paperBox = papered ? { backgroundColor: papered.colour, ...(paperStyle(paper, { theme: 'dark', zoom: scale, x: -picture.x * scale, y: -picture.y * scale }) ?? {}) } : null;
  const body = (
    <div ref={setScroller} style={page} data-diagram-canvas="">
      <div ref={setZoomBox} style={{ width: picture.w * scale, height: picture.h * scale, margin: MARGIN, marginTop: MARGIN + insetTop, position: 'relative', ...paperBox }} data-paper={papered ? paper : undefined}>
        <div style={{ position: 'absolute', left: 0, top: 0, width: picture.w, height: picture.h, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
          {/* The hub's own SVG (its labels escaped there), shown as markup so the ink can sit in its coordinates. */}
          <div aria-hidden style={{ width: picture.w, height: picture.h }} dangerouslySetInnerHTML={{ __html: papered ? papered.svg : svg }} />
          {ink && scroller ? <DiagramInk frameId={ink.frameId} elements={ink.elements} eraseMode={eraseMode} eraserSize={eraserSize} mode={mode as InkMode} pencilOnly={pencilOnly} penSeen={penSeen} picture={picture} scale={scale} scroller={scroller} command={command} onInk={onInk} onInkState={onInkState} onInkBusy={onInkBusy} /> : null}
        </div>
      </div>
    </div>
  );
  if (!ink) return body;
  return (
    <InkLayer.Root mode={mode as InkMode} onModeChange={(next) => onInkMode?.(next as InkModeName)} shortcuts={false}>
      {body}
    </InkLayer.Root>
  );
}

// In its web view the canvas is the whole view; in the web preview (no web view) it fills the screen's box instead.
// One finger scrolls both ways once zoomed in; the browser's own pinch stays off, as the diagram zooms itself.
const page: CSSProperties = { position: IS_DOM ? 'fixed' : 'absolute', inset: 0, overflow: 'auto', background: colors.bg, WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y' };

function DiagramInk({
  frameId,
  elements: given,
  eraseMode,
  eraserSize,
  mode,
  pencilOnly,
  penSeen,
  picture,
  scale,
  scroller,
  command,
  onInk,
  onInkState,
  onInkBusy,
}: {
  frameId: string;
  elements: InkElementJson[];
  eraseMode: InkEraserMode;
  eraserSize: InkEraserSize;
  mode: InkMode;
  pencilOnly?: boolean;
  penSeen?: boolean;
  picture: Picture;
  scale: number;
  scroller: HTMLDivElement;
  command: DiagramCanvasProps['command'];
  onInk?: DiagramCanvasProps['onInk'];
  onInkState?: DiagramCanvasProps['onInkState'];
  onInkBusy?: DiagramCanvasProps['onInkBusy'];
}) {
  const ink = useInk();
  useInkGuard({ mode, pencilOnly, penSeen, eraserSize });
  const busy = useInkBusy();
  const lost = useLostInk(frameId);
  const { setEraseMode } = ink;
  useEffect(() => {
    setEraseMode(eraseMode);
  }, [eraseMode, setEraseMode]);
  const latest = useRef({ onInk, onInkState, onInkBusy });
  useLayoutEffect(() => {
    latest.current = { onInk, onInkState, onInkBusy };
  });
  const elements = given as unknown as readonly InkElement[];

  // The whole picture scrolls; a pen (or a finger in Draw) writes on it.
  useInkSurface(scroller, { className: 'diagram-ink-surface', onTap: defaultInkTap });

  // The ink's colours and controls follow the app's dark theme, as the page's do.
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

  // The native tool row's commands, each once.
  const done = useRef(0);
  const lostRef = useRef(lost);
  useLayoutEffect(() => {
    lostRef.current = lost;
  });
  const elementsRef = useRef(elements);
  useLayoutEffect(() => {
    elementsRef.current = elements;
  });
  const { setTool, toggleTool, setFingerDraws, setStyle, restyleSelection, undo, redo, deleteSelection, releaseLost, deleteElements, drop, reset } = ink;
  useEffect(() => {
    if (!command || command.seq <= done.current) return;
    done.current = command.seq;
    const next = command.command;
    if (next.type === 'tool') setTool(next.tool);
    else if (next.type === 'toggleTool') toggleTool();
    else if (next.type === 'fingerDraws') setFingerDraws(next.on);
    else if (next.type === 'style') {
      setStyle(next.tool, { ...(next.color ? { color: next.color } : {}), ...(next.width ? { width: next.width } : {}) });
      if (next.restyleSelection) restyleSelection({ ...(next.color ? { strokeColor: next.color } : {}), ...(next.width ? { strokeWidth: next.width } : {}) }, next.tool);
    } else if (next.type === 'undo') undo();
    else if (next.type === 'redo') redo();
    else if (next.type === 'deleteSelection') deleteSelection();
    else if (next.type === 'showLost') releaseLost(frameId);
    else if (next.type === 'deleteLost') deleteElements(frameId, lostRef.current.map((element) => element.id));
    else if (next.type === 'drop') drop(frameId, next.ids);
    else if (next.type === 'reset') reset(frameId, elementsRef.current);
  }, [command, frameId, setTool, toggleTool, setFingerDraws, setStyle, restyleSelection, undo, redo, deleteSelection, releaseLost, deleteElements, drop, reset]);

  // What native draws: the tool row, Undo and Redo, and "N marks lost their place".
  const state = useMemo<PageInkState>(
    () => ({ mode: ink.mode, tool: ink.tool, drawingTool: ink.drawingTool, previousTool: ink.previousTool, heldTool: ink.heldTool, eraserModes: ERASER_MODES, fingerDraws: ink.fingerDraws, styles: ink.styles, penSeen: ink.penSeen, canUndo: ink.canUndo, canRedo: ink.canRedo, selection: ink.selection ? ink.selection.ids.length : 0, lost: lost.length }),
    [ink.mode, ink.tool, ink.drawingTool, ink.previousTool, ink.heldTool, ink.fingerDraws, ink.styles, ink.penSeen, ink.canUndo, ink.canRedo, ink.selection, lost.length],
  );
  const sent = useRef('');
  useEffect(() => {
    const key = JSON.stringify(state);
    if (key === sent.current) return;
    sent.current = key;
    latest.current.onInkState?.(state);
  }, [state]);
  useEffect(() => {
    latest.current.onInkBusy?.(busy);
  }, [busy]);
  useEffect(() => () => latest.current.onInkBusy?.(false), []);

  // Blocks and text boxes ink hangs on, from the picture (diagram coordinates).
  const targets = picture.boxes;
  const byId = useMemo(() => new Map(targets.map((box) => [box.id, box])), [targets]);
  const anchorFor = useCallback(
    ({ bounds, shape }: InkStrokeShape): InkAnchor | null => {
      const node = blockUnder(bounds, shape, targets);
      return node ? { kind: 'node', id: node.id, w: node.w, h: node.h } : null;
    },
    [targets],
  );
  const frameFor = useCallback(
    (anchor: InkAnchor): AnchorFrame | null => {
      const node = anchor.kind === 'node' ? byId.get(anchor.id) : undefined;
      return node ? { x: node.x, y: node.y, w: node.w, h: node.h } : null;
    },
    [byId],
  );
  // A new picture (the diagram changed on the web) or a new width places the ink again.
  const layoutKey = useMemo(() => ({ targets, scale }), [targets, scale]);
  const area = useCallback(() => scroller, [scroller]);
  const onChange = useCallback((changed: InkElement[], meta: { input: 'pen' | 'pointer' }) => {
    latest.current.onInk?.(changed as unknown as InkElementJson[], meta.input);
  }, []);

  return (
    // The frame's origin is the diagram's (0, 0): the picture's top left is its view box's corner.
    <div style={{ position: 'absolute', left: -picture.x, top: -picture.y }}>
      <InkLayer.Frame id={frameId} elements={elements} onChange={ink.mode === 'off' ? undefined : onChange} anchorFor={anchorFor} frameFor={frameFor} layoutKey={layoutKey} area={area} className="diagram-ink-frame" />
    </div>
  );
}
