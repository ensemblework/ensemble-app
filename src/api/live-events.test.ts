import type { QueryClient, QueryKey } from '@tanstack/react-query';

import { codeKeys } from './hub/code';
import { decisionKeys } from './hub/decisions';
import { applyKeys } from './hub/decisions-apply-view';
import { waitingKeys } from './hub/decisions-waiting';
import { deviceKeys } from './hub/devices';
import { routineKeys } from './hub/routines';
import { runKeys } from './hub/runs';
import { shellKeys } from './hub/shell';
import { threadKeys } from './hub/threads';
import { todayKeys } from './hub/today';
import { workKeys } from './hub/today-work';
import { watchDrawings } from './hub/drawing-notices';
import { applyLiveEvent, AREA_EVENTS, changedModels, HUB_EVENTS, mergeEventMaps, NODE_EVENTS, queriesForEvent, queriesForModels } from './live-events';
import { boardKeys } from './hub/boards';
import { pageKeys } from './hub/pages';
import { roleKeys } from './hub/roles';
import { settingsKeys } from './hub/settings';
import { nodeKeys } from './node/bootstrap';
import { mergeNodeFrame } from './node/frames';

const HUB_NAMES = ['decision', 'permission', 'question', 'agent', 'task', 'page', 'board', 'labels', 'routine', 'notification', 'settings.changed', 'device'] as const;
const NODE_NAMES = ['node.message', 'node.message.updated', 'node.status', 'node.room', 'node.needs', 'node.files', 'node.cards'] as const;

test('every live event in the design has a map entry', () => {
  for (const name of HUB_NAMES) expect(name in HUB_EVENTS).toBe(true);
  for (const name of NODE_NAMES) expect(name in NODE_EVENTS).toBe(true);
  expect('node.frame' in NODE_EVENTS).toBe(false);
  expect(queriesForEvent('node.frame')).toEqual([]);
  expect(queriesForEvent('ping')).toEqual([]);
});

test('events invalidate the queries that show that data', () => {
  // An ask answered or surfaced anywhere: Needs me, its count, the thread that shows it, what waits in the Node chats.
  expect(queriesForEvent('decision')).toEqual([decisionKeys.all, shellKeys.all, threadKeys.details(), nodeKeys.activity()]);
  expect(queriesForEvent('permission')).toEqual([decisionKeys.all, shellKeys.all]);
  expect(queriesForEvent('question')).toEqual([decisionKeys.all, shellKeys.all]);
  expect(queriesForEvent('approval')).toEqual([decisionKeys.all, shellKeys.all, nodeKeys.activity()]);
  // Other areas add their own queries to shared events: check each area's are there.
  expect(queriesForEvent('task')).toEqual(expect.arrayContaining([todayKeys.all, waitingKeys.all, shellKeys.all, threadKeys.list()]));
  expect(queriesForEvent('workspace')).toEqual(expect.arrayContaining([threadKeys.list(), threadKeys.details()]));
  expect(queriesForEvent('routine')).toEqual(expect.arrayContaining([todayKeys.brief, applyKeys.all, routineKeys.all, runKeys.all]));
  expect(queriesForEvent('node.needs')).toEqual(expect.arrayContaining([shellKeys.all, decisionKeys.all, nodeKeys.activity()]));
  expect(queriesForEvent('node.message')).toEqual(expect.arrayContaining([nodeKeys.bootstrap(), nodeKeys.activity()]));
  expect(queriesForEvent('node.room')).toEqual(expect.arrayContaining([nodeKeys.bootstrap(), nodeKeys.pinsAll()]));
  expect(queriesForEvent('agent')).toEqual(expect.arrayContaining([workKeys.live]));
  expect(queriesForEvent('workspace')).toEqual(expect.arrayContaining([workKeys.live]));
});

test('applyLiveEvent invalidates from the map and does not invalidate a frame', () => {
  const invalidated: QueryKey[] = [];
  const stored = new Map<string, unknown>();
  const client = {
    invalidateQueries: ({ queryKey }: { queryKey: QueryKey }) => {
      invalidated.push(queryKey);
    },
    getQueryData: (queryKey: QueryKey) => stored.get(JSON.stringify(queryKey)),
    setQueryData: (queryKey: QueryKey, data: unknown) => {
      stored.set(JSON.stringify(queryKey), data);
    },
  } as unknown as QueryClient;
  applyLiveEvent(client, 'decision', {});
  expect(invalidated).toEqual([decisionKeys.all, shellKeys.all, threadKeys.details(), nodeKeys.activity()]);

  invalidated.length = 0;
  applyLiveEvent(client, 'node.frame', {
    roomId: 'room-1',
    nodeId: 'node-1',
    turnId: 'turn-1',
    frame: { type: 'delta', text: 'Hello' },
  });
  expect(invalidated).toEqual([]);
  // Drafts live under their own key, so a refetch of the messages cannot drop them.
  expect(client.getQueryData(nodeKeys.drafts('room-1'))).toEqual([expect.objectContaining({ id: 'turn:turn-1', text: 'Hello', pending: true })]);
  expect(client.getQueryData(nodeKeys.messages('room-1'))).toBeUndefined();
});

