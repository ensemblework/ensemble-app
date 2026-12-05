import { THINKING_LEVELS, thinkingOf, type NodeInfo, type NodeModels, type NodeRoomInfo } from '@/api/node/nodes';
import { mockNodeCreate } from '@/mocks/node-create';
import { modelFieldLabel, modelGroups, modelValue, optionLabel, shortModelLabel } from '@/screens/node-create/models';

import { crewNodes, crewRoutinesOn, crewSubtitle, firstLine, nodeRoutineCount, yourNodesIn } from './crew-view';
import { formOf, nodeChanges } from './node-changes';
import { directChatOf, pinLabel } from './pins';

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
    expect(crewRoutinesOn(mockNodeCreate.routines, 'r3')).toBe(0);
    expect(crewRoutinesOn(mockNodeCreate.routines, 'r1')).toBe(1);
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

  test('groups in order, plans name their computer', () => {
    expect(modelGroups(models).map((group) => group.title)).toEqual(['Included', 'AI plans on your computers']);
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
