import { THINKING_LEVELS, thinkingOf, type NodeInfo, type NodeModels, type NodeRoomInfo } from '@/api/node/nodes';
import { mockNodeCreate } from '@/mocks/node-create';
import { memoryGroups, memoryMarkers } from '@/api/node/memory';
import { captureKept, captureShow, durationLabel } from '@/api/node/captures';
import { changeSnapshot, permissionsOf, readAutonomy, undoChange, withChanges } from '@/api/node/nodes';
import { nodePermissionMode, permissionModeTitle } from '@/api/node/permission-mode';
import { modelDetail, modelFieldLabel, modelRowValue, modelSections, modelValue, optionLabel, shortModelLabel } from '@/screens/node-create/models';

import { crewNodes, crewSubtitle, firstLine, nodeRoutineCount, yourNodesIn } from './crew-view';
import { formOf, nodeChanges } from './node-changes';
import { helperChoices, helperLabel } from './node-settings-view';
import { directChatOf, pinLabel } from './pins';
import { scheduleCron, scheduleLabel, untilLabel } from './routine-schedule';

const crew = mockNodeCreate.directory.rooms.find((room) => room.id === 'r3')! as NodeRoomInfo;
const researcher = mockNodeCreate.directory.nodes.find((node) => node.id === 'n1')! as NodeInfo;

describe('crew profile', () => {
  test('subtitle names the lead', () => {
    expect(crewSubtitle(crew)).toBe('5 nodes · TechLead leads');
    expect(crewSubtitle({ ...crew, leadNodeIds: [], members: crew.members.slice(0, 2).map((member) => (member.kind === 'node' ? { ...member, lead: false } : member)) })).toBe('1 node');
  });

  test('the lead comes first', () => {
    const moved = { ...crew, leadNodeIds: ['n8'], members: crew.members.map((member) => (member.kind === 'node' ? { ...member, lead: member.node.id === 'n8' } : member)) };
    expect(crewNodes(moved)[0]!.node.name).toBe('Docs');
  });

  test('your nodes say which are in the crew', () => {
    const rows = yourNodesIn(crew, mockNodeCreate.directory.nodes);
    expect(rows.filter((row) => row.memberId).map((row) => row.node.name)).toEqual(['TechLead', 'SWE-1', 'SWE-2', 'Docs', 'issue-maintainer']);
    expect(rows.filter((row) => !row.memberId).map((row) => row.node.name)).toEqual(['browse-amazon', 'Flight-booking', 'Researcher', 'steam-buy']);
  });

  test('routine counts', () => {
    expect(nodeRoutineCount(mockNodeCreate.routines, 'n1')).toBe(2);
    expect(nodeRoutineCount(mockNodeCreate.routines, 'n2')).toBe(0);
  });

  test("instructions' first line", () => {
    expect(firstLine('\n  Investigates questions.\n- More')).toBe('Investigates questions.');
    expect(firstLine(null)).toBe('');
  });
});

describe('models', () => {
  const models: NodeModels = mockNodeCreate.models;

  test('labels', () => {
    expect(shortModelLabel('GPT-6 Luna (2026-09-22)')).toBe('GPT-6 Luna');
    expect(modelFieldLabel(models, { provider: null, model: null })).toBe('Default (GPT-5 mini)');
    expect(modelFieldLabel(models, { provider: 'included', model: 'gpt-6-luna' })).toBe('GPT-6 Luna');
    expect(modelValue(models, { provider: null, model: null })).toBe('GPT-5 mini');
    expect(modelValue(models, { provider: 'x', model: 'unknown-model' })).toBe('unknown-model');
    expect(modelFieldLabel(undefined, { provider: null, model: null })).toBe('Default');
  });

  test("sections in the web's words and order, plans name their computer", () => {
    expect(modelSections(models).map((group) => [group.title, group.sub ?? null])).toEqual([
      ['Included with Ensemble', 'Everyday'],
      ['Your AI plans on MacBook Pro', null],
    ]);
    const more = { ...models, options: [...models.options, { provider: 'included', model: 'big', label: 'Big', group: 'included', role: 'step-up' }, { provider: 'openai', model: 'gpt-6', label: 'GPT-6', group: 'keys', vendor: 'OpenAI' }] };
    expect(modelSections(more).map((group) => [group.title, group.sub ?? null])).toEqual([
      ['Included with Ensemble', 'Everyday'],
      ['Included with Ensemble', 'Step-up: harder work, more credits'],
      ['Your API keys', 'OpenAI'],
      ['Your AI plans on MacBook Pro', null],
    ]);
    expect(optionLabel(models.options[2]!)).toBe('Claude Code on MacBook Pro');
  });
});

