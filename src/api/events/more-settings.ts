import { shellKeys } from '../hub/shell';
import type { AreaEvents } from './types';

/** More, Settings and the account sheet: runs, routines, settings, notifications. */
export const moreSettingsEvents: AreaEvents = {
  hub: {
    routine: [],
    notification: [],
    'settings.changed': [shellKeys.all],
    device: [],
  },
  node: {},
};
