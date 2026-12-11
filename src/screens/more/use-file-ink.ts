import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { AppState, Platform } from 'react-native';

import { config } from '@/api/config';
import type { DrawApi, StoredElement } from '@/api/hub/drawing';
import { watchDrawings } from '@/api/hub/drawing-notices';
import { memoryOutbox, type Outbox } from '@/api/hub/drawing-outbox';
import { deviceOutbox } from '@/api/hub/drawing-outbox-store';
import { DrawingSync, type SaveStatus } from '@/api/hub/drawing-sync';
import type { InkElementJson } from '@/dom/page-editor/commands';
import type { FileAnnotateHandle } from '@/dom/file-annotate/file-annotate';
import type { PageSize } from '@/dom/file-annotate/file-pages';
import { haptics } from '@/utils/haptics';

import { showPagesSnackbar } from '../pages/pages-snackbar';

/**
 * A file's ink on the annotation screen (docs/SYSTEM_DESIGN.md §3, "File annotation"), the native side: one
 * `DrawingSync` per page of the file (outbox, one write at a time, `drawing.changed` catch-up), started when the
 * page first comes near in the web view and kept until the screen closes, so undo and unsent marks reach pages out
 * of view. The web view draws the ink (src/dom/file-annotate): a page's ink goes to it whole once the sync has read
 * the page (and again after the web view restarts), then only what changed.
 */

type Entry = { sync: DrawingSync; sentTo: string | null; release: () => void };

/** Which save status the screen shows when pages differ: the one that needs the person most. */
const WORST: readonly SaveStatus[] = ['failed', 'off', 'device', 'saving', 'saved'];

/** Mock mode and the web preview keep unsent changes for as long as the app runs. */
let memoryOnly: Outbox | null = null;

export type FileInkSummary = {
  status: SaveStatus;
  reason: string | null;
  /** Pages whose ink could not be read: they take no ink until it is (Try again). */
  loadFailed: boolean;
  /** The file changed after its marks were made (the hub's `sourceChanged`), and it has marks: they may not line up. */
  changed: boolean;
};

const SAVED: FileInkSummary = { status: 'saved', reason: null, loadFailed: false, changed: false };

type PageSnapshot = { loaded: boolean; status: SaveStatus; reason: string | null; document?: { sourceChanged?: boolean } | null; elements?: readonly StoredElement[] };

/** The screen's status from each page's sync snapshot. */
export function summarise(snapshots: readonly PageSnapshot[]): FileInkSummary {
  let worst: { status: SaveStatus; reason: string | null } = SAVED;
  let loadFailed = false;
  let sourceChanged = false;
  let inked = false;
  for (const snapshot of snapshots) {
    if (!snapshot.loaded && snapshot.reason) loadFailed = true;
    if (!snapshot.loaded) continue;
    if (snapshot.document?.sourceChanged) sourceChanged = true;
    if (snapshot.elements?.some((element) => !element.isDeleted)) inked = true;
    if (WORST.indexOf(snapshot.status) < WORST.indexOf(worst.status)) worst = snapshot;
  }
  return { status: worst.status, reason: worst.reason, loadFailed, changed: sourceChanged && inked };
}

/** What the web view shows of a page's ink: its live strokes (tombstones stay out). */
export function liveInk(elements: readonly StoredElement[]): InkElementJson[] {
  return elements.filter((element) => !element.isDeleted) as unknown as InkElementJson[];
}

