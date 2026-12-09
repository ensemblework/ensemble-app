import type { Href } from 'expo-router';

/** Path helpers for the iPad list + detail (`SplitView`, src/components/split-view.tsx), kept apart so they are easy to test. */

export type SplitTab = 'agents' | 'node' | 'pages' | 'more';

export type StackStateLike = { routes: readonly { key: string; name: string; params?: object; state?: unknown }[] };
export type TabsStateLike = { routes: readonly { name: string; state?: unknown }[] };

/**
 * `/node/[roomId]` with `{ roomId: 'r1' }` → `/node/r1`. Query params are left
 * out: they don't change which row is open.
 */
export function hrefPath(href: Href): string {
  if (typeof href === 'string') return trimPath(href.split('?')[0] ?? href);
  const params = (href.params ?? {}) as Record<string, unknown>;
  return trimPath(href.pathname.replace(/\[\.{0,3}(\w+)\]/g, (_, key: string) => encodeURIComponent(String(params[key] ?? ''))));
}

function trimPath(path: string): string {
  const trimmed = path.replace(/\/index$/, '').replace(/\/+$/, '');
  return trimmed || '/';
}

/** The tab's own Stack, read from the tabs navigator's state. */
export function tabStack(tabs: TabsStateLike, tab: SplitTab): StackStateLike | null {
  const state = tabs.routes.find((route) => route.name === tab)?.state as StackStateLike | undefined;
  return state?.routes ? state : null;
}

/** How many screens the tab's Stack holds (1: only its own screen). */
export function stackDepth(tabs: TabsStateLike, tab: SplitTab): number {
  return tabStack(tabs, tab)?.routes.length ?? 1;
}

/** The path of the detail open beside the list: the screen right above the tab's own screen, even with a deeper screen over it. */
export function openDetailPath(tabs: TabsStateLike, tab: SplitTab): string | null {
  const detail = tabStack(tabs, tab)?.routes[1];
  if (!detail) return null;
  return hrefPath({ pathname: `/${tab}/${detail.name}`, params: detail.params ?? {} } as Href);
}

/** The split tab a path belongs to (`/agents/t1` → `agents`), or null for Today, Needs me, Settings and the rest. */
export function splitTabOf(href: Href): SplitTab | null {
  const first = hrefPath(href).split('/')[1];
  return first === 'agents' || first === 'node' || first === 'pages' || first === 'more' ? first : null;
}

export type OpenAction = { type: 'none' } | { type: 'back-to-it' } | { type: 'push' } | { type: 'replace' } | { type: 'reset' };

/**
 * What tapping a row in the list beside a detail does, from the tab's Stack as
 * it is at the tap: nothing when that detail is already open (or back to it
 * from a deeper screen over it); else a push when nothing is open, a replace
 * when one detail is open, and back to the tab's own screen then a push when a
 * deeper screen is open. The detail always ends up right above the tab's own
 * screen, never over another detail.
 */
export function openAction(depth: number, openPath: string | null, href: Href): OpenAction {
  if (hrefPath(href) === openPath) return depth > 2 ? { type: 'back-to-it' } : { type: 'none' };
  if (depth <= 1) return { type: 'push' };
  if (depth === 2) return { type: 'replace' };
  return { type: 'reset' };
}
