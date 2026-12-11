'use dom';

// pdf.js runs on this thread: a DOM component's bundle has no worker file to load, and pdf.js uses the worker's
// handler from `globalThis.pdfjsWorker` (which this import sets) instead of starting a Worker.
import 'pdfjs-dist/legacy/build/pdf.worker.mjs';

import { IS_DOM, useDOMImperativeHandle, type DOMImperativeFactory, type DOMProps } from 'expo/dom';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type Ref } from 'react';

import type { InkElementJson, InkModeName, PageInkCommand, PageInkState } from '@/dom/page-editor/commands';
import { inkVars } from '@/dom/page-editor/theme-vars';
import { colors } from '@/theme/tokens';
import { InkLayer, useInk, useInkBusy, type InkElement } from '@/vendor/ink';

import { assembleParts, fitScale, frameKey, renderDensity, type PageSize } from './file-pages';

/**
 * A PDF or a picture with pen ink on it, on a tablet (docs/SYSTEM_DESIGN.md §3, "File annotation"): the web's file
 * annotation (ensemblework/ensemble, apps/hub-web/components/files/annotate.tsx) in a DOM component. pdf.js draws the
 * pages, the picture is one page, and each page has a bounded ink frame in its own units (PDF points, picture
 * pixels) that stretches with it; the pen's width is chosen on screen (`screenWidth`). Native downloads the file
 * and sends its bytes in parts (`filePart`), keeps each page's ink in a `DrawingSync`, and draws the tool row:
 * this side asks for a page's ink when the page comes near (`onPageNear`), shows what native gives it, and hands
 * back what the person changed (`onInk`), with the tool state (`onInkState`).
 */

export type FileAnnotateHandle = {
  /** One part of the file's bytes, in base64. A new `transfer` starts again; the file opens once all `count` are in. */
  filePart(transfer: string, index: number, count: number, base64: string): void;
  /** A page's ink as its sync has it (on load, or read again): the frame shows exactly this. */
  inkReset(page: number, elements: InkElementJson[]): void;
  /** Another device's changes to a page's ink. */
  inkApply(page: number, elements: InkElementJson[]): void;
  /** Strokes the hub refused: they go from the page. */
  inkDrop(page: number, ids: string[]): void;
  inkCommand(command: PageInkCommand): void;
};

export type FileAnnotateProps = {
  /** The file's id: each page's frame is `file:<id>:<page>`, the web's canvas key. */
  fileId: string;
  /** How the file is drawn: pdf.js, or one picture. */
  kind: 'pdf' | 'image';
  mediaType: string;
  /** `pen`: a pen draws; `draw`: a finger too; `off`: nothing draws (no ink here). */
  mode: InkModeName;
  /** The most pages that take ink (the hub's `FILE_PAGES_MAX`): a longer PDF shows, with no ink. */
  inkPagesMax: number;
  /** This web view started (again): native sends the file, then each page's ink as it is asked for. */
  onReady?: (instance: string) => void;
  /** The file opened: every page's size, in its own units. */
  onOpened?: (pages: PageSize[]) => void;
  onFailed?: (message: string) => void;
  /** A page came near the screen: native starts its sync and sends its ink (`inkReset`). */
  onPageNear?: (page: number) => void;
  /** The page shown at the top of the screen (from 0), for "Page 3 of 12". */
  onPageShown?: (page: number) => void;
  onInk?: (page: number, changed: InkElementJson[], input: 'pen' | 'pointer') => void;
  onInkState?: (state: PageInkState) => void;
  /** A stroke, erase, lasso or move in progress. */
  onInkBusy?: (busy: boolean) => void;
  onInkMode?: (mode: InkModeName) => void;
  dom?: DOMProps;
  ref?: Ref<FileAnnotateHandle>;
};

type Opened = { kind: 'pdf'; doc: PDFDocumentProxy } | { kind: 'image'; url: string };

/** Room between pages, and round them, in CSS pixels. */
const GAP = 16;
/** The widest a page is drawn: an iPad in landscape reads a page at about this width. */
const MAX_PAGE_WIDTH = 900;
const NO_ELEMENTS: readonly InkElement[] = [];

export default function FileAnnotate(props: FileAnnotateProps) {
  const { mode, onInkMode } = props;
  return (
    <InkLayer.Root mode={mode} onModeChange={onInkMode}>
      <FileAnnotateBody {...props} />
    </InkLayer.Root>
  );
}

