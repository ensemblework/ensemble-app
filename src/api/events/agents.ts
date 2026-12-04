import type { AreaEvents } from './types';

/**
 * Agents: threads, runs and paired computers. Runs emit `agent` often; it
 * refreshes nothing until the thread screen's queries exist. Add those keys
 * here, not the Needs me count.
 */
export const agentsEvents: AreaEvents = {
  hub: {
    agent: [],
    device: [],
  },
  node: {},
};
