import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { nearestDock, standsInColumn } from '@/vendor/ink/bar';

/**
 * Where the ink tool bar sits (docs/SYSTEM_DESIGN.md §3, "The pen bar"): docked to one edge of the screen's free
 * area (inside the safe areas, clear of the header, the save status and the keyboard), at a point along that edge.
 * It is dragged by its grip (anywhere on a phone's row, which has none) and snaps to the nearest edge when let go,
 * centred along it, as the web's bar (`src/vendor/ink/bar.ts`); at the left or right it stands in a column when the
 * area is tall enough. Each context (a page, a diagram, a file) remembers its own place and whether the bar is
 * minimised to a pill, on this device only (the app's key-value store).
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
 * The place a bar snaps to when let go at `point` (where the finger or pen left the screen, in the overlay's
 * points): the edge of the free area nearest it (the web's `nearestDock`, `src/vendor/ink/bar.ts`). At its home edge
 * it goes back to its home place (`home`); at any other edge it is centred along it, as the web docks it.
 */
export function snapPlace(point: Point, screen: Size, area: BarArea, home: BarPlace = { edge: 'top', along: 0.5 }): BarPlace {
  const rect = { left: area.left, top: area.top, right: screen.width - area.right, bottom: screen.height - area.bottom };
  const edge = nearestDock(point.x, point.y, rect);
  return edge === home.edge ? home : { edge, along: 0.5 };
}

/**
 * Where the bar really docks: at a side it stands in a column only when the free area is at least 560 pt tall (the
 * web's `standsInColumn`); otherwise it sits at the bottom, centred.
 */
export function dockedPlace(place: BarPlace, areaHeight: number): BarPlace {
  if (isVertical(place.edge) && !standsInColumn(place.edge, areaHeight)) return { edge: 'bottom', along: 0.5 };
  return place;
}

/** Where a bar starts before it was ever moved: an iPad's at the top's trailing end (under Draw), a phone's at the bottom. */
export function defaultPlace(context: BarContext, split: boolean): BarPlace {
  if (context === 'file' || split) return { edge: 'top', along: 1 };
  return { edge: 'bottom', along: 0.5 };
}

/**
 * The menu's Move to (the web's Top, Bottom, Left and Right, named "Move to the top" and so on), and the pill's
 * VoiceOver actions. The home edge's place is the host's own (`home`).
 */
export const MOVE_ACTIONS: readonly { name: string; title: string; label: string; edge: BarEdge }[] = [
  { name: 'moveTop', title: 'Top', label: 'Move to the top', edge: 'top' },
  { name: 'moveBottom', title: 'Bottom', label: 'Move to the bottom', edge: 'bottom' },
  { name: 'moveLeft', title: 'Left', label: 'Move to the left', edge: 'left' },
  { name: 'moveRight', title: 'Right', label: 'Move to the right', edge: 'right' },
];

/** The place for an edge: the host's own at its home edge, else centred along it. */
export function placeAt(edge: BarEdge, home: BarPlace): BarPlace {
  return edge === home.edge ? home : { edge, along: 0.5 };
}

type InkBarState = {
  /** Each context's place (the web's `ensemble.ink.bar.<context>`): none while it is at its home place. */
  places: Partial<Record<string, BarPlace>>;
  folded: Partial<Record<BarContext, boolean>>;
  setPlace: (key: string, place: BarPlace) => void;
  /** Back at its home place: nothing is kept (the web removes its key then). */
  clearPlace: (key: string) => void;
  setFolded: (context: BarContext, folded: boolean) => void;
};

/** The key a place is remembered under: its context, as the web keeps one per context on a device. */
export function placeKey(context: BarContext): string {
  return context;
}

export const useInkBarPlaces = create<InkBarState>()(
  persist(
    (set) => ({
      places: {},
      folded: {},
      setPlace: (key, place) => set((state) => ({ places: { ...state.places, [key]: place } })),
      clearPlace: (key) =>
        set((state) => {
          const places = { ...state.places };
          delete places[key];
          return { places };
        }),
      setFolded: (context, folded) => set((state) => ({ folded: { ...state.folded, [context]: folded } })),
    }),
    {
      name: 'ensemble.ink-bar',
      storage: createJSONStorage(() => Storage),
      // 2: one place per context (the web's), and the docks it has; an older phone-or-iPad place starts again.
      version: 2,
      migrate: () => ({ places: {}, folded: {} }),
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