function FileAnnotateBody({ fileId, kind, mediaType, inkPagesMax, onReady, onOpened, onFailed, onPageNear, onPageShown, onInk, onInkState, onInkBusy, ref }: FileAnnotateProps) {
  const ink = useInk();
  const { replace, reset, drop, undo, redo, setTool, setStyle, restyleSelection, deleteSelection } = ink;
  const busy = useInkBusy();
  const latest = useRef({ onReady, onOpened, onFailed, onPageNear, onPageShown, onInk, onInkState, onInkBusy });
  useLayoutEffect(() => {
    latest.current = { onReady, onOpened, onFailed, onPageNear, onPageShown, onInk, onInkState, onInkBusy };
  });

  // The file's bytes, in parts; then the open document or picture, and every page's size.
  const parts = useRef<{ transfer: string; chunks: (string | undefined)[] } | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [sizes, setSizes] = useState<PageSize[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // Each page's ink as native gave it, with this person's changes on top (null until native sent it).
  const [pages, setPages] = useState<ReadonlyMap<number, readonly InkElement[]>>(() => new Map());
  // Pages drawn on in this visit keep their frame out of view, so Undo and Redo still reach them.
  const [kept, setKept] = useState<ReadonlySet<number>>(() => new Set());
  const loaded = useRef(new Set<number>());

  useEffect(() => {
    latest.current.onReady?.(Math.random().toString(36).slice(2));
  }, []);

  const mergePage = useCallback((page: number, changed: readonly InkElement[], gone: ReadonlySet<string> = new Set()) => {
    setPages((now) => {
      const byId = new Map((now.get(page) ?? NO_ELEMENTS).map((element) => [element.id, element]));
      for (const element of changed) byId.set(element.id, element);
      for (const id of gone) byId.delete(id);
      return new Map(now).set(page, [...byId.values()]);
    });
  }, []);

  useDOMImperativeHandle(
    // The handle's arguments are typed for callers; on the bridge they are plain JSON.
    ref as unknown as Ref<DOMImperativeFactory>,
    () => {
      const handle: FileAnnotateHandle = {
        filePart: (transfer, index, count, base64) => {
          if (parts.current?.transfer !== transfer) parts.current = { transfer, chunks: new Array<string | undefined>(count).fill(undefined) };
          parts.current.chunks[index] = base64;
          const whole = assembleParts(parts.current.chunks);
          if (whole) {
            parts.current = null;
            setBytes(whole);
          }
        },
        inkReset: (page, elements) => {
          const next = elements as unknown as InkElement[];
          const known = loaded.current.has(page);
          loaded.current.add(page);
          setPages((now) => new Map(now).set(page, next));
          if (known) reset(frameKey(fileId, page), next);
        },
        inkApply: (page, elements) => {
          const next = elements as unknown as InkElement[];
          mergePage(page, next);
          replace(frameKey(fileId, page), next);
        },
        inkDrop: (page, ids) => {
          mergePage(page, [], new Set(ids));
          drop(frameKey(fileId, page), ids);
        },
        inkCommand: (command) => {
          if (command.type === 'tool') setTool(command.tool);
          else if (command.type === 'style') {
            setStyle(command.tool, { ...(command.color ? { color: command.color } : {}), ...(command.width ? { width: command.width } : {}) });
            if (command.restyleSelection) restyleSelection({ ...(command.color ? { strokeColor: command.color } : {}), ...(command.width ? { strokeWidth: command.width } : {}) }, command.tool);
          } else if (command.type === 'undo') undo();
          else if (command.type === 'redo') redo();
          else if (command.type === 'deleteSelection') deleteSelection();
        },
      };
      return handle as unknown as DOMImperativeFactory;
    },
    // Every command reads state through refs and stable store actions.
    [fileId, reset, replace, drop, mergePage, setTool, setStyle, restyleSelection, undo, redo, deleteSelection],
  );

  // The bytes in: pdf.js opens the PDF and reads every page's size; a picture is one page at its own pixels.
  useEffect(() => {
    if (!bytes) return;
    let live = true;
    let close = () => {};
    const fail = (error: unknown) => {
      if (!live) return;
      const message = kind === 'pdf' ? "This PDF couldn't be opened." : "This picture couldn't be shown.";
      setFailed(message);
      latest.current.onFailed?.(error instanceof Error && error.message ? `${message} ${error.message}` : message);
    };
    if (kind === 'image') {
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mediaType }));
      close = () => URL.revokeObjectURL(url);
      const picture = new Image();
      picture.onload = () => {
        if (!live) return;
        const size = { width: picture.naturalWidth, height: picture.naturalHeight };
        setOpened({ kind: 'image', url });
        setSizes([size]);
        latest.current.onOpened?.([size]);
      };
      picture.onerror = () => fail(null);
      picture.src = url;
    } else {
      const task = getDocument({ data: bytes.slice(0) });
      close = () => void task.destroy();
      void task.promise
        .then(async (doc) => {
          if (!live) return;
          const first = (await doc.getPage(1)).getViewport({ scale: 1 });
          // The first page's size stands in for the others until each is read (most PDFs have one size).
          const guess = Array.from({ length: doc.numPages }, () => ({ width: first.width, height: first.height }));
          setOpened({ kind: 'pdf', doc });
          setSizes(guess);
          const all: PageSize[] = [];
          for (let number = 1; number <= doc.numPages && live; number++) {
            const viewport = number === 1 ? first : (await doc.getPage(number)).getViewport({ scale: 1 });
            all.push({ width: viewport.width, height: viewport.height });
          }
          if (!live) return;
          setSizes(all);
          latest.current.onOpened?.(all);
        })
        .catch(fail);
    }
    return () => {
      live = false;
      close();
    };
  }, [bytes, kind, mediaType]);

  // What native draws: the tool row and Undo and Redo.
  const state = useMemo<PageInkState>(
    () => ({ mode: ink.mode, tool: ink.tool, drawingTool: ink.drawingTool, styles: ink.styles, penSeen: ink.penSeen, canUndo: ink.canUndo, canRedo: ink.canRedo, selection: ink.selection ? ink.selection.ids.length : 0, lost: 0 }),
    [ink.mode, ink.tool, ink.drawingTool, ink.styles, ink.penSeen, ink.canUndo, ink.canRedo, ink.selection],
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

  // The ink's controls (the lasso's bar) follow the app's dark screen; the pages are paper, their ink drawn light.
  useEffect(() => {
    const root = document.documentElement;
    const before = root.dataset.theme;
    root.dataset.theme = 'dark';
    for (const [name, value] of Object.entries(inkVars)) root.style.setProperty(name, value);
    if (IS_DOM) Object.assign(document.body.style, { margin: '0', background: colors.bg } satisfies Partial<CSSStyleDeclaration>);
    return () => {
      if (before === undefined) delete root.dataset.theme;
      else root.dataset.theme = before;
      for (const name of Object.keys(inkVars)) root.style.removeProperty(name);
    };
  }, []);

  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!scroller) return;
    // The observer reports the first size as it starts.
    const observer = new ResizeObserver(() => setWidth(scroller.clientWidth));
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scroller]);

  const onChange = useCallback(
    (page: number, changed: InkElement[], input: 'pen' | 'pointer') => {
      mergePage(page, changed);
      setKept((now) => (now.has(page) ? now : new Set(now).add(page)));
      latest.current.onInk?.(page, changed as unknown as InkElementJson[], input);
    },
    [mergePage],
  );
  const near = useCallback((page: number) => latest.current.onPageNear?.(page), []);

  // The page at the top of the screen, for the page count native shows.
  const top = useRef(-1);
  const onScroll = useCallback(() => {
    if (!scroller || !sizes) return;
    const nodes = scroller.querySelectorAll<HTMLElement>('[data-file-page]');
    let shown = 0;
    for (const node of nodes) {
      if (node.offsetTop - GAP <= scroller.scrollTop + scroller.clientHeight / 3) shown = Number(node.dataset.filePage);
      else break;
    }
    if (shown === top.current) return;
    top.current = shown;
    latest.current.onPageShown?.(shown);
  }, [scroller, sizes]);
  useEffect(onScroll, [onScroll, width]);

  const inkOn = Boolean(sizes && sizes.length <= inkPagesMax);
  const message = failed ?? (!bytes ? 'Opening the file…' : !opened ? 'Opening the file…' : null);

  return (
    <InkLayer.Surface
      className="file-annotate"
      // In the web view the screen is the view; the web preview draws the component in place, inside its screen.
      style={{ position: IS_DOM ? 'fixed' : 'absolute', inset: 0, display: 'flex', flexDirection: 'column', background: colors.bg, WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none' } as CSSProperties}>
      <div ref={setScroller} onScroll={onScroll} style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', WebkitOverflowScrolling: 'touch', padding: `${GAP}px 0 ${GAP * 6}px` } as CSSProperties}>
        {message ? <p style={{ color: failed ? colors.red : colors.mu, font: '15px -apple-system, system-ui, sans-serif', textAlign: 'center', margin: '40px 24px' }}>{message}</p> : null}
        {opened && sizes && width
          ? sizes.map((size, page) => {
              const scale = fitScale(size, width - 2 * GAP, MAX_PAGE_WIDTH);
              return (
                <FilePage
                  key={page}
                  page={page}
                  size={size}
                  scale={scale}
                  opened={opened}
                  root={scroller}
                  frameId={frameKey(fileId, page)}
                  elements={pages.get(page) ?? null}
                  kept={kept.has(page)}
                  inkOn={inkOn}
                  onNear={near}
                  onChange={onChange}
                />
              );
            })
          : null}
      </div>
    </InkLayer.Surface>
  );
}

type FilePageProps = {
  page: number;
  size: PageSize;
  scale: number;
  opened: Opened;
  root: HTMLElement | null;
  frameId: string;
  /** The page's ink, null until native sent it: the frame waits, so a stroke is never drawn where it can't be saved. */
  elements: readonly InkElement[] | null;
  kept: boolean;
  inkOn: boolean;
  onNear: (page: number) => void;
  onChange: (page: number, changed: InkElement[], input: 'pen' | 'pointer') => void;
};

/** One page: drawn (pdf.js, or the picture) while it is near the screen, with its ink frame over it. */
const FilePage = memo(function FilePage({ page, size, scale, opened, root, frameId, elements, kept, inkOn, onNear, onChange }: FilePageProps) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [isNear, setIsNear] = useState(false);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const node = holder.current;
    if (!node || !root) return;
    const observer = new IntersectionObserver((entries) => setIsNear(entries.some((entry) => entry.isIntersecting)), { root, rootMargin: '1200px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [root]);
  useEffect(() => {
    if (isNear && inkOn) onNear(page);
  }, [isNear, inkOn, onNear, page]);

  // A PDF page renders while near, at the screen's density (within a pixel budget), and lets go of it when far.
  useEffect(() => {
    if (opened.kind !== 'pdf') return;
    const target = canvas.current;
    if (!target) return;
    if (!isNear) {
      target.width = 0;
      target.height = 0;
      return;
    }
    let live = true;
    let cancel = () => {};
    void opened.doc
      .getPage(page + 1)
      .then((pdfPage) => {
        if (!live) return;
        setDrawn(false);
        const viewport = pdfPage.getViewport({ scale: scale * renderDensity(size, scale, window.devicePixelRatio || 1) });
        target.width = Math.floor(viewport.width);
        target.height = Math.floor(viewport.height);
        const task = pdfPage.render({ canvas: target, viewport });
        cancel = () => task.cancel();
        return task.promise.then(() => {
          if (live) setDrawn(true);
        });
      })
      .catch(() => undefined);
    return () => {
      live = false;
      cancel();
    };
  }, [opened, isNear, page, scale, size]);

  const frameShown = inkOn && elements !== null && (isNear || kept);
  return (
    <div
      ref={holder}
      data-file-page={page}
      style={{ position: 'relative', width: size.width * scale, height: size.height * scale, margin: `0 auto ${GAP}px`, background: '#ffffff', boxShadow: '0 1px 3px rgba(0, 0, 0, 0.4)' }}>
      {opened.kind === 'pdf' ? (
        <canvas ref={canvas} role="img" aria-label={`Page ${page + 1}`} style={{ display: 'block', width: '100%', height: '100%' }} />
      ) : (
        <img src={opened.url} alt="" draggable={false} style={{ display: 'block', width: '100%', height: '100%' }} />
      )}
      {opened.kind === 'pdf' && isNear && !drawn ? <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8a8a8e', font: '13px -apple-system, system-ui, sans-serif' }}>Loading page {page + 1}…</span> : null}
      {frameShown ? <InkLayer.Frame id={frameId} elements={elements} onChange={(changed, meta) => onChange(page, changed, meta.input)} size={size} screenWidth scheme="light" /> : null}
    </div>
  );
});