export function useFileInk(options: { fileId: string; scope: string | null; on: boolean; api: DrawApi; editor: RefObject<FileAnnotateHandle | null> }) {
  const { fileId, scope, on, api, editor } = options;
  const entries = useRef(new Map<number, Entry>());
  const asked = useRef(new Set<number>());
  const sizes = useRef<PageSize[] | undefined>(undefined);
  const instance = useRef<string | null>(null);
  const lastInput = useRef<'pen' | 'pointer' | undefined>(undefined);
  const [summary, setSummary] = useState<FileInkSummary>(SAVED);

  const refresh = useCallback(() => {
    const next = summarise([...entries.current.values()].map((entry) => entry.sync.getSnapshot()));
    setSummary((now) => (now.status === next.status && now.reason === next.reason && now.loadFailed === next.loadFailed && now.changed === next.changed ? now : next));
  }, []);

  /** The page's ink, whole, to the web view as it is now, once per web view. */
  const sendWhole = useCallback(
    (page: number, entry: Entry) => {
      const snapshot = entry.sync.getSnapshot();
      if (!instance.current || entry.sentTo === instance.current || !snapshot.loaded || !editor.current) return;
      entry.sentTo = instance.current;
      editor.current.inkReset(page, liveInk(snapshot.elements));
    },
    [editor],
  );

  const start = useCallback(
    (page: number) => {
      const existing = entries.current.get(page);
      if (existing) {
        sendWhole(page, existing);
        return;
      }
      if (!scope) return;
      // Until the page's ink is in the web view, changes wait: they go with it whole.
      const shown = () => entry.sentTo !== null && entry.sentTo === instance.current;
      const sync = new DrawingSync({
        target: { kind: 'file', id: fileId },
        pageIndex: page,
        pageSizes: () => sizes.current,
        scope,
        api,
        // The web preview has no SQLite worker: it keeps unsent changes in memory, as mock mode does.
        outbox: config.useMocks || Platform.OS === 'web' ? (memoryOnly ??= memoryOutbox()) : deviceOutbox,
        onRemote: (elements) => {
          if (shown()) editor.current?.inkApply(page, elements as unknown as InkElementJson[]);
        },
        onReset: (elements) => {
          if (shown()) editor.current?.inkReset(page, liveInk(elements));
        },
        onRefused: (refusals) => {
          if (shown()) editor.current?.inkDrop(page, refusals.map((refusal) => refusal.id));
          haptics.error();
          showPagesSnackbar(`Couldn't keep that ink on page ${page + 1}. ${refusals[0]?.reason ?? ''}`.trim());
        },
        lastInput: () => lastInput.current,
      });
      const entry: Entry = { sync, sentTo: null, release: () => {} };
      const unsubscribe = sync.subscribe(() => {
        sendWhole(page, entry);
        refresh();
      });
      const unwatch = watchDrawings(sync);
      entry.release = () => {
        unsubscribe();
        unwatch();
        // What waits is sent now; anything still unsent stays in the outbox for the next time.
        void sync.flush().finally(() => sync.dispose());
      };
      entries.current.set(page, entry);
      void sync.load();
    },
    [api, editor, fileId, refresh, scope, sendWhole],
  );

  /** The web view asked for a page's ink (the page came near). */
  const pageNear = useCallback(
    (page: number) => {
      asked.current.add(page);
      if (on) start(page);
    },
    [on, start],
  );

  // Pages asked for before the account was known (or with ink not yet on) start once it is.
  useEffect(() => {
    if (!on || !scope) return;
    for (const page of asked.current) start(page);
  }, [on, scope, start]);

  // The screen closes (or the file, account or server changes): every page's sync sends what waits and stops.
  useEffect(() => {
    const kept = entries.current;
    return () => {
      for (const entry of kept.values()) entry.release();
      kept.clear();
    };
  }, [fileId, scope, api]);

  // Back to the front: catch up and send what waits; to the background: send what waits.
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      for (const { sync } of entries.current.values()) {
        if (state === 'active') sync.resume();
        else if (state === 'background') void sync.flush();
      }
    });
    return () => listener.remove();
  }, []);

  /** The web view (re)started: every page's ink goes to it again as it asks. */
  const ready = useCallback((next: string) => {
    instance.current = next;
    asked.current.clear();
  }, []);

  /** The file opened in the web view: its pages' sizes, for the drawing the first stroke makes. */
  const opened = useCallback((pages: PageSize[]) => {
    sizes.current = pages;
  }, []);

  const ink = useCallback((page: number, changed: InkElementJson[], input: 'pen' | 'pointer') => {
    lastInput.current = input;
    entries.current.get(page)?.sync.update(changed as unknown as StoredElement[]);
  }, []);

  /** Try again for pages whose ink could not be read. */
  const retryLoad = useCallback(() => {
    for (const { sync } of entries.current.values()) if (!sync.getSnapshot().loaded) void sync.load();
  }, []);

  return useMemo(() => ({ summary, ready, opened, pageNear, ink, retryLoad }), [summary, ready, opened, pageNear, ink, retryLoad]);
}
