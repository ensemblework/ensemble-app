import { sameVersion, wins, type StoredElement, type Versioned } from './drawing-merge';

/**
 * Drawing changes not yet confirmed by the server, kept on this device so an app that is closed or ended by
 * iOS loses nothing. One row per scope (account and server), canvas and element, holding the newest copy, so a
 * stroke writes only its own rows however big the board. The web keeps the same in IndexedDB (ensemblework/
 * ensemble, apps/hub-web/lib/draw/outbox.ts).
 */

/** An entry older than this is no longer replayed. */
export const OUTBOX_MAX_AGE_MS = 30 * 86_400_000;
/** Every outbox row's key starts with this. */
export const OUTBOX_PREFIX = 'ensemble.draw.outbox:';

export type OutboxEntry = { id: string; element: StoredElement; savedAt: number };

export interface Outbox {
  /** Adds elements, keeping per id the copy that wins the merge. */
  put(scope: string, key: string, elements: readonly StoredElement[], now?: number): Promise<void>;
  list(scope: string, key: string): Promise<OutboxEntry[]>;
  /** Removes entries that still hold exactly these versions; an edit made since stays. */
  settle(scope: string, key: string, done: readonly Versioned[]): Promise<void>;
}

/** What the outbox needs of a key-value store (expo-sqlite's kv-store, or a map in tests). */
export type KeyValueStore = {
  getAllKeys(): Promise<string[]>;
  multiGet(keys: string[]): Promise<readonly (readonly [string, string | null])[]>;
  multiSet(pairs: [string, string][]): Promise<void>;
  multiRemove(keys: string[]): Promise<void>;
};

function parse(raw: string | null): OutboxEntry | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as OutboxEntry;
  } catch {
    return null;
  }
}

/** An outbox kept by a key-value store, a row per element. Changes to one canvas run one at a time. */
export function keyValueOutbox(store: KeyValueStore): Outbox {
  const queues = new Map<string, Promise<unknown>>();
  const canvas = (scope: string, key: string) => `${OUTBOX_PREFIX}${scope}|${key}|`;
  const queued = <T>(name: string, run: () => Promise<T>): Promise<T> => {
    const next = (queues.get(name) ?? Promise.resolve()).catch(() => undefined).then(run);
    queues.set(name, next);
    return next;
  };
  return {
    put: (scope, key, elements, now = Date.now()) =>
      queued(canvas(scope, key), async () => {
        if (!elements.length) return;
        const prefix = canvas(scope, key);
        const rows = await store.multiGet(elements.map((element) => prefix + element.id));
        const current = new Map(rows.map(([name, raw]) => [name, parse(raw)]));
        const writes: [string, string][] = [];
        for (const element of elements) {
          const was = current.get(prefix + element.id);
          if (was && !wins(element, was.element)) continue;
          const entry: OutboxEntry = { id: element.id, element, savedAt: now };
          current.set(prefix + element.id, entry);
          writes.push([prefix + element.id, JSON.stringify(entry)]);
        }
        if (writes.length) await store.multiSet(writes);
      }),
    list: (scope, key) =>
      queued(canvas(scope, key), async () => {
        const prefix = canvas(scope, key);
        const names = (await store.getAllKeys()).filter((name) => name.startsWith(prefix));
        if (!names.length) return [];
        return (await store.multiGet(names)).map(([, raw]) => parse(raw)).filter((entry): entry is OutboxEntry => entry !== null);
      }),
    settle: (scope, key, done) =>
      queued(canvas(scope, key), async () => {
        if (!done.length) return;
        const prefix = canvas(scope, key);
        const rows = await store.multiGet(done.map((item) => prefix + item.id));
        const byName = new Map(rows.map(([name, raw]) => [name, parse(raw)]));
        const gone = done.filter((item) => {
          const entry = byName.get(prefix + item.id);
          return entry && sameVersion(entry.element, item);
        });
        if (gone.length) await store.multiRemove(gone.map((item) => prefix + item.id));
      }),
  };
}

/** A key-value store in memory, for tests and mock mode. */
export function memoryStore(): KeyValueStore & { size(): number } {
  const items = new Map<string, string>();
  return {
    getAllKeys: async () => [...items.keys()],
    multiGet: async (keys) => keys.map((key) => [key, items.get(key) ?? null] as const),
    multiSet: async (pairs) => {
      for (const [key, value] of pairs) items.set(key, value);
    },
    multiRemove: async (keys) => {
      for (const key of keys) items.delete(key);
    },
    size: () => items.size,
  };
}

/** The outbox in memory, for tests and mock mode. */
export function memoryOutbox(): Outbox {
  return keyValueOutbox(memoryStore());
}

/** Removes every outbox row on this device: a deliberate sign-out. */
export async function clearOutbox(store: KeyValueStore): Promise<void> {
  const names = (await store.getAllKeys()).filter((name) => name.startsWith(OUTBOX_PREFIX));
  if (names.length) await store.multiRemove(names);
}
