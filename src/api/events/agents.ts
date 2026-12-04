import { codeKeys } from '../hub/code';
import { deviceKeys } from '../hub/devices';
import { threadKeys } from '../hub/threads';
import type { AreaEvents } from './types';

/**
 * Agents: threads, their turns and paired computers.
 *
 * - `workspace` (`{id: jobId}`) fires when a turn is assigned, claimed, reports
 *   progress, steps or log, asks, finishes or is steered, often while a turn
 *   works: the thread list and the open threads read again. A live turn's
 *   steps and log are polled by the thread itself, so they are not listed.
 * - `task` (`{id, action}`) creates, deletes or restores a thread.
 * - `decision` answers or expires an ask a thread shows in place.
 * - `device` comes with each computer heartbeat as well as pairing changes:
 *   only the computers and their folder lists read again. An open diff in
 *   Changes review is not read through the computer again for it.
 * - `agent` (`{paused}`) changes nothing these screens show.
 */
export const agentsEvents: AreaEvents = {
  hub: {
    workspace: [threadKeys.list(), threadKeys.details()],
    task: [threadKeys.list()],
    decision: [threadKeys.details()],
    agent: [],
    device: [deviceKeys.all, codeKeys.allRepos()],
  },
  node: {},
};
