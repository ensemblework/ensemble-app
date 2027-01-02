import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { AppState } from 'react-native';

import type { DrawingTarget, StoredElement } from '@/api/hub/drawing';
import type { DrawingSync, SaveStatus } from '@/api/hub/drawing-sync';
import { useModuleOn } from '@/api/hub/shell';
import { noteDevicePen, useDeviceDrawingTools, useDeviceDrawingToolsOn, useDevicePen } from '@/stores/drawing-tools';
import type { DrawingBackground } from '@/vendor/shared/drawing-backgrounds';
import type { PageTarget } from '@/api/hub/pages';
import { fingerDrawsFor, PALM_AFTER_PEN_MS } from '@/dom/ink-host/pen-input';
import type { InkElementJson, InkModeName, PageEditorHandle, PageInkCommand, PageInkState } from '@/dom/page-editor/commands';
import { haptics } from '@/utils/haptics';

import { showPagesSnackbar } from './pages-snackbar';
import { useDrawingSyncInstance } from './use-whiteboard-sync';

/**
 * Pen ink on a page or a task's page (docs/SYSTEM_DESIGN.md §3, "Pen ink on a page"), the native side: the page's
 * `DrawingSync` (outbox, one write at a time, `drawing.changed` catch-up), the ink's mode, and the tool state the
 * editor reports for the native tool row. The editor's web view draws the ink (src/dom/page-editor/page-ink.tsx).
 * With the `drawings` module off, or no editor on the screen, there is no sync and no read.
 */

/**
 * The ink's mode: a pen draws whenever the page can be written; Draw lets a finger draw too; read only, or with
 * drawing tools hidden on this device, nothing draws and a pen is a finger (it scrolls, selects and types).
 */
export function inkModeFor(editable: boolean, draw: boolean, tools = true): InkModeName {
  if (!editable || !tools) return 'off';
  return draw ? 'draw' : 'pen';
}

/** The page's drawing target: a task's page is reached by the task's id, as on the web. */
export function inkTargetFor(target: PageTarget): DrawingTarget {
  return { kind: target.kind, id: target.id };
}

/** The canvas key the editor's ink frame is known by (the web's `canvasKey`). */
export function inkFrameId(target: PageTarget): string {
  return `${target.kind}:${target.id}:0`;
}

/** The most of the page's ink one message into the web view carries; a bigger page goes in parts. */
export const INK_PART_BYTES = 500_000;
/** Until the editor says the page's ink has landed, it is sent again this long after (then longer). */
export const INK_RESEND_MS = [1_000, 2_000, 5_000];
/** Sends of one ask before the page says its ink couldn't be shown (about 18 s), with Try again. */
export const INK_SEND_TRIES = 5;
export const INK_LOAD_FAILED = "Ink couldn't be shown on this page.";

/** The page's live strokes in parts of about `bytes` each (tombstones stay out: the editor never shows them). */
export function inkParts(elements: readonly StoredElement[], bytes = INK_PART_BYTES): InkElementJson[][] {
  const parts: InkElementJson[][] = [[]];
  let size = 0;
  for (const element of elements) {
    if (element.isDeleted) continue;
    const weight = JSON.stringify(element).length;
    if (size > 0 && size + weight > bytes) {
      parts.push([]);
      size = 0;
    }
    parts.at(-1)!.push(element as InkElementJson);
    size += weight;
  }
  return parts;
}

/**
 * Whether the editor needs the page's ink whole when it says it is ready: when it is an editor this page has not
 * seen (`instance`, new on its first start, after iOS reloaded its web view, and after Try again: each starts with
 * no ink). The same editor ready again (a new version of the text from another device or Reload after a conflict,
 * made again by TipTap) keeps the ink it has, its undo and a stroke in progress.
 */
export function wholeInkOnReady(started: ReadonlySet<string>, instance: string): boolean {
  return !started.has(instance);
}

const NO_STATUS = 'none';