describe('edit node', () => {
  test('nothing changed sends nothing', () => {
    expect(nodeChanges(researcher, formOf(researcher))).toEqual({});
  });

  test('only changed fields are sent, the look in the server’s names', () => {
    const form = { ...formOf(researcher), name: ' Researcher 2 ', look: { shape: 'bloom' as const, color: '#E8A3B5', eyes: 'sleepy' as const } };
    expect(nodeChanges(researcher, form)).toEqual({ name: 'Researcher 2', avatar: { shape: 'bloom', color: '#E8A3B5', eyes: 'sleepy' } });
  });

  test('picking the default model clears it', () => {
    const withModel = { ...researcher, provider: 'included', model: 'gpt-6-luna' };
    expect(nodeChanges(withModel, { ...formOf(withModel), model: { provider: null, model: null } })).toEqual({ model: null, provider: null });
  });
});

describe('thinking level and pinned messages', () => {
  test('a node without a known level reads as low, the server default', () => {
    expect(thinkingOf({ effort: 'high' })).toBe('high');
    expect(thinkingOf({ effort: 'medium' })).toBe('medium');
    expect(thinkingOf({ effort: null })).toBe('low');
    expect(thinkingOf({ effort: 'max' })).toBe('low');
    expect(THINKING_LEVELS).toEqual(['low', 'medium', 'high']);
  });

  test('a pin reads as one short line', () => {
    expect(pinLabel('  sure,\n please go ahead  ')).toBe('sure, please go ahead');
    expect(pinLabel('')).toBe('Message');
    expect(pinLabel('a'.repeat(80))).toHaveLength(60);
    expect(pinLabel('a'.repeat(80)).endsWith('…')).toBe(true);
  });

  test("a node's direct chat is found from its rooms", () => {
    const rooms = mockNodeCreate.directory.rooms as NodeRoomInfo[];
    expect(directChatOf(rooms, 'n1')).toBe('r1');
    expect(directChatOf(rooms, 'nope')).toBeUndefined();
  });
});

