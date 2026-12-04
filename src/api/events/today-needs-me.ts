import { decisionKeys } from '../hub/decisions';
import { shellKeys } from '../hub/shell';
import { todayKeys } from '../hub/today';
import type { AreaEvents } from './types';

/**
 * Today and Needs me: decisions, the Needs me count (`shell`) and Today's
 * tasks and brief. `approval`, `assistant.acted` and `undo.changed` are events
 * the hub publishes for the same data.
 */
export const todayNeedsMeEvents: AreaEvents = {
  hub: {
    decision: [decisionKeys.all, shellKeys.all],
    permission: [decisionKeys.all, shellKeys.all],
    question: [decisionKeys.all, shellKeys.all],
    approval: [decisionKeys.all, shellKeys.all],
    task: [todayKeys.all, shellKeys.all],
    board: [todayKeys.all],
    labels: [todayKeys.all],
    routine: [todayKeys.brief],
    'assistant.acted': [todayKeys.all, shellKeys.all],
    'undo.changed': [todayKeys.all, shellKeys.all],
    'reminder.due': [shellKeys.all],
  },
  node: {
    'node.needs': [shellKeys.all, decisionKeys.all],
  },
};
