'use dom';

// Excalidraw reads its globals when its module is first evaluated: this import comes first.
import './excalidraw-globals';
import '@excalidraw/excalidraw/dist/prod/index.css';
import './whiteboard.css';

import { CaptureUpdateAction, convertToExcalidrawElements, Excalidraw, exportToBlob, MainMenu, newElementWith, restoreElements } from '@excalidraw/excalidraw';
import type { ExcalidrawElement, ExcalidrawTextElement, FileId, OrderedExcalidrawElement } from '@excalidraw/excalidraw/element/types';
import type { AppState, BinaryFileData, ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import { IS_DOM, useDOMImperativeHandle, type DOMImperativeFactory, type DOMProps } from 'expo/dom';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type Ref } from 'react';

import { orderElements, type StoredElement } from '@/api/hub/drawing-merge';
import type { DrawnPart, LivePointer } from '@/api/hub/whiteboard-live';
import { colors } from '@/theme/tokens';
import { randomId, randomInteger } from '@/vendor/drawing';
import { paperStyle } from '@/vendor/draw/paper';
import type { DrawingBackground } from '@/vendor/shared/drawing-backgrounds';
import { PIXEL_ERASER, PIXEL_ERASER_RADIUS, PixelErasure, type Point, type SceneElement } from '@/vendor/whiteboard/pixel-eraser';

import { changedHere, isBusy, mergeRemote, missingPictures, settleHeld, SETTLE_MS } from './canvas-merge';
import { attachPalmGuard } from '../ink-host/pen-input';
import { EraserChoice, type EraserKind } from './eraser-choice';
import { pictureFrame } from './picture-frame';
import {
  applyLiveUpdate,
  cursorTransform,
  inkTransform,
  labelInk,
  mayReportPointer,
  NO_LIVE,
  sameStroke,
  strokeReport,
  strokeSvgPath,
  type CanvasCursor,
  type CanvasStroke,
  type LiveUpdate,
  type LiveViewport,
} from './live-ink';

/**
 * The whiteboard canvas: Excalidraw 0.18.1 in an Expo DOM component (a web view on iPhone, iPad and
 * Android; plain DOM in the web preview), the phone's copy of the web's adapter (ensemblework/ensemble,
 * apps/hub-web/components/whiteboard/excalidraw-canvas.tsx). It shows what native gives it and hands back
 * what the person changed; native owns the board's sync, its outbox and catching up (src/api/hub/drawing-sync.ts).
 * Fonts come from the app's own copy (public/excalidraw-assets), never the network.
 */

/** What the person may do on a phone, where Excalidraw's own tools are hidden. */
export type PhoneTool = 'look' | 'draw' | 'erase';

export type WhiteboardCanvasHandle = {
  /** The sync's copies: they replace the canvas's by id as given, never undoable (see `mergeRemote`). */
  applyRemote(elements: StoredElement[]): void;
  /** Replaces the whole scene: the page was read again. */
  reset(elements: StoredElement[]): void;
  /** Takes elements off the canvas that can never be saved. */
  remove(ids: string[]): void;
  /** Hands what changed to `onSettle` now, then answers `onSettled(ack)` (leaving the board, archiving it, the app going to the background). */
  settle(ack?: number): void;
  /** Makes the list picture; it arrives through `onThumbnail` with this seq. */
  thumbnail(seq: number): void;
  undo(): void;
  redo(): void;
  /**
   * A picture native has stored on the board (`PUT /api/whiteboards/:id/files/:fileId`): placed in the middle of the
   * view, at most 60% of it and never larger than itself, selected, and saved as any change is (Undo takes it back).
   */
  placePicture(picture: PlacedPicture): void;
  /** Other people's strokes in progress and cursors, drawn over the board (never part of the scene): what changed since the last update. */
  live(update: LiveUpdate): void;
};

export type PlacedPicture = { fileId: string; dataURL: string; mimeType: string; width: number; height: number };

export type WhiteboardCanvasProps = {
  /** Change it to show another scene: `elements` is read only when the key changes (each update re-sends every prop). */
  sceneKey: string;
  elements?: StoredElement[];
  /** The shared background colour, or null for white. */
  background: string | null;
  /** Look only: an archived board, or saving stopped. */
  readOnly: boolean;
  /** A phone: Excalidraw's own tools are hidden, and `tool` says what a finger does. */
  phone: boolean;
  tool: PhoneTool;
  /** A pen was used on this device before: start with the pen tool and Excalidraw's pen mode. */
  penFirst: boolean;
  /** The board's background pattern: drawn under the canvas (`BoardPaper`), which is then clear. */
  paper?: DrawingBackground;
  /**
   * The eraser this device uses (the web's two, remembered natively): Excalidraw's own, which removes whole objects,
   * or the pixel eraser, which rubs out pen strokes only where it passes. A phone's Erase takes it; elsewhere
   * Excalidraw's eraser button does, and the chooser beside it changes it (`onEraser`).
   */
  eraser?: EraserKind;
  onEraser?: (kind: EraserKind) => void | Promise<void>;
  /**
   * Pencil only, this device's choice (on by default): once a pen was used here, a finger moves the board and only the
   * pen draws (Excalidraw's pen mode). Not on a phone, where the tool row says what a finger does.
   */
  pencilOnly?: boolean;
  /** Excalidraw's own pen mode switch was used: this device's Pencil only follows it. */
  onPencilOnly?: (on: boolean) => void | Promise<void>;
  /** The scene shown for this key; called again after the web view was reloaded (native sends what it has). */
  onReady?: (sceneKey: string) => void | Promise<void>;
  /** Elements the person changed since the last settle, and what they drew with. */
  onSettle?: (elements: StoredElement[], input: 'pen' | 'pointer') => void | Promise<void>;
  /** The person picked a background colour. */
  onBackground?: (color: string) => void | Promise<void>;
  /** The first pen stroke on this device. */
  onPen?: () => void | Promise<void>;
  /** A picture was placed that the board has not stored: it is taken off and the person told why. */
  onPictureRefused?: () => void | Promise<void>;
  /** The list picture as base64 JPEG, or null for an empty board. */
  onThumbnail?: (seq: number, data: string | null) => void | Promise<void>;
  /** A picture on the board, as a data URI: native fetches it with the signed-in key. */
  loadPicture?: (fileId: string) => Promise<string>;
  /** `settle(ack)` is done: every change it found went to `onSettle` before this. */
  onSettled?: (ack: number) => void | Promise<void>;
  /** A link was opened (an element's link, a link in Excalidraw's dialogs): native opens it; the web view never navigates. */
  onOpenLink?: (url: string) => void | Promise<void>;
  /** Another screen is on the board and this person holds a place: their pointer and stroke in progress are reported. */
  shareLive?: boolean;
  /** This person's pointer, in scene units (at most every `POINTER_REPORT_MS`). */
  onPointer?: (pointer: LivePointer) => void | Promise<void>;
  /** The freehand stroke being drawn as it grows: the points since the last report (at most every `DRAWING_REPORT_MS`), then null when the pen lifts. */
  onDrawing?: (part: DrawnPart | null) => void | Promise<void>;
  ref?: Ref<WhiteboardCanvasHandle>;
  dom?: DOMProps;
};