export function usePageInk(options: { target: PageTarget; editable: boolean; hasEditor: boolean; scope: string | null; editor: RefObject<PageEditorHandle | null> }) {
  const { target, editable, hasEditor, scope, editor } = options;
  const drawings = useModuleOn('drawings');
  // Drawing tools hidden on this device: the ink still shows (view only), and nothing starts it here.
  const tools = useDeviceDrawingToolsOn();
  const pencilTypes = useDeviceDrawingTools((device) => device.pencilTypes);
  const eraseMode = useDeviceDrawingTools((device) => device.eraseMode);
  const eraserSize = useDeviceDrawingTools((device) => device.eraserSize);
  // Pencil only, and whether a pen was ever used on this device (a new page's web view knows it from the start).
  const { pencilOnly, penSeen } = useDevicePen();
  // No editor on the screen (a task with notes only): nothing to show ink in, so nothing is read.
  const syncTarget = useMemo(() => (drawings && hasEditor ? inkTargetFor(target) : null), [drawings, hasEditor, target]);
  const lastInput = useRef<'pen' | 'pointer' | undefined>(undefined);

  // The page's ink goes to the editor whole (in parts, acknowledged) when it starts, after a reload, and when the
  // sync read the page again; only what changed otherwise.
  const [wanted, setWanted] = useState(0);
  const askWhole = useCallback(() => setWanted((count) => count + 1), []);
  const sync = useDrawingSyncInstance(syncTarget, scope, {
    onRemote: (elements) => editor.current?.inkApply(elements as InkElementJson[]),
    onReset: () => askWhole(),
    onRefused: (refusals) => {
      editor.current?.inkDrop(refusals.map((refusal) => refusal.id));
      haptics.error();
      showPagesSnackbar(`Couldn't keep that ink. ${refusals[0]?.reason ?? ''}`.trim());
    },
    lastInput: () => lastInput.current,
  });
  // What the page shows of the sync: whether it has read the page, and its save status. Not every stroke.
  const summary = useSyncExternalStore(
    sync?.subscribe ?? noSubscribe,
    () => (sync ? summaryOf(sync) : NO_STATUS),
    () => NO_STATUS,
  );
  const [loadedText, statusText, ...reasonParts] = summary.split('|');
  // The page's background (the paper behind its ink), as stored or as chosen here and being saved.
  const background = useSyncExternalStore(
    sync?.subscribe ?? noSubscribe,
    () => (sync ? sync.getSnapshot().background : 'none'),
    () => 'none' as const,
  );
  const setBackground = useCallback(
    (kind: DrawingBackground) => {
      if (!sync) return;
      sync.setBackground(kind).catch((error: unknown) => {
        haptics.error();
        showPagesSnackbar(`Couldn't change the background.${error instanceof Error && error.message ? ` ${error.message}` : ''}`);
      });
    },
    [sync],
  );
  const loaded = loadedText === 'loaded';
  const status = statusText as SaveStatus;
  const reason = reasonParts.join('|') || null;

  // Each reason to send the ink whole (the editor started, the sync read the page again, a new sync, Try again) is
  // one ask; each send of it is a generation (`askFrom` is the ask's first). The editor acknowledges each generation
  // it put together; any of the current ask's ends it. An ack never sends: only a new ask or the resend timer does.
  const generation = useRef(0);
  const askFrom = useRef(1);
  const acked = useRef(0);
  const [resendDue, setResendDue] = useState(0);
  // The ask whose sends ran out unanswered (the page says so, with Try again).
  const [failed, setFailed] = useState<{ sync: DrawingSync; wanted: number } | null>(null);
  const resend = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attempt = useRef(0);
  const sentFor = useRef({ sync: null as DrawingSync | null, wanted: -1 });
  useEffect(() => {
    const clear = () => {
      if (resend.current) clearTimeout(resend.current);
      resend.current = null;
    };
    if (!sync || !loaded || wanted === 0) return clear;
    if (sentFor.current.sync !== sync || sentFor.current.wanted !== wanted) {
      sentFor.current = { sync, wanted };
      attempt.current = 0;
      askFrom.current = generation.current + 1;
    }
    // Done for this ask: the editor has the page's ink.
    if (acked.current >= askFrom.current) return clear;
    const ask = askFrom.current;
    generation.current += 1;
    const mine = generation.current;
    const parts = inkParts(sync.getSnapshot().elements);
    parts.forEach((elements, part) => editor.current?.inkLoad({ ask, generation: mine, part, parts: parts.length, elements }));
    // Not acknowledged in time (the web view's handle was not there yet, or it restarted): send it again, a few
    // times, then say so.
    clear();
    resend.current = setTimeout(() => {
      resend.current = null;
      if (acked.current >= ask) return;
      if (attempt.current + 1 >= INK_SEND_TRIES) {
        setFailed({ sync, wanted });
        return;
      }
      attempt.current += 1;
      setResendDue((count) => count + 1);
    }, INK_RESEND_MS[Math.min(attempt.current, INK_RESEND_MS.length - 1)]);
    return clear;
  }, [sync, loaded, wanted, resendDue, editor]);
  const onInkLoaded = useCallback((loadedGeneration: number) => {
    if (loadedGeneration <= acked.current) return;
    acked.current = loadedGeneration;
    // An earlier ask's answer changes nothing: the current one is still sent until it is answered.
    if (loadedGeneration < askFrom.current) return;
    if (resend.current) clearTimeout(resend.current);
    resend.current = null;
    setFailed(null);
  }, []);
  const inkLoadFailed = Boolean(sync && failed && failed.sync === sync && failed.wanted === wanted);

  // The editors (by instance) that said they are ready on this page.
  const started = useRef(new Set<string>());
  // Draw is on for one sync: the ink going (drawings turned off, the editor gone) ends it, and a new sync starts with
  // it off, so it never comes back by itself and holds the page still.
  const [drawFor, setDrawFor] = useState<DrawingSync | null>(null);
  const [state, setState] = useState<PageInkState | null>(null);
  const [busy, setBusy] = useState(false);
  const busyNow = useRef(false);
  // Palm rejection on the native side: just after a stroke ends the page does not scroll yet, so the hand that held
  // the pen does not move it.
  const [settling, setSettling] = useState(false);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
    },
    [],
  );
  const onEditorReady = useCallback(
    (instance: string) => {
      if (!wholeInkOnReady(started.current, instance)) return;
      started.current.add(instance);
      // An editor that started afresh holds no stroke in progress (the same one ready again may: it keeps it).
      busyNow.current = false;
      setBusy(false);
      askWhole();
    },
    [askWhole],
  );
  // A new sync (another page, drawings turned on again): its ink goes whole.
  useEffect(() => {
    if (sync && started.current.size > 0) askWhole();
  }, [sync, askWhole]);

  const active = Boolean(sync);
  // Draw holds nothing on a read-only page, and ends with the ink (or the device's drawing tools): the page scrolls again.
  const drawing = Boolean(sync && drawFor === sync && editable && tools);
  const setDraw = useCallback((on: boolean) => setDrawFor(on ? sync : null), [sync]);
  const mode = inkModeFor(editable, drawing, tools);
  // Leaving the app ends any stroke: nothing is held still after it.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', () => {
      busyNow.current = false;
      setBusy(false);
    });
    return () => subscription.remove();
  }, []);

  const onInk = useCallback(
    (changed: InkElementJson[], input: 'pen' | 'pointer') => {
      lastInput.current = input;
      sync?.update(changed as unknown as StoredElement[]);
    },
    [sync],
  );
  const onInkState = useCallback((next: PageInkState) => {
    noteDevicePen(next.penSeen);
    setState(next);
  }, []);
  const onInkBusy = useCallback((next: boolean) => {
    if (busyNow.current && !next) {
      if (settleTimer.current) clearTimeout(settleTimer.current);
      setSettling(true);
      settleTimer.current = setTimeout(() => setSettling(false), PALM_AFTER_PEN_MS);
    }
    busyNow.current = next;
    setBusy(next);
  }, []);
  const onInkMode = useCallback((next: InkModeName) => setDraw(next === 'draw'), [setDraw]);
  const command = useCallback((next: PageInkCommand) => editor.current?.inkCommand(next), [editor]);

  // `writes`: an editable page keeps others' marks on its words as the text changes, also with drawing tools hidden here.
  const ink = useMemo(
    () => (active ? { frameId: inkFrameId(target), mode, pencilTypes, pencilOnly, penSeen, eraseMode, eraserSize, writes: editable, paper: background } : null),
    [active, target, mode, pencilTypes, pencilOnly, penSeen, eraseMode, eraserSize, editable, background],
  );
  // A finger draws only in Draw, and with Pencil only off once a pen was seen: otherwise it scrolls the page.
  const fingerDraws = fingerDrawsFor({ pencilOnly, penSeen: penSeen || Boolean(state?.penSeen), draw: mode === 'draw' });
  // The tool row shows once a pen has touched this page, or while Draw is on (never with the device's tools hidden).
  const toolsShown = Boolean(active && editable && tools && state && (state.penSeen || mode === 'draw'));
  const shownStatus: SaveStatus | null = active && loaded ? status : null;

  return {
    active,
    /** Drawing can start here: ink is on, the page can be written, and this device shows drawing tools. */
    tools: active && editable && tools,
    /** The page's background, and choosing one (an editable page with ink on; the person is told if it fails). */
    background,
    setBackground: active && editable ? setBackground : null,
    ink,
    mode,
    draw: drawing,
    setDraw,
    state,
    busy: active && busy,
    /** The page scrolls: no stroke in progress or just ended, and a finger isn't drawing (Draw with Pencil only off). */
    scrollable: !(active && (busy || settling)) && !(active && fingerDraws),
    toolsShown,
    status: shownStatus,
    reason,
    loadFailed: inkLoadFailed,
    retryLoad: askWhole,
    onInk,
    onInkState,
    onInkBusy,
    onInkMode,
    onInkLoaded,
    onEditorReady,
    command,
  };
}

const noSubscribe = () => () => {};

/** The part of the sync's snapshot the page re-renders for, as one string (so a stroke that changes nothing else is free). */
function summaryOf(sync: DrawingSync): string {
  const snapshot = sync.getSnapshot();
  return `${snapshot.loaded ? 'loaded' : 'loading'}|${snapshot.status}|${snapshot.reason ?? ''}`;
}
