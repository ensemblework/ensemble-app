'use dom';

import './editor.css';

import { getSchema, type Editor } from '@tiptap/core';
import type { Schema } from '@tiptap/pm/model';
import { EditorContent, useEditor } from '@tiptap/react';
import { IS_DOM, useDOMImperativeHandle, type DOMImperativeFactory, type DOMProps } from 'expo/dom';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type Ref } from 'react';

import { colors } from '@/theme/tokens';

import type { InkElement, InkMode } from '@/vendor/ink';
import type { DrawingBackground } from '@/vendor/shared/drawing-backgrounds';

import type { InkElementJson, InkEraserMode, InkEraserSize, InkModeName, PageEditorHandle, PageEditorState, PageInkState, PageMentionTarget, PageSuggestion } from './commands';
import { applySuggestion, editorState, indent, insertBlock, insertPageLink, outdent, setBlock, setHighlight, startMention, toggleMark, unsetHighlight } from './editor-commands';
import { pageExtensions, type EditorHandlers } from './extensions';
import { themeVars } from './theme-vars';
import { pinchPreview, pinchSettle, type PinchStart } from './page-zoom';
import { rememberOriginals, toEditorDoc, toPageDoc, type Originals, type PageDocument, type PageNode } from './page-doc';
import { PageInkHost, type PageInkController } from './page-ink';
import { PageInkInbox, PageInkParts } from './page-ink-inbox';
import { writeAtEnd } from './writing-space';
import { activeSuggestion } from './suggestions';

/** How long typing pauses before `onChange` sends the page. */
const CHANGE_PAUSE_MS = 600;

export type PageEditorProps = {
  /**
   * The page as Ensemble stores it (`content` of `GET /api/pages/:id`); null for a new page.
   * Read only when `contentKey` changes: the native side sends it with a new key and leaves it
   * out of later updates (each update re-sends every prop into the web view).
   */
  content?: PageDocument | null;
  /**
   * Change it to replace the text with `content`: another page, or the newer version after a
   * save conflict. Keep it the same after your own saves, or the caret jumps. Other prop updates
   * leave the text being edited alone.
   */
  contentKey: string;
  editable?: boolean;
  /** The hint on an empty line. */
  placeholder?: string;
  /** The hint on the first line of a page with nothing in it yet. */
  emptyPlaceholder?: string;
  /** Space around the text: the side margins, and at the bottom an area where a tap writes at the end. */
  inset?: { top?: number; bottom?: number; horizontal?: number };
  /** The whole page, ready to save, after a pause in typing, on blur, and on `flush()`. */
  onChange?: (doc: PageDocument) => void | Promise<void>;
  /** The toolbar's state, when it changes. */
  onStateChange?: (state: PageEditorState) => void | Promise<void>;
  /**
   * The editor has loaded `content` for this `contentKey`. Called again with the same key, the
   * web view was reloaded (iOS or Android ended its process) and shows the first props: replace
   * the content with the newest text. `instance` is this editor's own id, new only when it starts
   * afresh (its first start, a reloaded web view, Try again): the page's ink goes in whole then.
   * TipTap making the editor again inside the same instance (a new version of the text) keeps the
   * ink, its undo and a stroke in progress. Only an editor React kept says it is ready: TipTap
   * builds one during a render (`immediatelyRender`), and a render React throws away (Expo starts
   * the web view's root in a transition) leaves an editor that never shows.
   */
  onReady?: (contentKey: string, instance: string) => void | Promise<void>;
  /** The content's height, when it changes (for a page that scrolls natively). */
  onHeight?: (height: number) => void | Promise<void>;
  /** `@` or `/` is being typed: list the matches, and send the pick with `applySuggestion`. Null once it ends. */
  onSuggest?: (suggestion: PageSuggestion | null) => void | Promise<void>;
  onOpenMention?: (target: PageMentionTarget) => void | Promise<void>;
  onOpenPage?: (pageId: string) => void | Promise<void>;
  /** An image kept in Files, as a data URI: native fetches it with the signed-in key. */
  loadImage?: (fileId: string) => Promise<string>;
  /**
   * Pen ink on the page (the `drawings` module on): the page's canvas key and the ink's mode (`pen`: a pen draws;
   * `draw`: the page's Draw control, so a finger draws too; `off`: read only). Absent, the page has no ink and none
   * of it runs (its code still loads with the editor). Its elements come through the handle (`inkLoad`).
   */
  ink?: { frameId: string; mode: InkModeName; pencilTypes?: boolean; pencilOnly?: boolean; penSeen?: boolean; eraseMode?: InkEraserMode; eraserSize?: InkEraserSize; writes?: boolean; paper?: DrawingBackground } | null;
  /** The person drew, erased or moved ink: whole elements, `version + 1`, for the sync. */
  onInk?: (changed: InkElementJson[], input: 'pen' | 'pointer') => void | Promise<void>;
  /** The ink's tool state, for the native tool row. */
  onInkState?: (state: PageInkState) => void | Promise<void>;
  /** A stroke, erase, lasso or move is in progress (native keeps its scrolling still meanwhile). */
  onInkBusy?: (busy: boolean) => void | Promise<void>;
  /** The ink asked for another mode (Escape ends Draw). */
  onInkMode?: (mode: InkModeName) => void | Promise<void>;
  /** Every part of the whole send `generation` (`inkLoad`) has landed: native stops sending it again. */
  onInkLoaded?: (generation: number) => void | Promise<void>;
  /** Two fingers pinch to zoom the page (`page-zoom.ts`); off while a finger draws. */
  zoomable?: boolean;
  /** Asks for 100% again (the zoom badge's tap), numbered so the same ask twice runs twice. */
  resetZoom?: number;
  /** The zoom settled: native scrolls down by `scrollBy` so the point under the fingers stays there. */
  onZoom?: (zoom: number, scrollBy: number) => void | Promise<void>;
  /** Two fingers are pinching: native holds its scrolling still meanwhile. */
  onPinch?: (pinching: boolean) => void | Promise<void>;
  ref?: Ref<PageEditorHandle>;
  dom?: DOMProps;
};