const asElements = (elements: readonly StoredElement[]) => elements as unknown as readonly ExcalidrawElement[];
const asStored = (elements: readonly ExcalidrawElement[]) => elements as unknown as StoredElement[];

function liveOnly(elements: readonly StoredElement[]): StoredElement[] {
  return elements.filter((element) => !element.isDeleted);
}

/**
 * Liberation Sans (fontFamily 9) is a server-side export font and is not shipped (scripts/excalidraw-assets.mjs):
 * text with it shows in Helvetica (2, a local font), so nothing asks for it. Display only.
 */
const SERVER_SIDE_FONT = 9;
const LOCAL_FONT = 2;
function withLocalFonts(elements: readonly StoredElement[]): StoredElement[] {
  return elements.map((element) => (element.type === 'text' && element.fontFamily === SERVER_SIDE_FONT ? { ...element, fontFamily: LOCAL_FONT } : element));
}

/** Copies from elsewhere restored as given: in z-order first (restoring re-indexes what it sees out of order). */
function restoreAsGiven(elements: readonly StoredElement[]): ExcalidrawElement[] {
  return restoreElements(asElements(withLocalFonts(orderElements(elements))) as never, null) as ExcalidrawElement[];
}

/**
 * Text sized on this screen with the fonts it has now: a stored size measured elsewhere (or before a font
 * loaded) can cut a text off. Display only: versions stay, so nothing is written back.
 */
function measured(elements: readonly ExcalidrawElement[], only?: ReadonlySet<string>, skip?: ReadonlySet<string>): readonly ExcalidrawElement[] {
  const texts = elements.filter((element): element is ExcalidrawTextElement => element.type === 'text' && !element.isDeleted && (!only || only.has(element.id)) && !skip?.has(element.id));
  if (!texts.length) return elements;
  const byId = new Map(elements.map((element) => [element.id, element]));
  const subset = new Map<string, ExcalidrawElement>();
  for (const text of texts) {
    subset.set(text.id, { ...text, text: text.originalText || text.text });
    const container = text.containerId ? byId.get(text.containerId) : undefined;
    if (container) subset.set(container.id, container);
  }
  const fresh = new Map(restoreElements([...subset.values()] as never, null, { repairBindings: true, refreshDimensions: true }).map((element) => [element.id, element]));
  const ids = new Set(texts.map((text) => text.id));
  let changed = false;
  const next = elements.map((element) => {
    if (!ids.has(element.id)) return element;
    const text = element as ExcalidrawTextElement;
    const copy = fresh.get(text.id) as ExcalidrawTextElement | undefined;
    if (!copy || (copy.x === text.x && copy.y === text.y && copy.width === text.width && copy.height === text.height && copy.text === text.text)) return element;
    changed = true;
    return { ...text, x: copy.x, y: copy.y, width: copy.width, height: copy.height, text: copy.text };
  });
  return changed ? next : elements;
}

/** Elements the person is changing this moment. */
function inHand(state: AppState): Set<string> {
  const ids = new Set<string>();
  for (const element of [state.newElement, state.multiElement, state.editingTextElement]) if (element) ids.add(element.id);
  if (state.selectedElementsAreBeingDragged || state.isResizing || state.isRotating) for (const id of Object.keys(state.selectedElementIds)) ids.add(id);
  return ids;
}

/**
 * The canvas menu: no saving to a file, no export or loading a scene (Ensemble is the store), no clearing the
 * board, the app's theme. The background colour stays: it is shared with everyone on the board.
 */
