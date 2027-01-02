import { nodeKeys } from '../node/bootstrap';
import { nodeCreateKeys } from '../node/nodes';
import type { AreaEvents } from './types';

/**
 * Node create and profiles. Nodes, crews and members all live in the
 * bootstrap: `node.room` (a node or crew made, renamed, its members or lead
 * changed, deleted) and `node.status` refresh it. `node.routine` refreshes the
 * routine counts on the profiles.
 */
export const nodeCreateEvents: AreaEvents = {
  hub: {},
  node: {
    'node.room': [nodeKeys.bootstrap()],
    'node.status': [nodeKeys.bootstrap()],
    'node.routine': [nodeCreateKeys.routines()],
  },
  // A node's role is one of the owner's Roles in Ensemble, which the bootstrap lists (ensemble #668).
  models: {
    agentRole: [nodeKeys.bootstrap()],
  },
};