describe('node settings', () => {
  test('permissions read with the server defaults, and an unknown value reads as unset', () => {
    expect(permissionsOf({})).toEqual({ sharedRooms: 'ask', computerFiles: false, computerWork: 'auto', createNodes: 'ask', helpers: 4 });
    const autonomy = readAutonomy({ sharedRooms: 'auto', computerFiles: true, computerWork: 'sometimes', helpers: 0, permissionMode: 'ask', other: 1 });
    expect(autonomy).toEqual({ sharedRooms: 'auto', computerFiles: true, helpers: 0, permissionMode: 'ask' });
    expect(permissionsOf({ autonomy })).toMatchObject({ sharedRooms: 'auto', computerFiles: true, computerWork: 'auto', helpers: 0 });
    expect(readAutonomy(null)).toEqual({});
  });

  test('a change shows as the server applies it', () => {
    const node = { id: 'n1', autonomy: { sharedRooms: 'auto' as const }, provider: null, model: null };
    expect(withChanges(node, { autonomy: { computerFiles: true } }).autonomy).toEqual({ sharedRooms: 'auto', computerFiles: true });
    expect(withChanges(node, { model: 'gpt-6-luna' })).toMatchObject({ model: 'gpt-6-luna', provider: 'included' });
    expect(withChanges({ ...node, model: 'x', provider: 'keys' }, { model: null })).toMatchObject({ model: null, provider: null });
  });

  test('permission mode: what the node stores, else Review only', () => {
    expect(nodePermissionMode({ autonomy: { permissionMode: 'unattended' } })).toBe('unattended');
    expect(nodePermissionMode({ autonomy: {} })).toBe('review');
    expect(nodePermissionMode({ autonomy: { permissionMode: 'sometimes' } })).toBe('review');
    expect(nodePermissionMode(undefined)).toBe('review');
    expect(permissionModeTitle('review')).toBe('Review only');
  });

  test('a failed change puts back only its own fields', () => {
    const node = { id: 'n1', effort: 'low', autonomy: { computerWork: 'auto', grant: 'read' }, provider: null, model: null } as Record<string, unknown>;
    // Two saves in flight: Work on your computer, then Posting. The first fails after the second showed.
    const first = changeSnapshot(node, { autonomy: { computerWork: 'ask' } });
    const afterFirst = withChanges(node, { autonomy: { computerWork: 'ask' } });
    const second = changeSnapshot(afterFirst, { autonomy: { sharedRooms: 'auto' } });
    const afterBoth = withChanges(afterFirst, { autonomy: { sharedRooms: 'auto' } });
    const firstUndone = undoChange(afterBoth, first);
    expect(firstUndone.autonomy).toEqual({ computerWork: 'auto', grant: 'read', sharedRooms: 'auto' });
    // The second fails too: the key it added goes, the rest stays.
    expect(undoChange(firstUndone, second).autonomy).toEqual({ computerWork: 'auto', grant: 'read' });
    // A model change puts back its provider with it; other fields are untouched.
    const model = changeSnapshot(node, { model: 'gpt-6-luna' });
    expect(undoChange({ ...withChanges(node, { model: 'gpt-6-luna' }), effort: 'high' }, model)).toMatchObject({ model: null, provider: null, effort: 'high' });
  });

  test('helpers at once', () => {
    expect([1, 4, 0].map(helperLabel)).toEqual(['1', '4 (the default)', 'No limit']);
    expect(helperChoices(4)).toEqual([1, 2, 4, 6, 8, 12, 16, 0]);
    expect(helperChoices(5)).toEqual([1, 2, 4, 5, 6, 8, 12, 16, 0]);
  });

  test('model row value and line, as the web', () => {
    const models = mockNodeCreate.models;
    expect(modelRowValue(models, { provider: null, model: null })).toBe('GPT-5 mini · Included');
    expect(modelRowValue(models, { provider: 'included', model: 'gpt-6-luna' })).toBe('GPT-6 Luna · Included');
    expect(modelRowValue(models, { provider: 'claude-code', model: 'claude-code' })).toBe('Claude Code · Claude Code');
    expect(modelRowValue(models, { provider: 'x', model: 'unknown-model' })).toBe('unknown-model · x');
    expect(modelRowValue(models, { provider: 'ensemble', model: 'gone-model' })).toBe('gone-model · Included');
    expect(modelRowValue({ ...models, options: models.options.map((row) => ({ ...row, vendor: undefined })) }, { provider: 'claude-code', model: 'claude-code' })).toBe('Claude Code · claude-code');
    expect(modelDetail(models.options[2]!)).toBe('Claude Code on MacBook Pro');
    expect(modelDetail({ ...models.options[0]!, role: 'step-up', relativeCost: 3 })).toBe('Step-up · 3× credits');
    expect(modelDetail({ provider: 'openai', model: 'gpt-6', label: 'GPT-6', group: 'keys' })).toBe('Your openai key');
  });

  test('routine schedules', () => {
    expect(scheduleCron('daily', 9)).toBe('0 9 * * *');
    expect(scheduleCron('weekdays', 7)).toBe('0 7 * * 1-5');
    expect(scheduleCron('weekly', 18)).toBe('0 18 * * 1');
    expect(scheduleCron('hourly', 9)).toBe('0 * * * *');
    expect(scheduleLabel('weekdays', 7)).toBe('Weekdays at 07:00');
    expect(scheduleLabel('hourly', 7)).toBe('Every hour');
    const now = Date.parse('2026-12-15T09:00:00.000Z');
    expect(untilLabel('2026-12-15T09:20:00.000Z', now)).toBe('in 20 minutes');
    expect(untilLabel('2026-12-15T12:00:00.000Z', now)).toBe('in 3 hours');
    expect(untilLabel('2026-12-16T09:00:00.000Z', now)).toBe('tomorrow');
    expect(untilLabel(null, now)).toBeNull();
  });

  test('memory: live and archived apart, markers in the web words', () => {
    const rows = mockNodeCreate.memories.n1!;
    const { live, archived } = memoryGroups([...rows, { id: 'old', content: 'Replaced', supersededById: 'mem1' }]);
    expect(live.map((row) => row.id)).toEqual(['mem1', 'mem2', 'mem3']);
    expect(archived.map((row) => row.id)).toEqual(['mem4']);
    expect(memoryMarkers(rows[0]!)).toEqual(['Pinned']);
    expect(memoryMarkers(rows[1]!)).toEqual(['All your nodes']);
    expect(memoryMarkers(rows[2]!)).toEqual(['Key: reading-list']);
    expect(memoryMarkers({ id: 'x', content: 'y', scope: 'room', scopeTitle: 'Launch' })).toEqual(['In “Launch”']);
  });

  test('captures: how each shows, and which cannot be opened', () => {
    expect(captureShow({ mime: 'image/png', name: 'a.png' })).toBe('image');
    expect(captureShow({ mime: 'image/svg+xml', name: 'a.svg' })).toBe('file');
    expect(captureShow({ mime: 'video/mp4', name: 'a.mp4' })).toBe('video');
    expect(captureShow({ mime: null, name: 'b.jpeg' })).toBe('image');
    expect(captureKept({ held: true })).toBe('held');
    expect(captureKept({ local: true })).toBe('local');
    expect(captureKept({})).toBeNull();
    expect(durationLabel(42_000)).toBe('0:42');
    expect(durationLabel(0)).toBeNull();
  });
});
