import { ApiError } from '../client';
import { drawingBackground, type DrawingBackground } from '@/vendor/shared/drawing-backgrounds';
import {
  BATCH_BYTES,
  BATCH_MAX_ELEMENTS,
  canvasKey,
  dedupeById,
  orderElements,
  sameVersion,
  storedCanvasKeys,
  wins,
  type DrawApi,
  type DrawingChangedNotice,
  type DrawingDocument,
  type DrawingPageView,
  type DrawingTarget,
  type DrawingTargetInfo,
  type Refusal,
  type StoredElement,
  type Versioned,
} from './drawing';
import { OUTBOX_MAX_AGE_MS, type Outbox } from './drawing-outbox';
import { tidyForSave } from './drawing-tidy';

/**
 * The sync of one drawing's ink on the phone (a whiteboard's, or a page's: `target`), the web's `DrawingSync`
 * (ensemblework/ensemble, apps/hub-web/lib/draw/sync.ts): the elements, what this phone changed and has not
 * had confirmed, and the save status. Native owns it; the canvas (a DOM component: the whiteboard, or the page
 * editor's ink layer) only shows what it is given and hands back what the person changed. Changes go to the outbox first, then to the server a
 * quarter second later, one request at a time. Other devices' changes arrive as `drawing.changed` notices
 * and are fetched with `?since=`.
 */

export type SaveStatus = 'saving' | 'saved' | 'device' | 'failed' | 'off';

export const SAVE_LABELS: Readonly<Record<SaveStatus, string>> = {
  saving: 'Saving',
  saved: 'Saved',
  device: 'Saved on this device',
  failed: "Couldn't save",
  off: 'Drawing is turned off in this space',
};

export type SyncSnapshot = {
  loaded: boolean;
  status: SaveStatus;
  /** Why saving stopped or waits, in the server's words. */
  reason: string | null;
  /** Every element known here, tombstones included, in z-order. */
  elements: readonly StoredElement[];
  /** The page seq this phone has applied. */
  seq: number;
  document: DrawingDocument | null;
  page: DrawingPageView | null;
  /** The paper behind the ink, as stored on the document (or as chosen here and being saved). */
  background: DrawingBackground;
  /** The latest refusals, with why. */
  refused: readonly Refusal[];
  /** This phone's changes that lost to newer edits made elsewhere. */
  replaced: number;
  /** Changes not confirmed by the server yet. */
  unsent: number;
  /** Saving stopped for good (no access any more, or the board was removed). */
  stopped: boolean;
  /** The outbox could not be written: unsent marks would be lost with the app. */
  outboxFailed: boolean;
};

export type SyncOptions = {
  /** Whose drawing: a whiteboard, or a page, a task's page, a project page, meeting notes or a file. */
  target: DrawingTarget;
  /** Which page of a file (its source page); 0 for every other target. */
  pageIndex?: number;
  /** A file's page sizes, read when its drawing document is made on the first stroke. */
  pageSizes?: () => { width: number; height: number }[] | undefined;
  /** Account and server: outbox entries never cross scopes. */
  scope: string;
  api: DrawApi;
  outbox: Outbox | null;
  clientId?: string;
  /**
   * Elements the canvas must show as given, replacing its copies by id without an undo step: another
   * device's changes, the server's copy that won, and a refused edit's stored copy (the edit is reverted).
   */
  onRemote?: (elements: StoredElement[]) => void;
  /** The page had to be read again whole: replace what is shown with these. */
  onReset?: (elements: StoredElement[]) => void;
  /** Elements that were never stored and never can be: take them off the canvas and say why. */
  onRefused?: (refusals: Refusal[]) => void;
  sendDelayMs?: number;
  lastInput?: () => 'pen' | 'pointer' | undefined;
  timers?: { set: (run: () => void, ms: number) => unknown; clear: (handle: unknown) => void };
  now?: () => number;
};

