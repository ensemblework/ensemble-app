import { codeKeys } from '../hub/code';
import { deviceKeys } from '../hub/devices';
import { threadKeys } from '../hub/threads';
import type { AreaEvents } from './types';

/**
 * Agents: threads, their turns and paired computers.
 *
 * - `workspace` (`{id: jobId}`) fires when a turn is assigned, claimed, reports
 *   progress, steps or log, asks, finishes or is steered: the threads, a
 *   turn's steps and log, and the open thread read again.
 * - `task` (`{id, action}`) creates, deletes or restores a thread.
 * - `decision` answers or expires an ask a thread shows in place.
 * - `device` pairs, renames or unpairs a computer; its Code answers may change.
 * - `agent` (`{paused}`) changes nothing these screens show.
 */
export const agentsEvents: AreaEvents = {
  hub: {
    workspace: [threadKeys.all],
    task: [threadKeys.list()],
    decision: [threadKeys.all],
    agent: [],
    device: [deviceKeys.all, codeKeys.all],
  },
  node: {},
};
