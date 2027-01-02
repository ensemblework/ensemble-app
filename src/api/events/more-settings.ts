import { deviceKeys } from '../hub/devices';
import { documentKeys } from '../hub/documents';
import { routineKeys } from '../hub/routines';
import { runKeys } from '../hub/runs';
import { settingsKeys } from '../hub/settings';
import { shellKeys } from '../hub/shell';
import type { AreaEvents } from './types';
import { WORK_MODELS, forModels } from './models';

/**
 * More, Settings and the account sheet. Hub events
 * (ensemblework/ensemble `apps/hub-api/src/routes/misc.ts` stream):
 * - `workspace {id: jobId}`: an agent job moved on → Runs and a run's detail.
 * - `routine {id, status}`: a routine started or finished → Routines, and its row in Runs.
 * - `documents {id}`: a file was added, changed or read → Files and the viewer.
 * - `settings.changed`: Settings, and the shell (name).
 * - `device {id}`: a computer paired, renamed or went offline → the sign-out list and the account sheet's count.
 */
export const moreSettingsEvents: AreaEvents = {
  hub: {
    workspace: [runKeys.all],
    routine: [routineKeys.all, runKeys.all],
    notification: [],
    documents: [documentKeys.all],
    'settings.changed': [shellKeys.all, settingsKeys.all],
    device: [deviceKeys.all],
  },
  node: {},
  models: {
    ...forModels(WORK_MODELS, [runKeys.all]),
    assistantRoutine: [routineKeys.all],
    document: [documentKeys.all],
    device: [deviceKeys.all],
    notification: [shellKeys.all],
  },
};