const RETRY_MS = [1_000, 3_000, 10_000, 30_000];
/** Reading the outbox may take this long; a store that never answers must not keep the board from opening. */
export const OUTBOX_READ_MS = 5_000;
const PERMANENT = new Set([401, 403, 404, 410]);
/** The API's answer for a feature this space has turned off. */
const MODULE_DENIED = 'Not part of this template.';

export function newDrawingClientId(): string {
  const bytes = new Uint8Array(12);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The outbox key of a whiteboard's canvas (the web's `canvasKey`, so the two read alike). */
export function boardKey(boardId: string): string {
  return canvasKey({ kind: 'whiteboard', id: boardId });
}

/**
 * Whether a `drawing.changed` notice is about this sync's drawing: by its document once that is known (a
 * whiteboard's is the board's own id), else by the target it names (a page's first stroke made elsewhere).
 */
export function noticeIsFor(notice: DrawingChangedNotice, target: DrawingTarget, documentId: string | null): boolean {
  const known = documentId ?? (target.kind === 'whiteboard' ? target.id : null);
  if (known) return notice.documentId === known;
  if (target.kind === 'task') return notice.taskId === target.id;
  return notice.kind === target.kind && notice.id === target.id;
}

export class DrawingSync {
  readonly clientId: string;
  /** The outbox key as the screen names the canvas; `storedKeys` once the target is known. Entries under any are replayed. */
  readonly key: string;
  private storedKeys: string[] = [];
  private readonly elements = new Map<string, StoredElement>();
  private readonly unsent = new Map<string, StoredElement>();
  /** Versions the server refused, so a scene passed again does not resend them. */
  private readonly rejected = new Map<string, Versioned>();
  private readonly listeners = new Set<() => void>();
  private readonly options: Required<Pick<SyncOptions, 'sendDelayMs' | 'timers' | 'now'>> & SyncOptions;
  private snapshot: SyncSnapshot;
  private known = 0;
  private loaded = false;
  private document: DrawingDocument | null = null;
  private paper: DrawingBackground = 'none';
  /** Background choices made here and not answered yet: the server's older value doesn't overwrite them. */
  private choosing = 0;
  private page: DrawingPageView | null = null;
  private refused: Refusal[] = [];
  private replaced = 0;
  private inFlight = false;
  private loading: Promise<void> | null = null;
  private catching: Promise<void> | null = null;
  private catchAgain = false;
  private missed = false;
  private behind = false;
  private timer: unknown = null;
  private retry = 0;
  private error: string | null = null;
  private stopped = false;
  private off = false;
  private outboxFailed = false;
  private disposed = false;

