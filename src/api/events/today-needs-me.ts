import { decisionKeys } from '../hub/decisions';
import { applyKeys } from '../hub/decisions-apply-view';
import { waitingKeys } from '../hub/decisions-waiting';
import { shellKeys } from '../hub/shell';
import { todayKeys } from '../hub/today';
import { workKeys } from '../hub/today-work';
import type { AreaEvents } from './types';
import { NEEDS_MODELS, WORK_MODELS, forModels } from './models';

/**
 * Today and Needs me: decisions, the Needs me count (`shell`), Today's tasks,
 * reminders and brief, the live runs behind "Agents at work", and the routine
 * changes waiting for Apply. `approval`, `assistant.acted` and `undo.changed`
 * are events the hub publishes for the same data. `decisionKeys.all` covers
 * every Needs me list (requests, Node cards, Apply, blocked tasks).
 *
 * An ask is in Needs me the moment it is asked, and one answered anywhere (a
 * chat on the web or the phone, the CLI) leaves it at once: `decision`
 * (`{id, status}`: pending, held, answered), `approval` (`{source: "node"}`:
 * a node's card asked or answered) and `node.needs` (on the Node stream,
 * which is open with the hub stream whenever the app is in front).
 */
export const todayNeedsMeEvents: AreaEvents = {
  hub: {
    decision: [decisionKeys.all, shellKeys.all],
    permission: [decisionKeys.all, shellKeys.all],
    question: [decisionKeys.all, shellKeys.all],
    approval: [decisionKeys.all, shellKeys.all],
    task: [todayKeys.all, waitingKeys.all, shellKeys.all],
    board: [todayKeys.all],
    labels: [todayKeys.all],
    agent: [workKeys.live],
    workspace: [workKeys.live],
    routine: [todayKeys.brief, applyKeys.all],
    'assistant.acted': [todayKeys.all, applyKeys.all, waitingKeys.all, shellKeys.all],
    'undo.changed': [todayKeys.all, waitingKeys.all, shellKeys.all],
    'reminder.due': [todayKeys.all, shellKeys.all],
  },
  node: {
    // The chats' matching open cards are read again too, by id (`rereadOpenCards` in src/api/live-events.ts).
    'node.needs': [shellKeys.all, decisionKeys.all],
  },
  // Any write Today and Needs me show, even one whose writer sent no event (a connector's triage, a background job).
  models: {
    task: [todayKeys.all, waitingKeys.all, shellKeys.all],
    taskTransition: [todayKeys.all],
    completionRecord: [todayKeys.all],
    ...forModels(NEEDS_MODELS, [decisionKeys.all, shellKeys.all]),
    ...forModels(WORK_MODELS, [workKeys.live]),
    notification: [shellKeys.all],
    reminder: [todayKeys.all, shellKeys.all],
    assistantRoutine: [todayKeys.brief, applyKeys.all],
  },
};