function isValidBlock(schema: Schema, block: PageNode) {
  try {
    schema.nodeFromJSON(block).check();
    return true;
  } catch {
    return false;
  }
}


/**
 * The page document: Ensemble's TipTap editor in an Expo DOM component (a web view on iPhone and
 * Android, plain DOM on web). It loads and emits Ensemble page JSON (`page-doc.ts`); the native
 * screen around it draws the title, properties and toolbar.
 */
/** Scrolls a zoomed page across (the web view scrolls it that way; native scrolls it down). */
function scrollAcross(node: HTMLElement, left: number): void {
  node.scrollLeft = left;
}

/** This editor's own id (`onReady`): a new one per start of the editor, not per version of the text. */
function newEditorInstance(): string {
  return Math.random().toString(36).slice(2, 12);
}

export default function PageEditor(props: PageEditorProps) {
  const { content, contentKey, editable = true, placeholder, emptyPlaceholder, inset = {}, ink, zoomable = false, resetZoom = 0, ref, dom: _dom, ...callbacks } = props;
  // The latest callbacks, for the handlers the editor registered when it was made.
  const latest = useRef(callbacks);
  // Writing spaces are offered with drawings on (the page has an ink layer) and while it can be written.
  const inkOn = useRef(Boolean(ink && ink.mode !== 'off'));
  useLayoutEffect(() => {
    latest.current = callbacks;
    inkOn.current = Boolean(ink && ink.mode !== 'off');
  });

  const lastSuggestion = useRef('null');
  const extensions = useMemo(() => {
    const handlers: EditorHandlers = {
      openMention: (target) => void latest.current.onOpenMention?.(target),
      openPage: (pageId) => void latest.current.onOpenPage?.(pageId),
      loadImage: (fileId) => latest.current.loadImage?.(fileId) ?? Promise.reject(new Error('No image loader.')),
      suggest: (suggestion) => {
        const key = JSON.stringify(suggestion);
        if (key === lastSuggestion.current) return;
        lastSuggestion.current = key;
        void latest.current.onSuggest?.(suggestion);
      },
      spacesAllowed: () => inkOn.current,
    };
    return pageExtensions({ placeholder, emptyPlaceholder, handlers: () => handlers });
    // The placeholder is fixed per page; a new one would rebuild the editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const schema = useMemo(() => getSchema(extensions), [extensions]);

  // The version shown: a new key counts only when its content comes with it. After the web view
  // was reloaded, Expo sends the native side's current props, which leave out content the
  // native side thinks this editor already has: keep the first props' text until it sends more.
  const [shown, setShown] = useState({ key: contentKey, content: content ?? null });
  const [instance] = useState(newEditorInstance);
  // Whether React kept this editor (its commit ran), and a ready that came before that: TipTap says it made the
  // editor from a timer started in render, which can fire before the commit or for a render that never commits.
  const committed = useRef(false);
  const readyBeforeCommit = useRef<string | null>(null);
  useLayoutEffect(() => {
    committed.current = true;
    const key = readyBeforeCommit.current;
    readyBeforeCommit.current = null;
    if (key !== null) void latest.current.onReady?.(key, instance);
    return () => {
      committed.current = false;
    };
  }, [instance]);
  if (contentKey !== shown.key && content !== undefined) setShown({ key: contentKey, content });

  // The page as the editor loads it, built once per version.
  const loaded = useMemo(
    () => ({ page: shown.content, doc: toEditorDoc(shown.content, { isValid: (block) => isValidBlock(schema, block) }) }),
    [shown, schema],
  );

  const current = useRef<Editor | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  // The ink's surface and the text's box, once they exist (the ink attaches to them by reference).
  const [rootElement, setRootElement] = useState<HTMLDivElement | null>(null);
  const [bodyElement, setBodyElement] = useState<HTMLDivElement | null>(null);
  const inkController = useRef<PageInkController | null>(null);
  // Stable: an inline ref would detach and attach again on every render, each time a render more.
  const attachRoot = useCallback((node: HTMLDivElement | null) => {
    root.current = node;
    setRootElement(node);
  }, []);
  const attachBody = useCallback((node: HTMLDivElement | null) => {
    body.current = node;
    setBodyElement(node);
  }, []);
  // What native sent, for the ink to start from when it mounts (the handle exists first), and the parts of a whole send.
  const [inkInbox] = useState(() => new PageInkInbox());
  const [inkParts] = useState(() => new PageInkParts());
  const originals = useRef<Originals>(new Map());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const touched = useRef(false);
  const focused = useRef(false);
  const lastState = useRef('');

  const emitChange = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const editor = current.current;
    if (!editor || editor.isDestroyed) return;
    void latest.current.onChange?.(toPageDoc(editor.getJSON() as PageDocument, originals.current));
    emitState();
  };
  const flush = () => {
    if (timer.current !== undefined) emitChange();
  };
  const emitState = () => {
    const editor = current.current;
    if (!editor || editor.isDestroyed || !latest.current.onStateChange) return;
    const state = editorState(editor, focused.current, timer.current !== undefined, root.current, touched.current);
    const key = JSON.stringify(state);
    if (key === lastState.current) return;
    lastState.current = key;
    void latest.current.onStateChange(state);
  };

  const editor = useEditor(
    {
      extensions,
      content: loaded.doc,
      editable,
      immediatelyRender: true,
      shouldRerenderOnTransaction: false,
      editorProps: { attributes: { class: 'pe-content', spellcheck: 'true', autocapitalize: 'sentences' } },
      onCreate: ({ editor }) => {
        // A new version of the page replaces the text: a change still waiting is dropped with it.
        clearTimeout(timer.current);
        timer.current = undefined;
        current.current = editor;
        originals.current = rememberOriginals(loaded.page, editor.getJSON() as PageDocument);
        lastState.current = '';
        emitState();
        if (committed.current) void latest.current.onReady?.(shown.key, instance);
        else readyBeforeCommit.current = shown.key;
      },
      onUpdate: () => {
        clearTimeout(timer.current);
        timer.current = setTimeout(emitChange, CHANGE_PAUSE_MS);
        emitState();
      },
      onSelectionUpdate: () => emitState(),
      onFocus: () => {
        touched.current = true;
        focused.current = true;
        emitState();
      },
      onBlur: () => {
        focused.current = false;
        flush();
        emitState();
      },
    },
    [shown.key],
  );

  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.setEditable(editable, false);
  }, [editor, editable]);

  // Send what is waiting before the page goes away (on web; native calls `flush()` first).
  useEffect(
    () => () => flush(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useDOMImperativeHandle(
    // The handle's arguments are typed for callers; on the bridge they are plain JSON.
    ref as unknown as Ref<DOMImperativeFactory>,
    () => {
      const run = (action: (editor: Editor) => unknown) => () => {
        const editor = current.current;
        if (editor && !editor.isDestroyed) action(editor);
      };
      const handle: PageEditorHandle = {
        insertBlock: (kind) => run((editor) => insertBlock(editor, kind, touched.current))(),
        setBlock: (kind) => run((editor) => setBlock(editor, kind))(),
        toggleMark: (mark) => run((editor) => toggleMark(editor, mark))(),
        setHighlight: (color) => run((editor) => setHighlight(editor, color))(),
        unsetHighlight: run((editor) => unsetHighlight(editor)),
        indent: run((editor) => indent(editor)),
        outdent: run((editor) => outdent(editor)),
        startMention: run((editor) => startMention(editor)),
        applySuggestion: (choice) =>
          run((editor) => {
            // The range as it is now: what was typed after the list last updated goes too.
            const active = activeSuggestion(editor);
            if (active) applySuggestion(editor, active.range, choice);
            // A page made from `/` while the caret moved on: its link still goes in, at the caret.
            else if (choice.type === 'pageLink') insertPageLink(editor, choice, touched.current);
          })(),
        insertPageLink: (link) => run((editor) => insertPageLink(editor, link, touched.current))(),
        // Only a space the person is in: before the page is touched the caret sits at its start, unchosen.
        removeSpace: run((editor) => touched.current && editor.chain().focus().removeWritingSpace().run()),
        undo: run((editor) => editor.chain().focus().undo().run()),
        redo: run((editor) => editor.chain().focus().redo().run()),
        // An untouched page is written at its end, on a line of its own (never inside a writing space at the end).
        focus: run((editor) => (touched.current ? editor.commands.focus() : writeAtEnd(editor))),
        blur: run((editor) => editor.commands.blur()),
        flush: () => flush(),
        inkLoad: (load) => {
          const whole = inkParts.add({ ...load, elements: load.elements as unknown as InkElement[] });
          if (!whole) return;
          // The ink starts from each ask once: at once when it is there, else from the inbox when it mounts.
          if (whole.fresh) {
            if (inkController.current) inkController.current.reset(whole.elements);
            else inkInbox.reset(whole.elements);
          }
          void latest.current.onInkLoaded?.(whole.generation);
        },
        inkApply: (elements) => {
          const list = elements as unknown as InkElement[];
          if (inkController.current) inkController.current.apply(list);
          else inkInbox.apply(list);
        },
        inkDrop: (ids) => {
          if (inkController.current) inkController.current.drop(ids);
          else inkInbox.drop(ids);
        },
        inkCommand: (command) => inkController.current?.command(command),
      };
      return handle as unknown as DOMImperativeFactory;
    },
    // Every command reads the editor and props through refs.
    [],
  );

  // Zoom (page-zoom.ts): two fingers pinch; the text is drawn scaled inside its box, which is laid out at the
  // zoomed size, and the ink is drawn at the zoom by its own layout. At 100% nothing is set, as before zoom.
  const [zoom, setZoom] = useState(1);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [textBox, setTextBox] = useState<HTMLDivElement | null>(null);
  // The text's own width (the room at 100%) and height, as laid out unscaled.
  const [textWidth, setTextWidth] = useState(0);
  const [textHeight, setTextHeight] = useState(0);
  const sideInset = inset.horizontal ?? 22;
  useEffect(() => {
    if (!scroller || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setTextWidth(Math.max(0, scroller.clientWidth - 2 * sideInset)));
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scroller, sideInset]);
  useEffect(() => {
    if (!textBox || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setTextHeight(textBox.offsetHeight));
    observer.observe(textBox);
    return () => observer.disconnect();
  }, [textBox]);
  const zoomed = zoom !== 1 && textWidth > 0;
  // Where the scroll across goes once a zoom is laid out.
  const pendingScroll = useRef<number | null>(null);
  useLayoutEffect(() => {
    const left = pendingScroll.current;
    if (left === null || !scroller) return;
    pendingScroll.current = null;
    scrollAcross(scroller, left);
  }, [zoom, scroller]);
  const resetSeen = useRef(resetZoom);
  useEffect(() => {
    if (resetZoom === resetSeen.current) return;
    resetSeen.current = resetZoom;
    pendingScroll.current = 0;
    setZoom(1);
  }, [resetZoom]);
  const zoomRef = useRef(zoom);
  useLayoutEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);
  useEffect(() => {
    const box = body.current;
    if (!zoomable || !scroller || !box || typeof window === 'undefined') return;
    let start: PinchStart | null = null;
    let now: { distance: number; clientX: number; clientY: number } | null = null;
    // Fingers only: a pen's touches (iPad's `touchType: "stylus"`) never pinch.
    const fingers = (event: TouchEvent) => Array.from(event.touches).filter((touch) => (touch as Touch & { touchType?: string }).touchType !== 'stylus');
    const at = (touches: Touch[]) => {
      const [a, b] = [touches[0]!, touches[1]!];
      return { distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 };
    };
    const finish = () => {
      if (!start) return;
      const began = start;
      start = null;
      box.style.removeProperty('transform');
      box.style.removeProperty('transform-origin');
      box.style.removeProperty('will-change');
      void latest.current.onPinch?.(false);
      if (!now) return;
      const settled = pinchSettle(began, now, textWidth);
      now = null;
      pendingScroll.current = settled.scrollLeft;
      setZoom(settled.zoom);
      void latest.current.onZoom?.(settled.zoom, settled.scrollBy);
    };
    const onStart = (event: TouchEvent) => {
      const touches = fingers(event);
      if (touches.length !== 2 || event.touches.length !== 2 || textWidth <= 0) return;
      const point = at(touches);
      if (point.distance < 1) return;
      const rect = box.getBoundingClientRect();
      start = { ...point, zoom: zoomRef.current, scrollLeft: scroller.scrollLeft, left: rect.left, top: rect.top };
      now = null;
      box.style.setProperty('transform-origin', '0 0');
      box.style.setProperty('will-change', 'transform');
      void latest.current.onPinch?.(true);
      if (event.cancelable) event.preventDefault();
    };
    const onMove = (event: TouchEvent) => {
      if (!start) return;
      const touches = fingers(event);
      if (touches.length < 2) return;
      if (event.cancelable) event.preventDefault();
      now = at(touches);
      const preview = pinchPreview(start, now);
      box.style.setProperty('transform', `translate(${preview.x}px, ${preview.y}px) scale(${preview.scale})`);
    };
    const onEnd = (event: TouchEvent) => {
      if (start && fingers(event).length < 2) finish();
    };
    // iOS's own page zoom stays off: the page zooms here.
    const onGesture = (event: Event) => event.preventDefault();
    const active = { capture: true, passive: false } as const;
    window.addEventListener('touchstart', onStart, active);
    window.addEventListener('touchmove', onMove, active);
    window.addEventListener('touchend', onEnd, true);
    window.addEventListener('touchcancel', onEnd, true);
    window.addEventListener('gesturestart', onGesture, active);
    window.addEventListener('gesturechange', onGesture, active);
    return () => {
      finish();
      window.removeEventListener('touchstart', onStart, active);
      window.removeEventListener('touchmove', onMove, active);
      window.removeEventListener('touchend', onEnd, true);
      window.removeEventListener('touchcancel', onEnd, true);
      window.removeEventListener('gesturestart', onGesture, active);
      window.removeEventListener('gesturechange', onGesture, active);
    };
  }, [zoomable, scroller, textWidth]);

  // The height of the text and the insets around it. The root itself can be taller (it fills
  // the web view, so a tap anywhere below the text writes): measuring it would never let the
  // native box shrink again.
  const insetTop = inset.top ?? 0;
  const insetBottom = inset.bottom ?? 0;
  useEffect(() => {
    const element = body.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    let last = -1;
    const observer = new ResizeObserver(() => {
      const height = Math.ceil(element.getBoundingClientRect().height) + insetTop + insetBottom;
      if (height === last) return;
      last = height;
      void latest.current.onHeight?.(height);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [insetTop, insetBottom]);

  // In the web view the page itself is the editor's: true black behind it, no overscroll glow.
  useEffect(() => {
    if (!IS_DOM) return;
    document.documentElement.style.background = colors.bg;
    document.body.style.background = colors.bg;
    document.body.style.margin = '0';
  }, []);

  // Expo's page lays the editor out in a flex row (`#root`), the web preview in a flex column: full
  // width in both, so lines wrap, and never squeezed, so `onHeight` reports the content's own height.
  const style = {
    ...themeVars,
    width: '100%',
    flexShrink: 0,
    // In the web view: as tall as the web view (the native box), so all of it takes a tap.
    ...(IS_DOM ? { minHeight: '100vh' } : null),
    paddingTop: insetTop,
    paddingBottom: insetBottom,
    paddingLeft: sideInset,
    paddingRight: sideInset,
    // Zoomed, the root is as wide as the zoomed text, so its paper and its taps reach the whole page.
    ...(zoomed ? { width: 'max-content', minWidth: '100%', minHeight: IS_DOM ? `${100 / zoom}vh` : undefined } : null),
  } as CSSProperties;

  // A tap below the text (the bottom inset, and on a short page the rest of the screen) writes at
  // the end. It has to be a tap inside the web view: iOS raises the keyboard only for focus that
  // comes from a tap there, never from native.
  const tapBelow = (event: MouseEvent<HTMLDivElement>) => {
    const editor = current.current;
    if (!editor || editor.isDestroyed || !editor.isEditable) return;
    if ((event.target as HTMLElement).closest('.ProseMirror')) return;
    // On the page's last empty line, made when the page ends on something else (a writing space among them), as the web does.
    writeAtEnd(editor);
  };

  // Zoomed, the text's box is laid out at the zoomed size and the text inside it drawn scaled (crisp once still);
  // the ink's frame sits in the box unscaled, drawn at the zoom by its own layout. One finger scrolls across.
  const bodyStyle: CSSProperties | undefined = zoomed ? { position: 'relative', width: textWidth * zoom, height: textHeight * zoom } : ink ? { position: 'relative' } : undefined;
  return (
    <div ref={setScroller} className="ens-page-zoom" style={zoomed ? ({ width: '100%', flexShrink: 0, overflowX: 'auto', overflowY: 'hidden', touchAction: 'pan-x pan-y', WebkitOverflowScrolling: 'touch' } as CSSProperties) : { width: '100%', flexShrink: 0 }}>
    <div
      ref={attachRoot}
      className="ens-page-editor"
      style={style}
      onClick={tapBelow}>
      <div
        ref={attachBody}
        // The ink's frame is placed in the text's box.
        style={bodyStyle}>
        <div ref={setTextBox} style={zoomed ? { width: textWidth, transform: `scale(${zoom})`, transformOrigin: '0 0' } : undefined}>
          <EditorContent editor={editor} />
        </div>
      </div>
      {ink ? (
        <PageInkHost
          frameId={ink.frameId}
          mode={ink.mode as InkMode}
          pencilTypes={ink.pencilTypes ?? false}
          pencilOnly={ink.pencilOnly ?? true}
          penSeen={ink.penSeen ?? false}
          eraseMode={ink.eraseMode ?? 'stroke'}
          eraserSize={ink.eraserSize ?? 'medium'}
          zoom={zoomed ? zoom : 1}
          writes={ink.writes}
          paper={ink.paper ?? 'none'}
          editor={editor}
          wrapper={rootElement}
          body={bodyElement}
          controllerRef={inkController}
          inbox={inkInbox}
          onInk={(changed, input) => void latest.current.onInk?.(changed as unknown as InkElementJson[], input)}
          onInkState={(state) => void latest.current.onInkState?.(state)}
          onInkBusy={(busy) => void latest.current.onInkBusy?.(busy)}
          onModeChange={(mode) => void latest.current.onInkMode?.(mode)}
        />
      ) : null}
    </div>
    </div>
  );
}
