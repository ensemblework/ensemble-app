import type { AreaEvents } from './types';

/** Pages and Boards. Known events with no screen yet: they refresh nothing. */
export const pagesEvents: AreaEvents = {
  hub: {
    page: [],
    board: [],
    labels: [],
    task: [],
  },
  node: {},
};
