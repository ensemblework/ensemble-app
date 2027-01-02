import { codeKeys } from '../hub/code';
import { deviceKeys } from '../hub/devices';
import { threadKeys } from '../hub/threads';
import type { AreaEvents } from './types';
import { roleKeys } from '../hub/roles';
import { skillKeys } from '../hub/thread-skills';
import { NEEDS_MODELS, WORK_MODELS, forModels } from './models';

/**
 * Agents: threads, their turns and paired computers.
 *
 * - `workspace` (`{id: jobId}`) fires when a turn is assigned, claimed, reports
 *   progress, steps or log, asks, finishes or is steered, often while a turn
 *   works: the thread list and the open threads read again. A live turn's
 *   steps and log are polled by the thread itself, so they are not listed.
 * - `task` (`{id, action}`) creates, renames, moves, deletes or restores a
 *   thread: the list and the Bin read again.
 * - `decision` answers or expires an ask a thread shows in place.
 * - `device` comes with each computer heartbeat as well as pairing changes:
 *   only the computers and their folder lists read again.
 * - `agent` (`{paused}`) changes nothing these screens show.
 */
export const agentsEvents: AreaEvents = {
  hub: {
    workspace: [threadKeys.list(), threadKeys.details()],
    task: [threadKeys.list(), threadKeys.bin()],
    decision: [threadKeys.details()],
    agent: [],
    device: [deviceKeys.all, codeKeys.allRepos()],
  },
  node: {},
  // A run moving on, a question asked or answered, a thread moved to a project: the list and the open thread.
  models: {
    task: [threadKeys.list(), threadKeys.bin()],
    ...forModels(WORK_MODELS, [threadKeys.list(), threadKeys.details()]),
    ...forModels(NEEDS_MODELS, [threadKeys.details()]),
    device: [deviceKeys.all, codeKeys.allRepos()],
    project: [threadKeys.projects(), threadKeys.list()],
    agentRole: [roleKeys.all],
    // The Skills choice lists the owner's skills.
    skill: [skillKeys.all],
    skillVersion: [skillKeys.all],
  },
};
