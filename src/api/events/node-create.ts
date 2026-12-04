import type { AreaEvents } from './types';

/**
 * Node create and profiles: nodes, crews and members. Nothing of its own yet:
 * the chats area already refreshes the bootstrap on `node.room` and
 * `node.status`. Add profile and member queries here.
 */
export const nodeCreateEvents: AreaEvents = {
  hub: {},
  node: {},
};
