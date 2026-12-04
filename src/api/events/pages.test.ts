import { boardKeys } from '../hub/boards';
import { liveJobKeys } from '../hub/boards-jobs';
import { labelKeys } from '../hub/labels';
import { pageKeys } from '../hub/pages';
import { taskKeys } from '../hub/pages-task';
import { queriesForEvent } from '../live-events';

test('page, board, label and task events refresh the pages, boards and task pages', () => {
  expect(queriesForEvent('page')).toEqual(expect.arrayContaining([pageKeys.all, boardKeys.all]));
  expect(queriesForEvent('board')).toEqual(expect.arrayContaining([boardKeys.all, pageKeys.directories()]));
  expect(queriesForEvent('labels')).toEqual(expect.arrayContaining([labelKeys.all, boardKeys.all, pageKeys.all]));
  expect(queriesForEvent('task')).toEqual(expect.arrayContaining([boardKeys.all, taskKeys.all, pageKeys.directories()]));
  expect(queriesForEvent('agent')).toEqual(expect.arrayContaining([liveJobKeys.all, taskKeys.all]));
  expect(queriesForEvent('workspace')).toEqual(expect.arrayContaining([liveJobKeys.all, taskKeys.all]));
});
