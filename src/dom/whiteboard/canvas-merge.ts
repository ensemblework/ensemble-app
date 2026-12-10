import { wins } from '@/api/hub/drawing-merge';

/**
 * The canvas's side of the sync contract, copied from the web's whiteboard (ensemblework/ensemble,
 * apps/hub-web/components/whiteboard/canvas-types.ts): copies from elsewhere replace the canvas's by id
 * as given, except an element in the person's hands or changed since the last settle, which waits for that
 * settle. Pure, so it is tested without Excalidraw.
 */

type Versioned = { id: string; version: number; versionNonce: number };

/** Wait after the last change (typing, a nudge) before the scene counts as settled. A lifted pen settles at once. */
export const SETTLE_MS = 800;

/** The canvas is mid-gesture: a stroke, a drag, a resize or rotation, or a line being placed point by point. */
export function isBusy(state: { newElement?: unknown; multiElement?: unknown; selectedElementsAreBeingDragged?: boolean; isResizing?: boolean; isRotating?: boolean }): boolean {
  return Boolean(state.newElement || state.multiElement || state.selectedElementsAreBeingDragged || state.isResizing || state.isRotating);
}

/**
 * Whether the canvas changed an element since it last handed it to the sync (a settle) or took it from
 * there (on mount, from elsewhere, a reset): `handed` holds those versions by id.
 */
export function changedHere(handed: ReadonlyMap<string, number>, element: { id: string; version: number }): boolean {
  return handed.get(element.id) !== element.version;
}

/**
 * Copies from elsewhere onto the canvas: each replaces the canvas's copy by id, as given (and counts as
 * handed), except where the person is changing that element now (`busy`) or changed it since the last
 * settle. Those keep the local copy; the copy from elsewhere waits in `held` for the next settle.
 */
export function mergeRemote<T extends Versioned>(scene: readonly T[], copies: readonly T[], busy: ReadonlySet<string>, handed: Map<string, number>, held: Map<string, T>): T[] {
  const incoming = new Map(copies.map((copy) => [copy.id, copy]));
  const merged: T[] = [];
  for (const element of scene) {
    const copy = incoming.get(element.id);
    if (!copy) {
      merged.push(element);
      continue;
    }
    incoming.delete(element.id);
    if (busy.has(element.id) || changedHere(handed, element)) {
      held.set(element.id, copy);
      merged.push(element);
      continue;
    }
    held.delete(element.id);
    handed.set(element.id, copy.version);
    merged.push(copy);
  }
  for (const copy of incoming.values()) {
    held.delete(copy.id);
    handed.set(copy.id, copy.version);
    merged.push(copy);
  }
  return merged;
}

/**
 * What a settle does with the copies it held back. Where the canvas did change the element, its copy goes
 * out lifted above theirs (`lift`: the version to go past). Where it did not, theirs goes on the canvas now
 * (`take`). Elements still in the person's hands stay held.
 */
export function settleHeld<T extends Versioned>(scene: readonly T[], busy: ReadonlySet<string>, handed: Map<string, number>, held: Map<string, T>): { take: Map<string, T>; lift: Map<string, number> } {
  const take = new Map<string, T>();
  const lift = new Map<string, number>();
  if (!held.size) return { take, lift };
  const byId = new Map(scene.map((element) => [element.id, element]));
  for (const [id, theirs] of [...held]) {
    if (busy.has(id)) continue;
    held.delete(id);
    const mine = byId.get(id);
    if (!mine) continue;
    if (!changedHere(handed, mine)) {
      take.set(id, theirs);
      handed.set(id, theirs.version);
    } else if (!wins(mine, theirs)) lift.set(id, theirs.version);
  }
  return { take, lift };
}

/** Picture ids image elements show that the canvas does not hold yet. */
export function missingPictures(elements: readonly { type: string; isDeleted?: boolean; fileId?: unknown }[], have: ReadonlySet<string>): string[] {
  const wanted = new Set<string>();
  for (const element of elements) {
    if (element.type !== 'image' || element.isDeleted || typeof element.fileId !== 'string') continue;
    if (!have.has(element.fileId)) wanted.add(element.fileId);
  }
  return [...wanted];
}

export const THUMBNAIL_EVERY_MS = 30_000;
export const THUMBNAIL_SETTLE_MS = 4_000;
export const FIRST_THUMBNAIL_MS = 1_000;

/** Whether the stored list picture is older than the page, and when to make a new one (ms from now), or null for not now. */
export function thumbnailWait(input: { seq: number; saved: boolean; thumbnailSeq: number | null; madeSeq: number | null; madeAt: number | null; now: number; empty: boolean }): number | null {
  const { seq, saved, thumbnailSeq, madeSeq, madeAt, now, empty } = input;
  if (!saved || seq === 0) return null;
  if (empty && thumbnailSeq === null) return null;
  if (thumbnailSeq !== null && thumbnailSeq >= seq) return null;
  if (madeSeq !== null && madeSeq >= seq) return null;
  // At most one every 30 seconds; the first a few seconds after the change settles, a board's very first at once.
  const sinceLast = madeAt === null ? Number.POSITIVE_INFINITY : now - madeAt;
  return Math.max(thumbnailSeq === null ? FIRST_THUMBNAIL_MS : THUMBNAIL_SETTLE_MS, THUMBNAIL_EVERY_MS - sinceLast);
}
