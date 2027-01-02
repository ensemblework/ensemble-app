import type { QueryKey } from '@tanstack/react-query';

/** Event name → the queries it refreshes. */
export type EventMap = Readonly<Record<string, readonly QueryKey[]>>;

/**
 * Written model (as the hub's Prisma client names it) → the queries that show its rows, for the hub's `changed`
 * frame (hub-api `lib/live-writes.ts`, ensemble #661): every write a screen shows, told once it has committed, even
 * where its writer sent no event of its own. The web's map is `apps/hub-web/lib/live-models.ts`.
 */
export type ModelMap = Readonly<Record<string, readonly QueryKey[]>>;

/** One area's live events: the hub stream, the Node stream and the models whose writes refresh its screens. */
export type AreaEvents = { readonly hub: EventMap; readonly node: EventMap; readonly models?: ModelMap };
