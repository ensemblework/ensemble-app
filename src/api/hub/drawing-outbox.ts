import { sameVersion, wins, type StoredElement, type Versioned } from './drawing';

/**
 * Drawing changes not yet confirmed by the server, kept on this device so an app that is closed or ended by
 * iOS loses nothing. One entry per scope (account and server), canvas and element, holding the newest copy.
 * The web keeps the same in IndexedDB (ensemblework/ensemble, apps/hub-web/lib/draw/outbox.ts).
 */

/** An entry older than this is no longer replayed. */
export const OUTBOX_MAX_AGE_MS = 30 * 86_400_000;

export type OutboxEntry = { id: string; element: StoredElement; savedAt: number };

export interface Outbox {
  /** Adds elements, keeping per id the copy that wins the merge. */
  put(scope: string, key: string, elements: readonly StoredElement[], now?: number): Promise<void>;
  list(scope: string, key: string): Promise<OutboxEntry[]>;
  /** Removes entries that still hold exactly these versions; an edit made since stays. */
  settle(scope: string, key: string, done: readonly Versioned[]): Promise<void>;
}

/** Where one canvas's entries are kept: a record of entries by element id. */
export type OutboxRows = Record<string, OutboxEntry>;

/** Adds elements to a canvas's rows (pure: returns the new rows, or the same object when nothing changed). */
export function putRows(rows: OutboxRows, elements: readonly StoredElement[], now: number): OutboxRows {
  let next = rows;
  for (const element of elements) {
    const current = next[element.id];
    if (current && !wins(element, current.element)) continue;
    if (next === rows) next = { ...rows };
    next[element.id] = { id: element.id, element, savedAt: now };
  }
  return next;
}

/** Drops rows that still hold exactly these versions (pure). */
export function settleRows(rows: OutboxRows, done: readonly Versioned[]): OutboxRows {
  let next = rows;
  for (const item of done) {
    const current = next[item.id];
    if (!current || !sameVersion(current.element, item)) continue;
    if (next === rows) next = { ...rows };
    delete next[item.id];
  }
  return next;
}

/** An outbox kept by a key-value store: each canvas's rows under one key, changed one write at a time. */
export function keyValueOutbox(store: { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void>; removeItem(key: string): Promise<void> }): Outbox {
  const queues = new Map<string, Promise<unknown>>();
  const at = (scope: string, key: string) => `ensemble.draw.outbox:${scope}:${key}`;
  const read = async (name: string): Promise<OutboxRows> => {
    const raw = await store.getItem(name);
    if (!raw) return {};
    try {
      return JSON.parse(raw) as OutboxRows;
    } catch {
      return {};
    }
  };
  /** Changes of one canvas run in order, so two writes never lose each other's rows. */
  const change = (name: string, edit: (rows: OutboxRows) => OutboxRows): Promise<void> => {
    const run = (queues.get(name) ?? Promise.resolve()).catch(() => undefined).then(async () => {
      const rows = await read(name);
      const next = edit(rows);
      if (next === rows) return;
      if (Object.keys(next).length) await store.setItem(name, JSON.stringify(next));
      else await store.removeItem(name);
    });
    queues.set(name, run);
    return run;
  };
  return {
    put: (scope, key, elements, now = Date.now()) => change(at(scope, key), (rows) => putRows(rows, elements, now)),
    list: async (scope, key) => {
      const name = at(scope, key);
      await (queues.get(name) ?? Promise.resolve()).catch(() => undefined);
      return Object.values(await read(name));
    },
    settle: (scope, key, done) => change(at(scope, key), (rows) => settleRows(rows, done)),
  };
}

/** The outbox in memory, for tests and mock mode. */
export function memoryOutbox(): Outbox {
  const items = new Map<string, string>();
  return keyValueOutbox({
    getItem: async (key) => items.get(key) ?? null,
    setItem: async (key, value) => void items.set(key, value),
    removeItem: async (key) => void items.delete(key),
  });
}
