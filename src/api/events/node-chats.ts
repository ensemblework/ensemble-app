import { nodeKeys } from '../node/bootstrap';
import type { AreaEvents } from './types';
import { NEEDS_MODELS, NODE_MODELS, forModels } from './models';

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
  // What waits in the chats: a node's run or card moving on, a run approval asked or answered.
  models: {
    ...forModels(NODE_MODELS, [nodeKeys.activity()]),
    ...forModels(NEEDS_MODELS, [nodeKeys.activity()]),
  },
};
