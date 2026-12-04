import { nodeKeys } from '../node/bootstrap';
import type { AreaEvents } from './types';

/**
 * Node chats: the chats list and messages. `node.frame` is not here on
 * purpose: `live-events.ts` merges it into the in-progress message.
 */
export const nodeChatsEvents: AreaEvents = {
  hub: {},
  node: {
    'node.message': [nodeKeys.all],
    'node.message.updated': [nodeKeys.all],
    'node.room': [nodeKeys.bootstrap()],
    'node.status': [nodeKeys.bootstrap()],
    'node.files': [nodeKeys.all],
    'node.cards': [nodeKeys.all],
  },
};