  constructor(options: SyncOptions) {
    this.options = {
      ...options,
      sendDelayMs: options.sendDelayMs ?? 250,
      timers: options.timers ?? { set: (run, ms) => setTimeout(run, ms), clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>) },
      now: options.now ?? Date.now,
    };
    this.clientId = options.clientId ?? newDrawingClientId();
    this.key = canvasKey(options.target, options.pageIndex);
    this.snapshot = this.build();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): SyncSnapshot => this.snapshot;

  private build(): SyncSnapshot {
    return {
      loaded: this.loaded,
      status: this.status(),
      reason: this.stopped || this.off || this.error ? this.error : this.outboxFailed ? 'This device cannot keep unsent changes.' : null,
      elements: orderElements([...this.elements.values()]),
      seq: this.known,
      document: this.document,
      page: this.page,
      background: this.paper,
      refused: this.refused,
      replaced: this.replaced,
      unsent: this.unsent.size,
      stopped: this.stopped,
      outboxFailed: this.outboxFailed,
    };
  }

  /** Where new outbox entries go: the stored target's key once known (one task's page reached as `task` or `page` keeps one key). */
  private get outboxKey(): string {
    return this.storedKeys[0] ?? this.key;
  }

  /** Every key whose entries belong to this canvas (the web's `storedCanvasKeys` and the screen's own). */
  private get outboxKeys(): string[] {
    return [...new Set([...this.storedKeys, this.key])];
  }

  private know(document: DrawingDocument | null, target?: DrawingTargetInfo): void {
    this.setDocument(document);
    if (target) this.storedKeys = storedCanvasKeys(target, this.options.pageIndex);
  }

  /** The document as the server gave it, and the background it says (unless one chosen here is still being saved). */
  private setDocument(document: DrawingDocument | null): void {
    this.document = document;
    if (!this.choosing) this.paper = drawingBackground(document?.background);
  }

  /**
   * Chooses the drawing's background: shown at once, saved with `PATCH` (which makes the document and its page if
   * they are missing), and put back if the server refuses (the promise rejects, for the screen to say so). Other
   * devices hear it through `drawing.changed`.
   */
  async setBackground(background: DrawingBackground): Promise<void> {
    const before = this.paper;
    this.paper = background;
    this.choosing += 1;
    this.emit();
    try {
      const { document, target } = await this.options.api.background(this.options.target, background);
      this.choosing -= 1;
      this.know(document, target);
      this.paper = background;
    } catch (error) {
      this.choosing -= 1;
      if (this.paper === background) this.paper = before;
      this.emit();
      throw error;
    }
    this.emit();
  }

  /** This sync's page of the document: a file's by its source page, any other target's by its place. */
  private pageOf(document: DrawingDocument) {
    const index = this.options.pageIndex ?? 0;
    return this.options.target.kind === 'file' ? document.pages.find((page) => page.sourcePageIndex === index) : document.pages[index];
  }

  /** Runs a host callback; a host that throws must not break saving or catching up. */
  private tell<T>(callback: ((value: T) => void) | undefined, value: T): void {
    try {
      callback?.(value);
    } catch (error) {
      console.error('A drawing host callback failed.', error);
    }
  }

  private status(): SaveStatus {
    if (this.off) return 'off';
    if (this.stopped) return 'failed';
    const waiting = this.unsent.size > 0 || this.inFlight;
    if (this.error && waiting) return this.outboxFailed || !this.options.outbox ? 'failed' : 'device';
    if (waiting) return 'saving';
    return 'saved';
  }

  private emit(): void {
    if (this.disposed) return;
    this.snapshot = this.build();
    for (const listener of this.listeners) listener();
  }

  /** Reads the board's ink, replays this device's outbox over it with the merge rule, and sends what is left. */
  load(): Promise<void> {
    this.loading ??= this.read().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async read(): Promise<void> {
    const { api, target, outbox, scope } = this.options;
    try {
      const { document, target: stored } = await api.document(target);
      this.know(document, stored);
      const page = document ? this.pageOf(document) : undefined;
      if (page) {
        const read = await api.page(target, page.id);
        this.setDocument(read.document);
        this.page = read.page;
        this.known = Math.max(this.known, read.seq);
        if (this.loaded) this.applyRemote(read.elements);
        else for (const element of read.elements) this.elements.set(element.id, element);
      }
    } catch (error) {
      this.fail(error);
      this.emit();
      return;
    }
    this.error = null;
    this.retry = 0;
    if (outbox && !this.loaded) {
      try {
        const entries = await this.listOutbox(outbox, scope);
        const cutoff = this.options.now() - OUTBOX_MAX_AGE_MS;
        const lost: Versioned[] = [];
        for (const entry of entries) {
          // Past 30 days an entry is no longer replayed (the web offers it as a download; the phone drops it).
          if (entry.savedAt < cutoff) {
            lost.push(entry.element);
            continue;
          }
          const server = this.elements.get(entry.id);
          if (server && !wins(entry.element, server)) {
            if (!sameVersion(server, entry.element)) this.replaced += 1;
            lost.push(entry.element);
            continue;
          }
          this.elements.set(entry.id, entry.element);
          this.unsent.set(entry.id, entry.element);
        }
        if (lost.length) for (const key of this.outboxKeys) await outbox.settle(scope, key, lost);
      } catch {
        this.outboxFailed = true;
      }
    }
    this.loaded = true;
    this.emit();
    if (this.unsent.size) this.schedule(0);
    if (this.missed) {
      this.missed = false;
      if (this.page) void this.catchUp();
      else void this.load();
    }
  }

  /** The outbox's entries for this canvas (under every key it is known by), or a failure when the store does not answer within OUTBOX_READ_MS. */
  private listOutbox(outbox: Outbox, scope: string) {
    return new Promise<Awaited<ReturnType<Outbox['list']>>>((resolve, reject) => {
      const timer = this.options.timers.set(() => reject(new Error('The outbox did not answer.')), OUTBOX_READ_MS);
      Promise.all(this.outboxKeys.map((key) => outbox.list(scope, key))).then(
        (lists) => {
          this.options.timers.clear(timer);
          resolve(lists.flat());
        },
        (error: unknown) => {
          this.options.timers.clear(timer);
          reject(error instanceof Error ? error : new Error('The outbox could not be read.'));
        },
      );
    });
  }

  /**
   * Elements from the canvas. Any whose version differs from the one known here is this phone's change: it
   * goes to the outbox and is sent shortly. Pass the whole scene with deleted elements: unchanged ones cost a
   * map lookup.
   */
  update(elements: readonly StoredElement[]): void {
    const changed: StoredElement[] = [];
    const tidied: StoredElement[] = [];
    for (const element of elements) {
      const current = this.elements.get(element.id);
      if (sameVersion(current, element) || sameVersion(this.rejected.get(element.id), element)) continue;
      // An older copy than the one known here (a scene passed before it applied a remote change) is not an edit.
      if (current && !wins(element, current)) continue;
      // Cleaned as the server keeps it (`drawing-tidy.ts`); a dropped link or an arrow's `elbowed` goes back to the canvas.
      const tidy = tidyForSave(element);
      changed.push(tidy);
      if (!tidy.isDeleted && (tidy.link !== element.link || tidy.elbowed !== element.elbowed)) tidied.push(tidy);
    }
    if (tidied.length) this.tell(this.options.onRemote, tidied);
    if (!changed.length) return;
    for (const element of changed) {
      this.elements.set(element.id, element);
      this.unsent.set(element.id, element);
    }
    this.emit();
    void this.keep(changed);
    this.schedule(this.options.sendDelayMs);
  }

  private async keep(elements: StoredElement[]): Promise<void> {
    const { outbox, scope } = this.options;
    if (!outbox) return;
    try {
      await outbox.put(scope, this.outboxKey, elements, this.options.now());
    } catch {
      if (!this.outboxFailed) {
        this.outboxFailed = true;
        this.emit();
      }
    }
  }

  /**
   * Refused changes. An element the page already has is put back as the server's `kept` copy, while the copy
   * known here is still the refused one or older than `kept`. An element that was never stored goes to
   * `onRefused` and leaves this store, unless a newer edit of it waits.
   */
  private refuse(refusals: Refusal[], kept: StoredElement[], sent: Map<string, StoredElement>): void {
    this.refused = [...this.refused, ...refusals].slice(-50);
    const back = new Map<string, StoredElement>();
    const gone: Refusal[] = [];
    for (const refusal of refusals) {
      const mine = sent.get(refusal.id);
      if (mine) this.rejected.set(refusal.id, mine);
      const local = this.elements.get(refusal.id);
      const stillMine = !local || (mine !== undefined && sameVersion(local, mine));
      const stored = kept.find((element) => element.id === refusal.id);
      if (stored) {
        if (stillMine || (local && wins(stored, local))) back.set(refusal.id, stored);
        continue;
      }
      if (!stillMine) continue;
      this.elements.delete(refusal.id);
      gone.push(refusal);
    }
    if (back.size) {
      for (const element of back.values()) this.elements.set(element.id, element);
      this.tell(this.options.onRemote, [...back.values()]);
    }
    if (gone.length) this.tell(this.options.onRefused, gone);
  }

  private schedule(ms: number): void {
    if (this.disposed || this.stopped || this.off) return;
    if (this.timer !== null) this.options.timers.clear(this.timer);
    this.timer = this.options.timers.set(() => {
      this.timer = null;
      if (!this.loaded) {
        void this.load();
        return;
      }
      if (this.behind) {
        this.behind = false;
        void this.catchUp();
      }
      void this.send();
    }, ms);
  }

  private nextBatch(): StoredElement[] {
    const batch: StoredElement[] = [];
    let bytes = 0;
    for (const element of this.unsent.values()) {
      const size = JSON.stringify(element).length;
      if (batch.length && (batch.length >= BATCH_MAX_ELEMENTS || bytes + size > BATCH_BYTES)) break;
      batch.push(element);
      bytes += size;
    }
    return batch;
  }

  /** Sends what waits now (leaving the board, archiving it). */
  async flush(): Promise<void> {
    if (this.timer !== null) {
      this.options.timers.clear(this.timer);
      this.timer = null;
    }
    await this.send();
  }

  /** The board's page; an older board without a drawing document gets one on the first stroke. */
  private async ensurePage(): Promise<string> {
    if (this.page) return this.page.id;
    const { document, target } = await this.options.api.open(this.options.target, this.options.pageSizes?.());
    this.know(document, target);
    const page = this.pageOf(document);
    if (!page) throw new ApiError(404, this.options.target.kind === 'file' ? 'This page of the file has no drawing page.' : 'This drawing has no page.');
    const read = await this.options.api.page(this.options.target, page.id);
    this.setDocument(read.document);
    this.page = read.page;
    this.applyRemote(read.elements);
    if (read.seq > this.known) this.known = read.seq;
    return page.id;
  }

  private async send(): Promise<void> {
    if (!this.loaded || this.inFlight || this.stopped || this.off || this.disposed || !this.unsent.size) return;
    this.inFlight = true;
    this.emit();
    const { api, target, scope, outbox } = this.options;
    try {
      const pageId = await this.ensurePage();
      const batch = this.nextBatch();
      const result = await api.write(target, pageId, { clientId: this.clientId, elements: batch, lastInput: this.options.lastInput?.() });
      const sent = new Map(batch.map((element) => [element.id, element]));
      const settled: Versioned[] = [];
      for (const id of result.accepted) {
        const element = sent.get(id);
        if (!element) continue;
        settled.push(element);
        if (sameVersion(this.unsent.get(id), element)) this.unsent.delete(id);
      }
      if (result.superseded.length) {
        for (const element of result.superseded) {
          const mine = sent.get(element.id);
          if (mine) settled.push(mine);
          if (mine && sameVersion(this.unsent.get(element.id), mine)) this.unsent.delete(element.id);
        }
        this.replaced += result.superseded.length;
        this.applyRemote(result.superseded);
      }
      if (result.refused.length) {
        for (const refusal of result.refused) {
          const mine = sent.get(refusal.id);
          if (!mine) continue;
          settled.push(mine);
          if (sameVersion(this.unsent.get(refusal.id), mine)) this.unsent.delete(refusal.id);
        }
        this.refuse(result.refused, result.kept ?? [], sent);
      }
      if (outbox && settled.length) for (const key of this.outboxKeys) await outbox.settle(scope, key, settled).catch(() => undefined);
      this.error = null;
      this.retry = 0;
      // Only a batch that wrote owns its seq: a write that wrote nothing answers the page's current seq,
      // which may be another device's batch this one has not fetched yet.
      if (result.wrote && result.seq === this.known + 1) this.known = result.seq;
      else if (result.seq > this.known) void this.catchUp();
    } catch (error) {
      this.fail(error);
    } finally {
      this.inFlight = false;
      this.emit();
    }
    if (this.unsent.size && !this.stopped && !this.off && !this.error) this.schedule(0);
  }

  private fail(error: unknown): void {
    this.error = error instanceof Error ? error.message : 'Ensemble could not be reached.';
    // With the module off nothing is deleted: the outbox keeps the changes for when it is on again.
    if (error instanceof ApiError && error.status === 404 && error.message === MODULE_DENIED) {
      this.off = true;
      this.error = SAVE_LABELS.off;
      return;
    }
    const status = error instanceof ApiError ? error.status : 0;
    if (PERMANENT.has(status)) {
      this.stopped = true;
      return;
    }
    const wait = RETRY_MS[Math.min(this.retry, RETRY_MS.length - 1)]!;
    this.retry += 1;
    this.schedule(wait);
  }

  /** Applies elements from elsewhere with the merge rule; ones this phone changed since keep the newer copy. */
  private applyRemote(elements: StoredElement[]): void {
    const applied: StoredElement[] = [];
    for (const element of dedupeById(elements)) {
      if (!wins(element, this.elements.get(element.id))) continue;
      applied.push(element);
      this.elements.set(element.id, element);
      const mine = this.unsent.get(element.id);
      if (mine && !wins(mine, element)) this.unsent.delete(element.id);
    }
    if (applied.length) this.tell(this.options.onRemote, applied);
  }

  /** A `drawing.changed` notice from the hub stream. This phone's own notices, and other boards', are skipped. */
  notice(notice: DrawingChangedNotice): void {
    if (notice.clientId === this.clientId || !noticeIsFor(notice, this.options.target, this.document?.id ?? null)) return;
    // Another device (or this one's other screen) chose a background: shown at once; its seq is the page's own.
    if (notice.background !== undefined && !this.choosing) {
      const background = drawingBackground(notice.background);
      if (background !== this.paper) {
        this.paper = background;
        this.emit();
      }
    }
    if (!this.loaded || this.loading) {
      this.missed = true;
      return;
    }
    if (!this.page) {
      void this.load();
      return;
    }
    if (notice.pageId !== this.page.id) return;
    if (notice.seq > this.known) void this.catchUp();
  }

  /** The stream came back or the app came to the front: send what waits and fetch what was missed. */
  resume(): void {
    if (!this.loaded || this.stopped || this.off) return;
    this.retry = 0;
    this.error = null;
    if (this.unsent.size) this.schedule(0);
    if (this.page) void this.catchUp();
    else void this.load();
  }

  /** Fetches rows written after the seq this phone has applied. One at a time; a notice meanwhile runs it again. */
  catchUp(): Promise<void> {
    if (!this.page) return Promise.resolve();
    if (this.catching) {
      this.catchAgain = true;
      return this.catching;
    }
    const pageId = this.page.id;
    this.catching = (async () => {
      try {
        do {
          this.catchAgain = false;
          try {
            const changes = await this.options.api.changes(this.options.target, pageId, this.known);
            this.applyRemote(changes.elements);
            if (changes.seq > this.known) this.known = changes.seq;
          } catch (error) {
            if (error instanceof ApiError && error.status === 410) await this.reload(pageId);
            else throw error;
          }
        } while (this.catchAgain && !this.disposed);
      } catch (error) {
        this.behind = true;
        this.fail(error);
      } finally {
        this.catching = null;
        this.emit();
      }
    })();
    return this.catching;
  }

  /** Reads the page whole again (its tombstones were swept past this phone's seq), keeping unsent changes on top. */
  private async reload(pageId: string): Promise<void> {
    const read = await this.options.api.page(this.options.target, pageId);
    this.elements.clear();
    for (const element of read.elements) this.elements.set(element.id, element);
    for (const [id, element] of this.unsent) {
      if (wins(element, this.elements.get(id))) this.elements.set(id, element);
      else this.unsent.delete(id);
    }
    this.known = read.seq;
    this.page = read.page;
    this.setDocument(read.document);
    this.tell(this.options.onReset, orderElements([...this.elements.values()]));
  }

  dispose(): void {
    if (this.timer !== null) this.options.timers.clear(this.timer);
    this.timer = null;
    this.disposed = true;
    this.listeners.clear();
  }
}
