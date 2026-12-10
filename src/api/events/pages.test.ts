import { boardKeys } from '../hub/boards';
import { liveJobKeys } from '../hub/boards-jobs';
import { labelKeys } from '../hub/labels';
import { pageKeys } from '../hub/pages';
import { taskKeys } from '../hub/pages-task';
import type { QueryClient } from '@tanstack/react-query';

import { resumeDrawings, watchDrawings } from '../hub/drawing-notices';
import { whiteboardKeys } from '../hub/whiteboards';
import { applyLiveEvent, queriesForEvent } from '../live-events';

test('page, board, label and task events refresh the pages, boards and task pages', () => {
  expect(queriesForEvent('page')).toEqual(expect.arrayContaining([pageKeys.all, boardKeys.all]));
  expect(queriesForEvent('board')).toEqual(expect.arrayContaining([boardKeys.all, pageKeys.directories()]));
  expect(queriesForEvent('labels')).toEqual(expect.arrayContaining([labelKeys.all, boardKeys.all, pageKeys.all]));
  expect(queriesForEvent('task')).toEqual(expect.arrayContaining([boardKeys.all, taskKeys.all, pageKeys.directories()]));
  expect(queriesForEvent('agent')).toEqual(expect.arrayContaining([liveJobKeys.all, taskKeys.all]));
  expect(queriesForEvent('workspace')).toEqual(expect.arrayContaining([liveJobKeys.all, taskKeys.all]));
});

test('a whiteboard made, renamed or pictured elsewhere refreshes Whiteboards', () => {
  expect(queriesForEvent('whiteboard')).toEqual(expect.arrayContaining([whiteboardKeys.lists(), whiteboardKeys.details()]));
  expect(queriesForEvent('whiteboard')).not.toContainEqual(whiteboardKeys.all);
});

test('drawing.changed reaches the open boards, and the stream coming back makes them catch up', () => {
  const heard: unknown[] = [];
  let resumed = 0;
  const stop = watchDrawings({ notice: (notice) => heard.push(notice), resume: () => (resumed += 1) });
  const client = { invalidateQueries: () => undefined } as unknown as QueryClient;
  applyLiveEvent(client, 'drawing.changed', { kind: 'whiteboard', id: 'b1', taskId: null, documentId: 'b1', pageId: 'p1', seq: 3, clientId: 'web' });
  // A malformed notice is dropped.
  applyLiveEvent(client, 'drawing.changed', { documentId: 'b1' });
  resumeDrawings();
  stop();
  applyLiveEvent(client, 'drawing.changed', { documentId: 'b1', pageId: 'p1', seq: 4, clientId: null });
  expect(heard).toEqual([expect.objectContaining({ documentId: 'b1', pageId: 'p1', seq: 3, clientId: 'web' })]);
  expect(resumed).toBe(1);
});

test('whiteboard.live reaches the open boards, so who may draw is asked at once', () => {
  const live: string[] = [];
  const stop = watchDrawings({ notice: () => undefined, resume: () => undefined, live: (id) => live.push(id) });
  const client = { invalidateQueries: () => undefined } as unknown as QueryClient;
  applyLiveEvent(client, 'whiteboard.live', { id: 'b1' });
  applyLiveEvent(client, 'whiteboard.live', {});
  stop();
  expect(live).toEqual(['b1']);
});
