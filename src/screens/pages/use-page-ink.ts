import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';

import type { DrawingTarget, StoredElement } from '@/api/hub/drawing';
import type { SaveStatus } from '@/api/hub/drawing-sync';
import { useModuleOn } from '@/api/hub/shell';
import type { PageTarget } from '@/api/hub/pages';
import type { InkElementJson, InkModeName, PageEditorHandle, PageInkCommand, PageInkState } from '@/dom/page-editor/commands';
import { haptics } from '@/utils/haptics';

import { showPagesSnackbar } from './pages-snackbar';
import { useDrawingSync } from './use-whiteboard-sync';
import { useWhiteboardPen } from './whiteboard-pen';

/**
 * Pen ink on a page or a task's page (docs/SYSTEM_DESIGN.md §3, "Pen ink on a page"), the native side: the page's
 * `DrawingSync` (outbox, one write at a time, `drawing.changed` catch-up), the ink's mode, and the tool state the
 * editor reports for the native tool row. The editor's web view draws the ink (src/dom/page-editor/page-ink.tsx).
 * With the `drawings` module off there is no sync, no read and no ink in the editor at all.
 */

/** The ink's mode: a pen draws whenever the page can be written; Draw lets a finger draw too; read only, nothing draws. */
export function inkModeFor(editable: boolean, draw: boolean): InkModeName {
  if (!editable) return 'off';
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

/**
 * When the editor gets the page's ink whole: once the sync has read it and the editor has said it is ready (its
 * handle exists only then), and again each time the editor says so (iOS reloaded its web view). Later changes go
 * as they come (`inkApply`), never the whole page again.
 */
export function wholeInkDue(input: { loaded: boolean; readyCount: number; sentFor: number }): boolean {
  return input.loaded && input.readyCount > 0 && input.sentFor !== input.readyCount;
}

/** The handle's ink methods exist only once the editor's web view has registered them. */
function inkMethods(handle: PageEditorHandle | null): PageEditorHandle | null {
  return handle && typeof handle.inkReset === 'function' ? handle : null;
}

export function usePageInk(options: { target: PageTarget; editable: boolean; scope: string | null; editor: RefObject<PageEditorHandle | null> }) {
  const { target, editable, scope, editor } = options;
  const drawings = useModuleOn('drawings');
  const syncTarget = useMemo(() => (drawings ? inkTargetFor(target) : null), [drawings, target]);
  const penUsed = useWhiteboardPen((state) => state.used);
  const setPenUsed = useWhiteboardPen((state) => state.setUsed);
  const lastInput = useRef<'pen' | 'pointer' | undefined>(undefined);

  const { sync, snapshot } = useDrawingSync(syncTarget, scope, {
    onRemote: (elements) => inkMethods(editor.current)?.inkApply(elements as InkElementJson[]),
    onReset: (elements) => inkMethods(editor.current)?.inkReset(elements as InkElementJson[]),
    onRefused: (refusals) => {
      inkMethods(editor.current)?.inkDrop(refusals.map((refusal) => refusal.id));
      haptics.error();
      showPagesSnackbar(`Couldn't keep that ink. ${refusals[0]?.reason ?? ''}`.trim());
    },
    lastInput: () => lastInput.current,
  });

  // The editor said it is ready (each start counts): it gets the page's ink whole once the sync has it.
  const [readyCount, setReadyCount] = useState(0);
  const sentFor = useRef(0);
  const sentSync = useRef<unknown>(null);
  useEffect(() => {
    // Another sync (the page changed): its ink goes whole again.
    if (sentSync.current !== sync) {
      sentSync.current = sync;
      sentFor.current = 0;
    }
    if (!wholeInkDue({ loaded: snapshot.loaded, readyCount, sentFor: sentFor.current })) return;
    const handle = inkMethods(editor.current);
    if (!handle) return;
    sentFor.current = readyCount;
    handle.inkReset(snapshot.elements as InkElementJson[]);
  }, [sync, snapshot.loaded, snapshot.elements, readyCount, editor]);
  const onEditorReady = useCallback(() => setReadyCount((count) => count + 1), []);

  const [draw, setDraw] = useState(false);
  const mode = inkModeFor(editable, draw);
  const [state, setState] = useState<PageInkState | null>(null);
  const [busy, setBusy] = useState(false);

  const onInk = useCallback(
    (changed: InkElementJson[], input: 'pen' | 'pointer') => {
      lastInput.current = input;
      sync?.update(changed as unknown as StoredElement[]);
    },
    [sync],
  );
  const onInkState = useCallback(
    (next: PageInkState) => {
      setState(next);
      if (next.penSeen && !penUsed) setPenUsed();
    },
    [penUsed, setPenUsed],
  );
  const onInkBusy = useCallback((next: boolean) => setBusy(next), []);
  const onInkMode = useCallback((next: InkModeName) => setDraw(next === 'draw'), []);
  const command = useCallback((next: PageInkCommand) => inkMethods(editor.current)?.inkCommand(next), [editor]);

  const active = Boolean(syncTarget && scope);
  const ink = useMemo(() => (active ? { frameId: inkFrameId(target), mode, penFirst: penUsed } : null), [active, target, mode, penUsed]);
  // The tool row shows once a pen has touched the page, or while Draw is on.
  const toolsShown = Boolean(active && editable && state && (state.penSeen || mode === 'draw'));
  const status: SaveStatus | null = active && snapshot.loaded ? snapshot.status : null;

  return { active, ink, mode, draw, setDraw, state, busy, toolsShown, status, reason: snapshot.reason, onInk, onInkState, onInkBusy, onInkMode, onEditorReady, command };
}
