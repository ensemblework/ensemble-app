import type { QueryKey } from '@tanstack/react-query';

import type { ModelMap } from './types';

/**
 * The hub's written models in groups, as the web's `live-models.ts` groups them, for the areas' `models` maps.
 * Names are the Prisma client's (`LIVE_MODELS` in hub-api `lib/live-writes.ts`).
 */

/** An agent's run, its turns and its files: Runs, Agents, a task's runs and what is at work on Today. */
export const WORK_MODELS = [
  'planStep',
  'run',
  'runStep',
  'workspaceSession',
  'workspaceJob',
  'workspaceEvent',
  'sessionChoice',
  'sessionHandoff',
  'agentHandoff',
  'jobFile',
  'jobEvidence',
  'codeReview',
  'codeReviewDecision',
] as const;

/** Needs me: agents' questions and run approvals. */
export const NEEDS_MODELS = ['approval', 'agentDecision'] as const;

/** A task's page, its board and labels. */
export const PAGE_MODELS = ['taskPage', 'taskPageMention', 'pageRevision'] as const;

/** Projects and what hangs off them. */
export const PROJECT_MODELS = ['project', 'projectLink', 'projectPerson', 'projectRepo', 'deliverable'] as const;

export const DIAGRAM_MODELS = ['blockDiagram', 'blockDiagramRevision', 'diagramLink'] as const;

export const NODE_MODELS = ['nodeRun', 'nodeMessage'] as const;

/** The same queries for each of the models. */
export function forModels(models: readonly string[], keys: readonly QueryKey[]): ModelMap {
  return Object.fromEntries(models.map((model) => [model, keys]));
}
