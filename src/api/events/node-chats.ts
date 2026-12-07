import { nodeKeys } from '../node/bootstrap';
import type { AreaEvents } from './types';

/**
 * Node chats: the chats list, messages and what waits for me.
 * `node.message` and `node.message.updated` carry the message: `live-events.ts`
 * hands them to `src/api/node/frames.ts`, which merges them into the room's
 * loaded messages, so they refresh only the list and the waiting marks here.
 * Pins change with `node.room` (the server sends it when a pin changes).
 * `node.status` (thinking, waiting on a card, idle) is applied there too: the
 * working and waiting rows, and the end of a streaming draft. `node.frame` is
 * in no map on purpose: it merges into the room's drafts.
 * On the hub stream, `decision` and `approval` (an ask answered or surfaced
 * anywhere) change what waits for me in the chats.
 */
export const nodeChatsEvents: AreaEvents = {
  hub: {
    decision: [nodeKeys.activity()],
    approval: [nodeKeys.activity()],
  },
  node: {
    'node.message': [nodeKeys.bootstrap(), nodeKeys.activity()],
    // An update (a reaction, a card answered, a run card moving on) changes no row of the list; an answered card changes what waits.
    'node.message.updated': [nodeKeys.activity()],
    'node.room': [nodeKeys.bootstrap(), nodeKeys.pinsAll()],
    'node.status': [],
    'node.needs': [nodeKeys.activity()],
    'node.files': [],
    'node.cards': [],
  },
};