const CANVAS_ACTIONS = {
  changeViewBackgroundColor: true,
  clearCanvas: false,
  export: false,
  loadScene: false,
  saveAsImage: false,
  saveToActiveFile: false,
  toggleTheme: null,
} as const;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(reader.error ?? new Error('The picture could not be read.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * How often the canvas reports this person's pointer and stroke while they are shared: twice as often as they go
 * out (native sends at most every 80 ms and 100 ms, whiteboard-live.ts), so a frame never waits long for news.
 */
const POINTER_REPORT_MS = 40;
const DRAWING_REPORT_MS = 50;

/** The canvas's scroll and zoom, for the live layer: updated on every scroll without re-rendering the canvas. */
function viewportStore() {
  let view: LiveViewport = { scrollX: 0, scrollY: 0, zoom: 1 };
  const listeners = new Set<() => void>();
  return {
    get: () => view,
    set(next: LiveViewport) {
      if (next.scrollX === view.scrollX && next.scrollY === view.scrollY && next.zoom === view.zoom) return;
      view = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
type ViewportStore = ReturnType<typeof viewportStore>;

/** The canvas's own colour: clear while a pattern shows (the board's colour is drawn under it with the pattern). */
const canvasColour = (colour: string | null | undefined, papered: boolean) => (papered ? 'transparent' : (colour ?? '#ffffff'));

/**
 * A board's background pattern (the web's `board-paper.tsx`) under Excalidraw's canvas, which is clear while it
 * shows: the board's colour (under the dark theme's filter, as Excalidraw draws it on its canvas) and the pattern in
 * the dark theme's line colour, placed by the scene's scroll and zoom so the paper moves with the drawing. Only this
 * layer renders as the board pans.
 */
function BoardPaper({ kind, colour, view }: { kind: DrawingBackground; colour: string; view: ViewportStore }) {
  const { scrollX, scrollY, zoom } = useSyncExternalStore(view.subscribe, view.get, view.get);
  const style = paperStyle(kind, { theme: 'dark', zoom, x: scrollX * zoom, y: scrollY * zoom });
  return (
    <div className="wb-paper" data-paper={kind} aria-hidden="true">
      <div className="wb-paper-colour" style={{ backgroundColor: colour }} />
      {style ? <div className="wb-paper-pattern" style={style} /> : null}
    </div>
  );
}

/** One stroke in progress: its outline is worked out again only when a frame brings it new points. */
const LiveStrokeInk = memo(
  function LiveStrokeInk({ element }: { element: CanvasStroke['element'] }) {
    return (
      <path
        d={strokeSvgPath(element)}
        transform={`translate(${element.x} ${element.y})`}
        fill={element.strokeColor}
        fillOpacity={element.opacity < 100 ? element.opacity / 100 : undefined}
      />
    );
  },
  (before, after) => sameStroke(before.element, after.element),
);

/**
 * Other people's strokes in progress and cursors, over the canvas (the web's `LiveLayer`). Strokes are drawn with
 * Excalidraw's own freehand outline (live-ink.ts), so a stroke looks the same before and after it lands.
 */
const LiveLayer = memo(function LiveLayer({ strokes, cursors, view }: { strokes: readonly CanvasStroke[]; cursors: readonly CanvasCursor[]; view: ViewportStore }) {
  const viewport = useSyncExternalStore(view.subscribe, view.get, view.get);
  if (!strokes.length && !cursors.length) return null;
  return (
    <div className="wb-live" aria-hidden="true">
      {strokes.length ? (
        <div className="wb-live-ink" style={{ transform: inkTransform(viewport) }}>
          <svg focusable="false">
            {strokes.map((stroke) => (
              <LiveStrokeInk key={stroke.key} element={stroke.element} />
            ))}
          </svg>
        </div>
      ) : null}
      {cursors.map((cursor) => (
        <div
          key={cursor.key}
          className="wb-cursor"
          data-down={cursor.down || undefined}
          style={{ transform: cursorTransform(cursor, viewport), ['--wb-cursor' as string]: cursor.color, ['--wb-cursor-ink' as string]: labelInk(cursor.color) } as CSSProperties}>
          <svg viewBox="0 0 16 16" width="16" height="16" focusable="false">
            <path d="M1.5 1.5v11.2l3.1-2.9 2.3 5.2 2.3-1-2.3-5.1 4.4-.3z" />
          </svg>
          <span className="wb-cursor-name">{cursor.name}</span>
        </div>
      ))}
    </div>
  );
});

/** The freehand stroke in Excalidraw's hands, as native sends it out. */
function drawnStroke(element: unknown): Omit<DrawnPart, 'from'> | null {
  const stroke = element as { id: string; type: string; isDeleted?: boolean; x: number; y: number; points: [number, number][]; pressures?: number[]; simulatePressure?: boolean; strokeColor?: string; strokeWidth?: number; opacity?: number } | null;
  if (!stroke || stroke.type !== 'freedraw' || stroke.isDeleted) return null;
  return {
    id: stroke.id,
    x: stroke.x,
    y: stroke.y,
    points: stroke.points,
    pressures: stroke.pressures,
    simulatePressure: stroke.simulatePressure ?? true,
    strokeColor: stroke.strokeColor ?? '#1e1e1e',
    strokeWidth: stroke.strokeWidth ?? 2,
    opacity: stroke.opacity ?? 100,
  };
}

/** Pictures fetched at once: each comes through the bridge as base64, so a board full of them loads a few at a time. */
const PICTURES_AT_ONCE = 3;

const PIECES = { newId: randomId, randomInteger, now: () => Date.now() };

/** One pixel eraser gesture: the cut so far, where it last was, and the scene waiting for the next frame. */
type Rubbing = {
  erasure: PixelErasure;
  pointerId: number;
  last: Point;
  /** The scene with the cuts not yet drawn, so a second move in the same frame cuts the pieces of the first. */
  working: readonly SceneElement[] | null;
  frame: number;
  stop: () => void;
};

/** The tool in hand, as the chooser needs it. */
type Tool = { type: string; customType: string | null };
const sameTool = (a: Tool, b: { type: string; customType?: string | null }) => a.type === b.type && a.customType === (b.customType ?? null);

/** Undo and redo as Excalidraw's own shortcuts, sent to its frame (its API has no undo). */
function pressShortcut(frame: HTMLElement | null, key: 'z', shift: boolean) {
  const target = frame?.querySelector<HTMLElement>('.excalidraw') ?? frame;
  target?.dispatchEvent(new KeyboardEvent('keydown', { key, code: 'KeyZ', ctrlKey: true, metaKey: true, shiftKey: shift, bubbles: true, cancelable: true }));
}

export default function WhiteboardCanvas(props: WhiteboardCanvasProps) {
  const { sceneKey, elements, background, readOnly, phone, tool, penFirst, eraser = 'object', pencilOnly = true, ref } = props;
  const paper = props.paper ?? 'none';
  // Read by the change handler: with a pattern the canvas stays clear, whatever colour the menu gives it.
  const papered = useRef(paper !== 'none');
  useLayoutEffect(() => {
    papered.current = paper !== 'none';
  }, [paper]);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  // The frame as state too, for the eraser chooser to measure against (refs are not read while rendering).
  const [frameNode, setFrameNode] = useState<HTMLDivElement | null>(null);
  const holdFrame = useCallback((node: HTMLDivElement | null) => {
    frame.current = node;
    setFrameNode(node);
  }, []);
  const callbacks = useRef(props);
  useLayoutEffect(() => {
    callbacks.current = props;
  });

  // The scene shown: a new key counts only when its elements come with it. After the web view was reloaded,
  // Expo sends the current props, which leave the elements out: keep the first props' scene.
  const [shown, setShown] = useState({ key: sceneKey, elements: elements ?? [] });
  if (sceneKey !== shown.key && elements !== undefined) setShown({ key: sceneKey, elements });

  /**
   * Each element's version as the canvas last handed it to the sync or took it from there (`changedHere`),
   * for the scene shown: started from that scene's elements the first time it is asked for.
   */
  const handedFor = useRef<{ key: string; versions: Map<string, number> } | null>(null);
  /** Copies from elsewhere held back while the canvas's copy was in hand or unsent. */
  const held = useRef(new Map<string, ExcalidrawElement>());
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pictures = useRef(new Set<string>());
  const asked = useRef(new Set<string>());
  /** Pictures waiting to be fetched, and how many are on their way. */
  const pictureQueue = useRef<string[]>([]);
  const fetching = useRef(0);
  const penReported = useRef(false);
  /** A phone's pen was passed on from the pointer itself (Excalidraw's own `penDetected` still reports it too). */
  const penNoted = useRef(false);
  const lastInput = useRef<'pen' | 'pointer'>('pointer');
  const lastBackground = useRef(background);
  /** The scene the canvas was fitted to: each scene opens zoomed out to show all of it, never past 100%. */
  const fitted = useRef<string | null>(null);
  /** Other people on the board, from native (`showLive`), and the scroll and zoom their layer follows. */
  const [live, setLive] = useState(NO_LIVE);
  const [view] = useState(viewportStore);
  /** The tool in hand, for the eraser chooser. */
  const [inHandTool, setInHandTool] = useState<Tool>({ type: 'selection', customType: null });
  /** The pixel eraser's gesture while one runs: scene changes wait for its end to be settled and sent. */
  const rubbing = useRef<Rubbing | null>(null);
  /**
   * A pixel eraser gesture just ended: Excalidraw puts a custom tool down after each press unless the tool is locked,
   * so the change to the selection tool that follows within the same frame picks the pixel eraser up again.
   */
  const keepPixelEraser = useRef(false);
  /** The eraser this device uses, as chosen here at once (native's prop follows). */
  const eraserKind = useRef<EraserKind>(eraser);
  useEffect(() => {
    eraserKind.current = eraser;
  }, [eraser]);
  /** The circle under a pen or finger while either eraser runs (they have no pointer on screen). */
  const rubDot = useRef<HTMLDivElement>(null);
  /** Pen mode as last set or seen, so Excalidraw's own switch is told apart from this device's choice. */
  const penModeSeen = useRef<boolean | null>(null);

  const initialData = useMemo(() => {
    const scene = measured(restoreAsGiven(liveOnly(shown.elements)));
    const drawing = penFirst || (phone && tool !== 'look');
    return {
      key: shown.key,
      elements: scene,
      appState: {
        viewBackgroundColor: canvasColour(background, paper !== 'none'),
        theme: 'dark' as const,
        ...(drawing && !readOnly
          ? { penMode: penFirst && pencilOnly, penDetected: penFirst, activeTool: { type: tool === 'erase' ? ('eraser' as const) : ('freedraw' as const), customType: null, locked: true, lastActiveTool: null, fromSelection: false } }
          : {}),
      },
    };
    // Read once per scene: later prop changes reach the canvas through the handle and the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  /** The versions handed to or taken from the sync, for the scene shown now. */
  const handed = () => {
    if (handedFor.current?.key !== initialData.key) {
      handedFor.current = { key: initialData.key, versions: new Map(initialData.elements.map((element) => [element.id, element.version])) };
      held.current.clear();
    }
    return handedFor.current.versions;
  };

  // In the web view the page is the canvas's: no margins, no overscroll, no text selection callouts.
  useEffect(() => {
    if (!IS_DOM) return;
    document.documentElement.style.background = colors.bg;
    document.body.style.background = colors.bg;
    document.body.style.margin = '0';
    document.body.style.overscrollBehavior = 'none';
  }, []);

  /** Pictures on the board the canvas does not hold: native fetches each once, PICTURES_AT_ONCE at a time. */
  const fetchPictures = (excalidraw: ExcalidrawImperativeAPI, scene: readonly StoredElement[]) => {
    if (!callbacks.current.loadPicture) return;
    const have = new Set([...Object.keys(excalidraw.getFiles()), ...asked.current]);
    for (const fileId of missingPictures(scene, have)) {
      asked.current.add(fileId);
      pictureQueue.current.push(fileId);
    }
    const next = () => {
      const load = callbacks.current.loadPicture;
      while (load && fetching.current < PICTURES_AT_ONCE && pictureQueue.current.length) {
        const fileId = pictureQueue.current.shift()!;
        fetching.current += 1;
        void load(fileId)
          .then(
            (dataURL) => {
              pictures.current.add(fileId);
              const mimeType = /^data:([^;,]+)/.exec(dataURL)?.[1] ?? 'image/png';
              excalidraw.addFiles([{ id: fileId as FileId, mimeType: mimeType as BinaryFileData['mimeType'], dataURL: dataURL as BinaryFileData['dataURL'], created: Date.now() }]);
            },
            () => asked.current.delete(fileId),
          )
          .finally(() => {
            fetching.current -= 1;
            next();
          });
      }
    };
    next();
  };

  const settle = (excalidraw: ExcalidrawImperativeAPI) => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = null;
    // A pixel eraser gesture writes its cuts once, when it ends.
    if (rubbing.current) return;
    let scene = excalidraw.getSceneElementsIncludingDeleted();
    const { take, lift } = settleHeld(scene, inHand(excalidraw.getAppState()), handed(), held.current);
    if (take.size) {
      excalidraw.updateScene({ elements: measured(scene.map((element) => take.get(element.id) ?? element), new Set(take.keys())) as ExcalidrawElement[], captureUpdate: CaptureUpdateAction.NEVER });
      scene = excalidraw.getSceneElementsIncludingDeleted();
    }
    // Pictures are placed on the web for now: one the board has not stored is taken off before it is saved.
    const unstored = scene.filter((element) => element.type === 'image' && !element.isDeleted && !pictures.current.has(String((element as { fileId?: unknown }).fileId)) && changedHere(handed(), element));
    if (unstored.length) {
      const gone = new Set(unstored.map((element) => element.id));
      excalidraw.updateScene({ elements: scene.filter((element) => !gone.has(element.id)), captureUpdate: CaptureUpdateAction.NEVER });
      scene = excalidraw.getSceneElementsIncludingDeleted();
      void callbacks.current.onPictureRefused?.();
    }
    const serverFont = (element: ExcalidrawElement) => element.type === 'text' && !element.isDeleted && (element as { fontFamily?: number }).fontFamily === SERVER_SIDE_FONT;
    if (lift.size || scene.some(serverFont)) {
      excalidraw.updateScene({
        elements: scene.map((element) => {
          const above = lift.get(element.id);
          const local = serverFont(element);
          if (above === undefined && !local) return element;
          const base = above === undefined ? element : ({ ...element, version: above } as ExcalidrawElement);
          return newElementWith(base as never, (local ? { fontFamily: LOCAL_FONT } : {}) as never, above !== undefined);
        }),
        captureUpdate: CaptureUpdateAction.EVENTUALLY,
      });
      scene = excalidraw.getSceneElementsIncludingDeleted();
    }
    const changed = scene.filter((element) => changedHere(handed(), element));
    if (!changed.length) return;
    for (const element of changed) handed().set(element.id, element.version);
    void callbacks.current.onSettle?.(asStored(changed), lastInput.current);
  };

  useDOMImperativeHandle(
    ref as Ref<DOMImperativeFactory>,
    () =>
      ({
        placePicture(picture: PlacedPicture) {
          if (!api || readOnly) return;
          // Stored already: the settle never takes it off, and nothing fetches it again.
          pictures.current.add(picture.fileId);
          asked.current.add(picture.fileId);
          api.addFiles([{ id: picture.fileId as FileId, mimeType: picture.mimeType as BinaryFileData['mimeType'], dataURL: picture.dataURL as BinaryFileData['dataURL'], created: Date.now() }]);
          const state = api.getAppState();
          const scene = api.getSceneElements();
          const frame = pictureFrame({ scrollX: state.scrollX, scrollY: state.scrollY, zoom: state.zoom.value, width: state.width, height: state.height }, picture, scene);
          const [element] = convertToExcalidrawElements([{ type: 'image', ...frame, fileId: picture.fileId as FileId, status: 'saved' }]);
          if (!element) return;
          api.updateScene({
            elements: [...api.getSceneElementsIncludingDeleted(), element],
            appState: { selectedElementIds: { [element.id]: true } },
            captureUpdate: CaptureUpdateAction.IMMEDIATELY,
          });
        },
        applyRemote(copies: StoredElement[]) {
          if (!api || !copies.length) return;
          const busy = inHand(api.getAppState());
          const merged = mergeRemote(api.getSceneElementsIncludingDeleted(), restoreAsGiven(copies), busy, handed(), held.current);
          const texts = new Set(copies.filter((element) => element.type === 'text').map((element) => element.id));
          const sized = texts.size ? measured(merged, texts, busy) : merged;
          api.updateScene({ elements: orderElements(asStored(sized)) as unknown as ExcalidrawElement[], captureUpdate: CaptureUpdateAction.NEVER });
          for (const element of copies) if (element.type === 'image' && typeof element.fileId === 'string') pictures.current.add(element.fileId);
          fetchPictures(api, copies);
        },
        reset(scene: StoredElement[]) {
          if (!api) return;
          const next = measured(restoreAsGiven(scene));
          held.current.clear();
          handedFor.current = { key: initialData.key, versions: new Map(next.map((element) => [element.id, element.version])) };
          api.updateScene({ elements: next as ExcalidrawElement[], captureUpdate: CaptureUpdateAction.NEVER });
          fetchPictures(api, scene);
        },
        remove(ids: string[]) {
          if (!api) return;
          const gone = new Set(ids);
          for (const id of ids) {
            handed().delete(id);
            held.current.delete(id);
          }
          api.updateScene({ elements: api.getSceneElementsIncludingDeleted().filter((element) => !gone.has(element.id)), captureUpdate: CaptureUpdateAction.NEVER });
        },
        settle(ack?: number) {
          if (api) settle(api);
          // Sent after any onSettle above, so native knows the change has reached it.
          if (ack !== undefined) void callbacks.current.onSettled?.(ack);
        },
        thumbnail(seq: number) {
          if (!api) return;
          const scene = api.getSceneElements();
          if (!scene.length) {
            void callbacks.current.onThumbnail?.(seq, null);
            return;
          }
          const appState = { ...api.getAppState(), exportBackground: true, exportWithDarkMode: false, viewBackgroundColor: lastBackground.current ?? '#ffffff' };
          // JPEG: iPad Safari and iOS web views cannot encode WebP.
          void exportToBlob({ elements: scene, appState, files: api.getFiles(), mimeType: 'image/jpeg', quality: 0.82, maxWidthOrHeight: 480, exportPadding: 24 })
            .then((blob: Blob) => (blob.type === 'image/jpeg' ? blobToBase64(blob) : null))
            .then((data: string | null) => callbacks.current.onThumbnail?.(seq, data))
            .catch(() => undefined);
        },
        // Excalidraw applies the step in its key handler; the change is handed over at once, not after the idle wait.
        undo() {
          pressShortcut(frame.current, 'z', false);
          if (api) setTimeout(() => settle(api), 0);
        },
        redo() {
          pressShortcut(frame.current, 'z', true);
          if (api) setTimeout(() => settle(api), 0);
        },
        live(update: LiveUpdate) {
          setLive((shown) => applyLiveUpdate(shown, update));
        },
      }) satisfies WhiteboardCanvasHandle as unknown as DOMImperativeFactory,
    [api, readOnly],
  );

  // Ready once Excalidraw is up with this scene (and its handle with it): native sends what arrived meanwhile.
  useEffect(() => {
    if (api) void callbacks.current.onReady?.(initialData.key);
  }, [api, initialData.key]);

  // The scene's pictures, once the canvas is up.
  useEffect(() => {
    if (!api) return;
    for (const element of shown.elements) if (element.type === 'image' && typeof element.fileId === 'string') pictures.current.add(element.fileId);
    fetchPictures(api, shown.elements);
  }, [api, shown]);

  // Fonts load after the board opens: once one is in, texts are sized again (the same versions: nothing to save).
  useEffect(() => {
    if (!api || typeof document === 'undefined' || !document.fonts) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let open = true;
    const resize = () => {
      if (!open) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const scene = api.getSceneElementsIncludingDeleted();
        const sized = measured(scene, undefined, inHand(api.getAppState()));
        if (sized !== scene) api.updateScene({ elements: sized as ExcalidrawElement[], captureUpdate: CaptureUpdateAction.NEVER });
      }, 0);
    };
    document.fonts.addEventListener('loadingdone', resize);
    void document.fonts.ready.then(resize);
    return () => {
      open = false;
      clearTimeout(timer);
      document.fonts.removeEventListener('loadingdone', resize);
    };
  }, [api]);

  // The board's colour from native, and the canvas clear while a pattern shows (the colour is then the paper's).
  const applied = useRef<string | null>(null);
  useEffect(() => {
    lastBackground.current = background;
    const colour = canvasColour(background, paper !== 'none');
    if (!api || colour === applied.current) return;
    applied.current = colour;
    api.updateScene({ appState: { viewBackgroundColor: colour }, captureUpdate: CaptureUpdateAction.NEVER });
  }, [api, background, paper]);

  // A phone's tool: what a finger does, chosen natively (Excalidraw's own tools are hidden); Erase is this device's eraser.
  useEffect(() => {
    if (!api || !phone || readOnly || tool === 'look') return;
    if (tool === 'erase' && eraser === 'pixel') api.setActiveTool({ type: 'custom', customType: PIXEL_ERASER, locked: true });
    else api.setActiveTool({ type: tool === 'erase' ? 'eraser' : 'freedraw', locked: true });
  }, [api, phone, readOnly, tool, eraser]);

  // The pixel eraser (the web's pixel-eraser.ts, vendored), Excalidraw's custom tool `PIXEL_ERASER`: a press starts a
  // gesture that cuts pen strokes along the pointer's path. The cuts show at once (each frame's scene goes in without
  // an undo step); when the pointer lifts, the scene goes back to how it was and the whole cut goes in again as one
  // undo step, so Undo takes back the gesture, and the settle that follows sends it once through native's sync and
  // outbox: the strokes it cut, erased one version up, and the pieces left, new. As the web's excalidraw-canvas.tsx.
  useEffect(() => {
    if (!api || readOnly) return;
    const scene = () => api.getSceneElementsIncludingDeleted() as unknown as readonly SceneElement[];
    const put = (next: readonly SceneElement[], captureUpdate: (typeof CaptureUpdateAction)[keyof typeof CaptureUpdateAction]) =>
      api.updateScene({ elements: next as unknown as ExcalidrawElement[], captureUpdate });
    const toScene = (clientX: number, clientY: number): Point => {
      const state = api.getAppState();
      return { x: (clientX - state.offsetLeft) / state.zoom.value - state.scrollX, y: (clientY - state.offsetTop) / state.zoom.value - state.scrollY };
    };
    let box: DOMRect | null = null;
    const showDot = (event: PointerEvent | null) => {
      const dot = rubDot.current;
      if (!dot) return;
      if (!event || event.pointerType === 'mouse' || !box) {
        dot.style.display = 'none';
        return;
      }
      dot.style.display = 'block';
      dot.style.transform = `translate(${event.clientX - box.left}px, ${event.clientY - box.top}px)`;
    };
    const draw = () => {
      const run = rubbing.current;
      if (!run) return;
      run.frame = 0;
      if (!run.working) return;
      run.working = null;
      put(run.erasure.compose(scene()), CaptureUpdateAction.NEVER);
    };
    const rub = (run: Rubbing, to: Point) => {
      const base = run.working ?? scene();
      if (run.erasure.erase(base, run.last, to, PIXEL_ERASER_RADIUS / api.getAppState().zoom.value)) {
        run.working = run.erasure.compose(base);
        if (!run.frame) run.frame = requestAnimationFrame(draw);
      }
      run.last = to;
    };
    const finish = () => {
      const run = rubbing.current;
      if (!run) return;
      rubbing.current = null;
      run.stop();
      cancelAnimationFrame(run.frame);
      showDot(null);
      keepPixelEraser.current = true;
      requestAnimationFrame(() => (keepPixelEraser.current = false));
      if (!run.erasure.changed) return;
      put(run.erasure.revert(scene()), CaptureUpdateAction.NEVER);
      put(run.erasure.compose(scene()), CaptureUpdateAction.IMMEDIATELY);
      settle(api);
    };
    const offDown = api.onPointerDown((active, _state, event) => {
      if (active.type !== 'custom' || active.customType !== PIXEL_ERASER || rubbing.current) return;
      const pointerId = event.pointerId;
      const onMove = (move: PointerEvent) => {
        const run = rubbing.current;
        if (!run || move.pointerId !== pointerId) return;
        const moves = typeof move.getCoalescedEvents === 'function' ? move.getCoalescedEvents() : [];
        for (const each of moves.length ? moves : [move]) rub(run, toScene(each.clientX, each.clientY));
        showDot(move);
      };
      const onEnd = (end: PointerEvent) => {
        if (end.pointerId === pointerId) finish();
      };
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onEnd, true);
      window.addEventListener('pointercancel', onEnd, true);
      window.addEventListener('blur', finish);
      const stop = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onEnd, true);
        window.removeEventListener('pointercancel', onEnd, true);
        window.removeEventListener('blur', finish);
      };
      box = frame.current?.getBoundingClientRect() ?? null;
      const start = toScene(event.clientX, event.clientY);
      const run: Rubbing = { erasure: new PixelErasure(PIECES), pointerId, last: start, working: null, frame: 0, stop };
      rubbing.current = run;
      showDot(event.nativeEvent);
      rub(run, start);
    });
    return () => {
      offDown();
      finish();
    };
    // `settle` reads refs and the API only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, readOnly]);

  // A stroke ends when the pen or finger lifts: send it now rather than after the idle wait.
  useEffect(() => {
    if (!api) return;
    const offUp = api.onPointerUp(() => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(() => settle(api), 0);
    });
    return () => {
      offUp();
      if (settleTimer.current) clearTimeout(settleTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  // What the person draws with (Apple Pencil reports `pen`), and pen first: the first time a pen touches a
  // canvas still on the selection or hand tool, it draws instead.
  useEffect(() => {
    const node = frame.current;
    if (!node || !api) return;
    let switched = false;
    const onDown = (event: PointerEvent) => {
      lastInput.current = event.pointerType === 'pen' ? 'pen' : 'pointer';
      // A pen on a phone's board (a Galaxy's S Pen) in Look, where Excalidraw only shows the board and may not see
      // it: say so at once, so native gives this phone the whole editor, as a pen anywhere else on it does.
      if (event.pointerType === 'pen' && phone && !penNoted.current) {
        penNoted.current = true;
        void callbacks.current.onPen?.();
      }
      if (event.pointerType !== 'pen' || switched || readOnly || (phone && tool === 'look')) return;
      switched = true;
      const active = api.getAppState().activeTool.type;
      if (active === 'selection' || active === 'hand') api.setActiveTool({ type: 'freedraw' });
    };
    node.addEventListener('pointerdown', onDown, true);
    return () => node.removeEventListener('pointerdown', onDown, true);
  }, [api, readOnly, phone, tool]);

  // Palm rejection, as on every drawing surface (src/dom/ink-host/pen-input.ts): a palm, or a hand resting while the
  // pen writes, reaches neither Excalidraw nor the board.
  useEffect(() => (readOnly ? undefined : attachPalmGuard(window)), [readOnly]);

  // Pencil only: Excalidraw's pen mode (a finger pans, only a pen draws) follows this device's choice once a pen was
  // seen. Not on a phone, where the tool row says what a finger does.
  useEffect(() => {
    if (!api || phone || readOnly) return;
    const state = api.getAppState();
    if (!state.penDetected) return;
    penModeSeen.current = pencilOnly;
    if (state.penMode !== pencilOnly) api.updateScene({ appState: { penMode: pencilOnly }, captureUpdate: CaptureUpdateAction.NEVER });
  }, [api, phone, readOnly, pencilOnly]);

  // Excalidraw's object eraser draws a trail like a stroke and removes what it crossed when the pen lifts: the trail
  // is hidden (whiteboard.css) and a circle shows under the pen or finger instead, while what it will take fades.
  useEffect(() => {
    const node = frame.current;
    if (!api || !node || readOnly) return;
    let pointer: number | null = null;
    const place = (event: PointerEvent) => {
      const dot = rubDot.current;
      if (!dot) return;
      const box = node.getBoundingClientRect();
      dot.style.display = 'block';
      dot.style.transform = `translate(${event.clientX - box.left}px, ${event.clientY - box.top}px)`;
    };
    const hide = () => {
      pointer = null;
      if (rubDot.current && !rubbing.current) rubDot.current.style.display = 'none';
    };
    const erasing = () => api.getAppState().activeTool.type === 'eraser';
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' || !erasing()) return;
      pointer = event.pointerId;
      place(event);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' || !erasing()) return;
      // A pen hovering over the board (iPad Pro) shows where it would erase before it touches.
      if (event.pointerId === pointer || (event.pointerType === 'pen' && pointer === null)) place(event);
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pointer && event.pointerType !== 'pen') return;
      // A pen that lifts stays over the board: its circle stays until it leaves.
      if (event.pointerType === 'pen' && event.type === 'pointerup') {
        pointer = null;
        return;
      }
      hide();
    };
    const capture = { capture: true } as const;
    node.addEventListener('pointerdown', onDown, capture);
    node.addEventListener('pointermove', onMove, capture);
    node.addEventListener('pointerup', onUp, capture);
    node.addEventListener('pointercancel', onUp, capture);
    node.addEventListener('pointerleave', hide, capture);
    return () => {
      node.removeEventListener('pointerdown', onDown, capture);
      node.removeEventListener('pointermove', onMove, capture);
      node.removeEventListener('pointerup', onUp, capture);
      node.removeEventListener('pointercancel', onUp, capture);
      node.removeEventListener('pointerleave', hide, capture);
      hide();
    };
  }, [api, readOnly]);

  // This person's pointer, while it is shared: at most every POINTER_REPORT_MS, with the latest position.
  const pointerOut = useRef<{ timer: ReturnType<typeof setTimeout> | null; pending: LivePointer | null }>({ timer: null, pending: null });
  const reportPointer = (pointer: LivePointer) => {
    // A finger moving the board on a phone (Look) is not a pointer anyone needs to see.
    if (!mayReportPointer(callbacks.current)) return;
    const out = pointerOut.current;
    out.pending = pointer;
    if (out.timer) return;
    out.timer = setTimeout(() => {
      out.timer = null;
      const next = out.pending;
      out.pending = null;
      if (next && callbacks.current.shareLive) void callbacks.current.onPointer?.(next);
    }, POINTER_REPORT_MS);
  };
  useEffect(() => () => {
    const timer = pointerOut.current.timer;
    if (timer) clearTimeout(timer);
  }, []);

  // A stroke in progress: Excalidraw grows its freedraw element in place (`appState.newElement`) without telling
  // `onChange` on each point, so the pointer's own moves say when to look. Reported while it is shared, at most
  // every DRAWING_REPORT_MS, then null when the pen or finger lifts.
  useEffect(() => {
    const node = frame.current;
    if (!node || !api) return;
    let active = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    // What was reported of the stroke being drawn: the next report carries only the points after it.
    let reported: { id: string; count: number } | null = null;
    const report = () => {
      timer = null;
      const stroke = drawnStroke(api.getAppState().newElement);
      if (!stroke || !callbacks.current.shareLive) return;
      const part = strokeReport(stroke, reported);
      if (!part) return;
      reported = { id: stroke.id, count: stroke.points.length };
      void callbacks.current.onDrawing?.(part);
    };
    const move = () => {
      if (!callbacks.current.shareLive || !drawnStroke(api.getAppState().newElement)) return;
      active = true;
      timer ??= setTimeout(report, DRAWING_REPORT_MS);
    };
    const end = () => {
      if (!active) return;
      active = false;
      if (timer) {
        clearTimeout(timer);
        report();
      }
      reported = null;
      void callbacks.current.onDrawing?.(null);
    };
    node.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    return () => {
      if (timer) clearTimeout(timer);
      node.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
    };
  }, [api]);

  // A link anywhere on the canvas (an element's link button, Excalidraw's dialogs) opens natively: the web view never
  // navigates away from the board, and a link with `target="_blank"` would do nothing in it.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      // The link as written: the web view would resolve an Ensemble path (`/pages/…`) against its own address.
      const href = anchor?.getAttribute('href');
      if (!anchor || !href || href.startsWith('#')) return;
      event.preventDefault();
      event.stopPropagation();
      void callbacks.current.onOpenLink?.(href);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  // Nothing dropped on the canvas is taken: a file would replace the scene out of the sync's sight.
  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const onDrop = (event: DragEvent) => {
      if (!event.dataTransfer?.files?.length) return;
      event.preventDefault();
      event.stopPropagation();
    };
    node.addEventListener('drop', onDrop, true);
    return () => node.removeEventListener('drop', onDrop, true);
  }, []);

  const onChange = (scene: readonly OrderedExcalidrawElement[], appState: AppState) => {
    const excalidraw = api;
    if (!excalidraw) return;
    view.set({ scrollX: appState.scrollX, scrollY: appState.scrollY, zoom: appState.zoom.value });
    if (fitted.current !== initialData.key && scene.some((element) => !element.isDeleted)) {
      fitted.current = initialData.key;
      requestAnimationFrame(() => excalidraw.scrollToContent(undefined, { fitToViewport: true, viewportZoomFactor: 0.9, maxZoom: 1 }));
    }
    if (appState.penDetected && !penReported.current) {
      penReported.current = true;
      void callbacks.current.onPen?.();
      // Excalidraw turns pen mode on when it first sees a pen: with Pencil only off, a finger keeps drawing.
      const wanted = phone ? appState.penMode : (callbacks.current.pencilOnly ?? true);
      penModeSeen.current = wanted;
      if (!phone && !readOnly && appState.penMode !== wanted) requestAnimationFrame(() => excalidraw.updateScene({ appState: { penMode: wanted }, captureUpdate: CaptureUpdateAction.NEVER }));
    } else if (!phone && !readOnly && appState.penDetected && penModeSeen.current !== null && appState.penMode !== penModeSeen.current) {
      // Excalidraw's own pen mode switch: this device's Pencil only follows it.
      penModeSeen.current = appState.penMode;
      void callbacks.current.onPencilOnly?.(appState.penMode);
    }
    if (appState.viewBackgroundColor !== canvasColour(lastBackground.current, papered.current) && appState.viewBackgroundColor !== 'transparent') {
      lastBackground.current = appState.viewBackgroundColor;
      if (!readOnly) void callbacks.current.onBackground?.(appState.viewBackgroundColor);
      // A colour picked from the canvas menu while a pattern shows goes under the pattern; the canvas stays clear.
      if (papered.current)
        requestAnimationFrame(() => {
          applied.current = 'transparent';
          excalidraw.updateScene({ appState: { viewBackgroundColor: 'transparent' }, captureUpdate: CaptureUpdateAction.NEVER });
        });
    }
    // After a pixel eraser stroke Excalidraw puts its custom tool down: it goes back in hand. Excalidraw's eraser
    // button, picked while this device uses the pixel eraser, gives the pixel eraser (the chooser beside it changes it).
    const active = appState.activeTool;
    if (keepPixelEraser.current && active.type === 'selection') {
      keepPixelEraser.current = false;
      excalidraw.setActiveTool({ type: 'custom', customType: PIXEL_ERASER });
    } else if (!phone && !readOnly && active.type === 'eraser' && eraserKind.current === 'pixel') {
      excalidraw.setActiveTool({ type: 'custom', customType: PIXEL_ERASER });
    } else if (!sameTool(inHandTool, active)) setInHandTool({ type: active.type, customType: active.customType ?? null });
    if (readOnly) return;
    if (isBusy(appState) || rubbing.current) {
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = null;
      return;
    }
    if (!held.current.size && !scene.some((element) => changedHere(handed(), element))) return;
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => settle(excalidraw), SETTLE_MS);
  };

  const pixelEraser = inHandTool.type === 'custom' && inHandTool.customType === PIXEL_ERASER;
  const chooseEraser = (kind: EraserKind) => {
    eraserKind.current = kind;
    void callbacks.current.onEraser?.(kind);
    api?.setActiveTool(kind === 'pixel' ? { type: 'custom', customType: PIXEL_ERASER } : { type: 'eraser' });
  };

  const style: CSSProperties = IS_DOM ? { position: 'fixed', inset: 0 } : { position: 'absolute', inset: 0 };
  return (
    <div
      ref={holdFrame}
      className={`wb-canvas${phone ? ' wb-phone' : ''}${readOnly ? ' wb-read-only' : ''}`}
      style={style}
      data-pixel-eraser={pixelEraser || undefined}
      data-object-eraser={inHandTool.type === 'eraser' || undefined}>
      {paper === 'none' ? null : <BoardPaper kind={paper} colour={background ?? '#ffffff'} view={view} />}
      <Excalidraw
        key={shown.key}
        excalidrawAPI={setApi}
        initialData={initialData as never}
        onChange={onChange}
        theme="dark"
        viewModeEnabled={readOnly || (phone && tool === 'look')}
        zenModeEnabled={false}
        aiEnabled={false}
        validateEmbeddable={false}
        handleKeyboardGlobally={false}
        UIOptions={{ canvasActions: CANVAS_ACTIONS, tools: { image: false } }}
        onLinkOpen={(element, event) => {
          event.preventDefault();
          if (element.link) void callbacks.current.onOpenLink?.(element.link);
        }}
        onScrollChange={(scrollX, scrollY, zoom) => view.set({ scrollX, scrollY, zoom: zoom.value })}
        onPointerUpdate={(payload) => reportPointer({ x: payload.pointer.x, y: payload.pointer.y, tool: payload.pointer.tool, down: payload.button === 'down' })}
        onPaste={(data) => {
          // Pictures are placed on the web for now (the person is told); text with the server-side font shows in Helvetica.
          if (data.files && Object.keys(data.files).length) {
            void callbacks.current.onPictureRefused?.();
            return false;
          }
          if (data.elements) (data as { elements: unknown }).elements = withLocalFonts(data.elements as unknown as StoredElement[]);
          return true;
        }}>
        {/* The web's menu: the shared background colour only (no export, no links out); none when read only. */}
        <MainMenu>{readOnly ? null : <MainMenu.DefaultItems.ChangeCanvasBackground />}</MainMenu>
      </Excalidraw>
      <LiveLayer strokes={live.strokes} cursors={live.cursors} view={view} />
      {/* A phone chooses its eraser natively (Excalidraw's tools are hidden there). */}
      {!readOnly && !phone && (pixelEraser || inHandTool.type === 'eraser') ? <EraserChoice frame={frameNode} kind={pixelEraser ? 'pixel' : 'object'} onChoose={chooseEraser} /> : null}
      <div ref={rubDot} className="wb-rub-dot" aria-hidden="true" />
    </div>
  );
}
