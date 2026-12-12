import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * Where the ink tool bar sits (docs/SYSTEM_DESIGN.md §3, "The pen bar"): docked to one edge of the screen's free
 * area (inside the safe areas, clear of the header, the save status and the keyboard), at a point along that edge.
 * It is dragged anywhere and snaps to the nearest edge when let go; at the left or right edge it stands upright.
 * Each context (a page, a diagram, a file) remembers its own place and whether the bar is folded to a pill, on this
 * device only (the app's key-value store).
 */
export type BarEdge = 'top' | 'bottom' | 'left' | 'right';
export type BarContext = 'page' | 'diagram' | 'file';
/** `along`: 0 at the start of the edge (its left or top end) to 1 at its end, of the room the bar can travel. */
export type BarPlace = { edge: BarEdge; along: number };
/** The free area's insets from the screen's edges (the header, the home indicator, the keyboard, the host's own). */
export type BarArea = { top: number; bottom: number; left: number; right: number };
export type Size = { width: number; height: number };
export type Point = { x: number; y: number };

/** A bar at the left or right edge stands upright. */
export function isVertical(edge: BarEdge): boolean {
  return edge === 'left' || edge === 'right';
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** The bar's top left corner for a place, inside the free area (a bar bigger than the area keeps its start). */
export function barOrigin(place: BarPlace, screen: Size, area: BarArea, bar: Size): Point {
  const roomX = Math.max(0, screen.width - area.left - area.right - bar.width);
  const roomY = Math.max(0, screen.height - area.top - area.bottom - bar.height);
  const along = clamp(place.along, 0, 1);
  switch (place.edge) {
    case 'top':
      return { x: area.left + along * roomX, y: area.top };
    case 'bottom':
      return { x: area.left + along * roomX, y: area.top + roomY };
    case 'left':
      return { x: area.left, y: area.top + along * roomY };
    case 'right':
      return { x: area.left + roomX, y: area.top + along * roomY };
  }
}

/**
 * The place a bar let go at `origin` (its top left corner, `bar` its size as dragged) snaps to: the edge its centre
 * is nearest, each measured against the room across (so a wide bar on a phone still reaches the sides). Along an edge
 * of its own lie (a flat bar at the top or bottom, an upright one at a side) it stays where it was let go; turning to
 * the other lie, its middle stays where it was.
 */
export function snapPlace(origin: Point, screen: Size, area: BarArea, bar: Size): BarPlace {
  const width = Math.max(1, screen.width - area.left - area.right);
  const height = Math.max(1, screen.height - area.top - area.bottom);
  const centre = { x: origin.x + bar.width / 2 - area.left, y: origin.y + bar.height / 2 - area.top };
  // Distance to each edge as a share of the area across it, so the long sides of a phone don't always win.
  const share = {
    top: centre.y / height,
    bottom: (height - centre.y) / height,
    left: centre.x / width,
    right: (width - centre.x) / width,
  } satisfies Record<BarEdge, number>;
  const edge = (Object.keys(share) as BarEdge[]).reduce((best, next) => (share[next] < share[best] ? next : best), 'top');
  const upright = bar.height > bar.width;
  const travel = (start: number, room: number, length: number) => (room - length > 0 ? clamp(start / (room - length), 0, 1) : 0);
  if (isVertical(edge)) {
    return { edge, along: upright ? travel(origin.y - area.top, height, bar.height) : clamp(centre.y / height, 0, 1) };
  }
  return { edge, along: upright ? clamp(centre.x / width, 0, 1) : travel(origin.x - area.left, width, bar.width) };
}

/** Where a bar starts before it was ever moved: an iPad's at the top's trailing end (under Draw), a phone's at the bottom. */
export function defaultPlace(context: BarContext, split: boolean): BarPlace {
  if (context === 'file' || split) return { edge: 'top', along: 1 };
  return { edge: 'bottom', along: 0.5 };
}

/** Each step of the bar's VoiceOver "move" actions and their names. */
export const MOVE_ACTIONS: readonly { name: string; label: string; place: BarPlace }[] = [
  { name: 'moveTop', label: 'Move to the top', place: { edge: 'top', along: 0.5 } },
  { name: 'moveBottom', label: 'Move to the bottom', place: { edge: 'bottom', along: 0.5 } },
  { name: 'moveLeft', label: 'Move to the left side', place: { edge: 'left', along: 0.5 } },
  { name: 'moveRight', label: 'Move to the right side', place: { edge: 'right', along: 0.5 } },
];

type InkBarState = {
  /** Kept separately for a phone and an iPad layout: a place chosen on one doesn't move the other. */
  places: Partial<Record<string, BarPlace>>;
  folded: Partial<Record<BarContext, boolean>>;
  setPlace: (key: string, place: BarPlace) => void;
  setFolded: (context: BarContext, folded: boolean) => void;
};

/** The key a place is remembered under: the context, and whether the screen is an iPad's split layout. */
export function placeKey(context: BarContext, split: boolean): string {
  return `${context}:${split ? 'split' : 'compact'}`;
}

export const useInkBarPlaces = create<InkBarState>()(
  persist(
    (set) => ({
      places: {},
      folded: {},
      setPlace: (key, place) => set((state) => ({ places: { ...state.places, [key]: place } })),
      setFolded: (context, folded) => set((state) => ({ folded: { ...state.folded, [context]: folded } })),
    }),
    {
      name: 'ensemble.ink-bar',
      storage: createJSONStorage(() => Storage),
      version: 1,
      partialize: (state) => ({ places: state.places, folded: state.folded }),
    },
  ),
);

/** A span along one axis (left to right, in the screen's points). */
export type Span = { start: number; end: number };

/**
 * How a page's title makes way for a bar at the top (it floats on the title's line, so the first stroke moves
 * nothing): it stops short of the bar at whichever end the bar is, or, where that would leave the title less than
 * `minTitle` (a phone's bar spans the screen), the title moves down below the bar.
 */
export function titleRoom(title: Span, bar: Span | null, barHeight: number, gap = 8, minTitle = 160): { left: number; right: number; top: number } {
  const none = { left: 0, right: 0, top: 0 };
  if (!bar || bar.end <= title.start || bar.start >= title.end) return none;
  const towardsEnd = (bar.start + bar.end) / 2 >= (title.start + title.end) / 2;
  const inset = towardsEnd ? title.end - bar.start + gap : bar.end - title.start + gap;
  if (title.end - title.start - inset < minTitle) return { ...none, top: barHeight + gap };
  return towardsEnd ? { ...none, right: inset } : { ...none, left: inset };
}