test('node.frame deltas append and tool rows update the in-progress message', () => {
  const frame = (type: string, extra: object) => ({ roomId: 'r', nodeId: 'n', turnId: 't', frame: { type, ...extra } });
  let cache = mergeNodeFrame([], frame('delta', { text: 'Hel' }));
  cache = mergeNodeFrame(cache, frame('delta', { text: 'lo' }));
  cache = mergeNodeFrame(cache, frame('tool', { call: { id: 'c1', name: 'search', state: 'ok', summary: 'Done' } }));
  cache = mergeNodeFrame(cache, frame('status', { text: 'Working' }));
  expect(cache).toEqual([
    expect.objectContaining({
      text: 'Hello',
      status: 'Working',
      tools: [{ id: 'c1', name: 'search', state: 'ok', summary: 'Done' }],
    }),
  ]);

  const same = mergeNodeFrame(cache, { roomId: 'r' });
  expect(same).toBe(cache);
  // The server names the message that started the turn on nearly every frame: it is still this room's reply.
  expect(mergeNodeFrame(cache, { ...frame('delta', { text: '!' }), threadRootId: 'm1' })).not.toBe(cache);
  expect(mergeNodeFrame(cache, { ...frame('delta', { text: '!' }), threadRootId: null })).not.toBe(cache);
  expect(mergeNodeFrame(undefined, frame('delta', { text: 'x' }))).toEqual([expect.objectContaining({ text: 'x' })]);
});

test('area maps merge: an event several areas list refreshes each query once', () => {
  const a = ['a'] as const;
  const b = ['b'] as const;
  const merged = mergeEventMaps([{ x: [a] }, { x: [b, a], y: [] }]);
  expect(merged.x).toEqual([a, b]);
  expect(merged.y).toEqual([]);
  expect(queriesForEvent('toString')).toEqual([]);
  expect(queriesForEvent('board')).toEqual(expect.arrayContaining([todayKeys.all]));
  expect(queriesForEvent('device')).toEqual(expect.arrayContaining([deviceKeys.all, codeKeys.allRepos()]));
});

test('each area keeps hub events and Node events in their own map', () => {
  expect(AREA_EVENTS).toHaveLength(6);
  for (const area of AREA_EVENTS) {
    for (const name of Object.keys(area.hub)) expect(name.startsWith('node.')).toBe(false);
    for (const name of Object.keys(area.node)) expect(name.startsWith('node.')).toBe(true);
    expect('node.frame' in area.node).toBe(false);
  }
});

test('a whiteboard’s live frames go to the open boards and refresh nothing', () => {
  const invalidated: QueryKey[] = [];
  const client = { invalidateQueries: ({ queryKey }: { queryKey: QueryKey }) => void invalidated.push(queryKey) } as unknown as QueryClient;
  const frames: [string, unknown][] = [];
  const unwatch = watchDrawings({ notice: () => undefined, resume: () => undefined, frame: (event, data) => void frames.push([event, data]) });
  applyLiveEvent(client, 'drawing.watchers', { kind: 'whiteboard', id: 'b1', screens: 2, people: [] });
  applyLiveEvent(client, 'drawing.pointer', { kind: 'whiteboard', id: 'b1', x: 1, y: 2 });
  applyLiveEvent(client, 'drawing.live', { kind: 'whiteboard', id: 'b1', stroke: { id: 's' } });
  unwatch();
  applyLiveEvent(client, 'drawing.live', { kind: 'whiteboard', id: 'b1' });
  expect(frames.map(([event]) => event)).toEqual(['drawing.watchers', 'drawing.pointer', 'drawing.live']);
  expect(invalidated).toEqual([]);
});

test('a changed frame refreshes the screens that show the written models, each query once', () => {
  expect(queriesForModels(['agentDecision'])).toEqual(expect.arrayContaining([decisionKeys.all, shellKeys.all, threadKeys.details(), nodeKeys.activity()]));
  expect(queriesForModels(['taskPage'])).toEqual(expect.arrayContaining([pageKeys.all, boardKeys.all]));
  expect(queriesForModels(['workspaceJob'])).toEqual(expect.arrayContaining([threadKeys.list(), threadKeys.details(), runKeys.all, workKeys.live]));
  expect(queriesForModels(['agentRole'])).toEqual(expect.arrayContaining([roleKeys.all, nodeKeys.bootstrap()]));
  expect(queriesForModels(['task', 'task'])).toEqual(queriesForModels(['task']));
  expect(queriesForModels(['not-a-model'])).toEqual([]);
  expect(changedModels({ models: ['task', 3, null], ids: ['t1'] })).toEqual(['task']);
  expect(changedModels('not a frame')).toEqual([]);

  const invalidated: unknown[] = [];
  const client = { invalidateQueries: ({ queryKey }: { queryKey: QueryKey }) => invalidated.push(queryKey) } as unknown as QueryClient;
  applyLiveEvent(client, 'changed', { models: ['agentDecision', 'taskPage'], ids: ['d1', 'p1'] });
  expect(invalidated).toEqual(expect.arrayContaining([decisionKeys.all, pageKeys.all]));
  expect(invalidated).not.toContainEqual(settingsKeys.all);
  invalidated.length = 0;
  applyLiveEvent(client, 'changed', 'not a frame');
  expect(invalidated).toEqual([]);
});
