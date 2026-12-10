/**
 * The element merge rule and z-order of ink, copied from the server's `@ensemble/drawing` package
 * (ensemblework/ensemble, packages/drawing/src/{merge,order}.ts), so the phone, the canvas and the server
 * agree on which copy of an element wins. No imports: the whiteboard's DOM component uses it too.
 */

/** The two fields the merge compares. */
export type Versioned = { id: string; version: number; versionNonce: number };

/**
 * One Excalidraw element as the server stores it. The phone reads only these fields and passes the rest
 * through untouched; a deleted element (a tombstone) keeps `isDeleted: true`.
 */
export type StoredElement = Versioned & {
  type: string;
  index?: string | null;
  isDeleted?: boolean;
  [field: string]: unknown;
};

/** A change the server would not keep, and why. */
export type Refusal = { id: string; code: string; reason: string };

/** Elements in one write; the server refuses more. */
export const BATCH_MAX_ELEMENTS = 1_000;
/** Bytes of one write's elements, under the server's 2 MiB with room for the envelope. */
export const BATCH_BYTES = 1_900_000;

/** Whether `incoming` replaces `current`: the higher version, then the lower nonce (Excalidraw's rule). */
export function wins(incoming: Versioned, current: Versioned | null | undefined): boolean {
  if (!current) return true;
  if (incoming.version !== current.version) return incoming.version > current.version;
  return incoming.versionNonce < current.versionNonce;
}

export function sameVersion(a: Versioned | undefined, b: Versioned): boolean {
  return Boolean(a && a.version === b.version && a.versionNonce === b.versionNonce);
}

/** One copy per id, the one that wins. */
export function dedupeById<T extends Versioned>(elements: readonly T[]): T[] {
  const byId = new Map<string, T>();
  for (const element of elements) if (wins(element, byId.get(element.id))) byId.set(element.id, element);
  return [...byId.values()];
}

/**
 * Byte-order compare of two fractional keys, as Excalidraw compares `index` values (plain `<`). Never
 * `localeCompare`: a locale collation puts `a0` before `Zz`, and Excalidraw would repair the order and bump
 * versions on every open. A null key sorts last.
 */
export function compareIndex(a: string | null | undefined, b: string | null | undefined): number {
  if (a === b || (a == null && b == null)) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return a < b ? -1 : 1;
}

/** Elements in z-order: by `index`, ties broken by `id`, both byte by byte. Returns a new array. */
export function orderElements<T extends Pick<StoredElement, 'id' | 'index'>>(elements: readonly T[]): T[] {
  return [...elements].sort((a, b) => compareIndex(a.index, b.index) || compareIndex(a.id, b.id));
}
