import { useCallback, useMemo, useRef, useState } from 'react';

import type { StoredElement } from '@/api/hub/drawing';
import type { DrawingSync, SaveStatus } from '@/api/hub/drawing-sync';
import { useModuleOn } from '@/api/hub/shell';
import { noteDevicePen, useDeviceDrawingToolsOn } from '@/stores/drawing-tools';
import type { DrawingBackground } from '@/vendor/shared/drawing-backgrounds';
import type { DiagramInkCommand } from '@/dom/diagram/diagram-canvas';
import type { InkElementJson, InkModeName, PageInkCommand, PageInkState } from '@/dom/page-editor/commands';
import { haptics } from '@/utils/haptics';

import { showPagesSnackbar } from '../pages/pages-snackbar';
import { useDrawingSync } from '../pages/use-whiteboard-sync';

/**
 * Pen ink on a diagram (docs/SYSTEM_DESIGN.md §3, "Diagrams"), the native side: the diagram's `DrawingSync`
 * (target kind `diagram`: outbox, one write at a time, `drawing.changed` catch-up), its live strokes for the
 * canvas, the ink's mode (a pen always draws; Draw lets a finger draw too), and the tool state the canvas reports
 * for the native tool row. With the `drawings` module off there is no sync: the picture shows the ink instead.
 */

/** The canvas key the diagram's ink frame is known by (the web's `canvasKey`). */
export function diagramFrameId(diagramId: string): string {
  return `diagram:${diagramId}:0`;
}

/** The live strokes the canvas shows (tombstones stay out: it never draws them). */
export function liveInk(elements: readonly StoredElement[]): InkElementJson[] {
  return elements.filter((element) => !element.isDeleted) as unknown as InkElementJson[];
}

export function useDiagramInk({ diagramId, scope }: { diagramId: string; scope: string | null }) {
  const drawings = useModuleOn('drawings');
  // Drawing tools hidden on this device: the diagram's ink still shows, and a pen scrolls as a finger does.
  const tools = useDeviceDrawingToolsOn();
  const target = useMemo(() => (drawings ? { kind: 'diagram' as const, id: diagramId } : null), [drawings, diagramId]);
  const lastInput = useRef<'pen' | 'pointer' | undefined>(undefined);

  // Commands for the canvas, numbered so the same one twice runs twice.
  const [command, setCommand] = useState<{ seq: number; command: DiagramInkCommand } | null>(null);
  const seq = useRef(0);
  const send = useCallback((next: DiagramInkCommand) => {
    seq.current += 1;
    setCommand({ seq: seq.current, command: next });
  }, []);

  const { sync, snapshot } = useDrawingSync(target, scope, {
    // The sync read the diagram's ink again: the canvas takes it whole.
    onReset: () => send({ type: 'reset' }),
    onRefused: (refusals) => {
      send({ type: 'drop', ids: refusals.map((refusal) => refusal.id) });
      haptics.error();
      showPagesSnackbar(`Couldn't keep that ink. ${refusals[0]?.reason ?? ''}`.trim());
    },
    lastInput: () => lastInput.current,
  });
  const elements = useMemo(() => liveInk(snapshot.elements), [snapshot.elements]);

  // Draw is on for one sync: the ink going ends it, so it never comes back by itself.
  const [drawFor, setDrawFor] = useState<DrawingSync | null>(null);
  const draw = Boolean(sync && drawFor === sync && tools);
  const setDraw = useCallback((on: boolean) => setDrawFor(on ? sync : null), [sync]);
  // A stroke drawn before the diagram's ink is known would never be sent: nothing draws until then.
  const ready = Boolean(sync && snapshot.loaded);
  const mode: InkModeName = !ready || !tools ? 'off' : draw ? 'draw' : 'pen';

  const [state, setState] = useState<PageInkState | null>(null);
  const [busy, setBusy] = useState(false);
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
  const onInkBusy = useCallback((next: boolean) => setBusy(next), []);
  const onInkMode = useCallback((next: InkModeName) => setDraw(next === 'draw'), [setDraw]);
  const commandRow = useCallback((next: PageInkCommand) => send(next), [send]);

  const ink = useMemo(() => (ready ? { frameId: diagramFrameId(diagramId), elements } : null), [ready, diagramId, elements]);
  // The tool row shows once a pen has touched the diagram, or while Draw is on.
  const toolsShown = Boolean(ready && tools && state && (state.penSeen || mode === 'draw'));
  const status: SaveStatus | null = ready ? snapshot.status : null;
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

  return {
    /** The drawings module is on: the app draws the diagram's ink itself. */
    drawings,
    active: Boolean(sync),
    ready,
    /** Drawing can start here: the ink is read and this device shows drawing tools. */
    tools: ready && tools,
    /** The diagram's background, and choosing one once its ink is read (the person is told if it fails). */
    background: snapshot.background,
    setBackground: ready ? setBackground : null,
    /** The ink could not be read yet (offline, a server error, drawing off): why. */
    reason: snapshot.loaded ? null : snapshot.reason,
    retry: () => void sync?.load(),
    ink,
    mode,
    draw,
    setDraw,
    state,
    busy: ready && busy,
    toolsShown,
    status,
    statusReason: snapshot.reason,
    command,
    send: commandRow,
    onInk,
    onInkState,
    onInkBusy,
    onInkMode,
  };
}
