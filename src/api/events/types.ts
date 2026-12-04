import type { QueryKey } from '@tanstack/react-query';

/** Event name → the queries it refreshes. */
export type EventMap = Readonly<Record<string, readonly QueryKey[]>>;

/** One area's live events: the hub stream and the Node stream. */
export type AreaEvents = { readonly hub: EventMap; readonly node: EventMap };
