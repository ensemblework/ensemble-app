import { mockBootstrap } from '@/mocks/node';
import { mockNodeCreate } from '@/mocks/node-create';

import type { NodeMember } from './nodes';
import { mockNodeStore } from './nodes-mock';

const crew = () => mockNodeStore.directory().rooms.find((room) => room.id === 'r3')!;
const nodeMembers = () => crew().members.filter((member): member is NodeMember => member.kind === 'node');

beforeEach(() => mockNodeStore.reset());

describe('crew member changes (mock store, as the server does them)', () => {
  test('the fixture is the EnsembleWork crew with TechLead leading', () => {
    expect(crew().title).toBe('EnsembleWork');
    expect(nodeMembers().map((member) => member.node.name)).toEqual(['TechLead', 'SWE-1', 'SWE-2', 'Docs', 'issue-maintainer']);
    expect(crew().leadNodeIds).toEqual(['n6']);
  });

  test('add a node, and refuse one already there', async () => {
    const room = await mockNodeStore.addCrewNode('r3', 'n1');
    expect(room.members.some((member) => member.kind === 'node' && member.node.id === 'n1')).toBe(true);
    await expect(mockNodeStore.addCrewNode('r3', 'n1')).rejects.toThrow('@researcher is already here.');
  });

  test('make lead moves the crown', async () => {
    const swe = nodeMembers().find((member) => member.node.slug === 'swe-1')!;
    const room = await mockNodeStore.makeCrewLead('r3', swe.id);
    expect(room.leadNodeIds).toEqual(['n3']);
    expect(room.members.filter((member) => member.kind === 'node' && member.lead).map((member) => (member as NodeMember).node.slug)).toEqual(['swe-1']);
  });

  test('removing the lead hands the crown to the next node', async () => {
    const lead = nodeMembers().find((member) => member.node.id === 'n6')!;
    await mockNodeStore.removeCrewMember('r3', lead.id);
    expect(nodeMembers().map((member) => member.node.id)).not.toContain('n6');
    expect(crew().leadNodeIds).toEqual(['n3']);
  });

  test('rename refuses a title another crew has', async () => {
    await mockNodeStore.createCrew({ title: 'Research desk', nodeIds: ['n1'] });
    await expect(mockNodeStore.updateCrew('r3', { title: 'research desk' })).rejects.toThrow(/already have a crew or room/);
    const renamed = await mockNodeStore.updateCrew('r3', { title: 'Ensemble core', mode: 'independent' });
    expect(renamed.title).toBe('Ensemble core');
    expect(renamed.mode).toBe('independent');
  });

  test('a new crew is led by the picked lead, else its manager', async () => {
    const made = await mockNodeStore.createNode({ name: 'Manager', slug: 'manager', role: 'manager', charter: '', avatar: { shape: 'compass', color: '#D7B56F', eyes: 'line' } });
    const room = await mockNodeStore.createCrew({ title: 'Software team', nodeIds: ['n3', made.node.id] });
    expect(room.leadNodeIds).toEqual([made.node.id]);
    const picked = await mockNodeStore.createCrew({ title: 'Pair', nodeIds: ['n3', 'n7'], leadNodeId: 'n7' });
    expect(picked.leadNodeIds).toEqual(['n7']);
  });

  test('deleting a node takes its direct chat and its crew seats', async () => {
    await mockNodeStore.deleteNode('n1');
    const directory = mockNodeStore.directory();
    expect(directory.nodes.some((node) => node.id === 'n1')).toBe(false);
    expect(directory.rooms.some((room) => room.id === 'r1')).toBe(false);
    expect(mockNodeStore.routines().some((row) => row.nodeId === 'n1')).toBe(false);
  });

  test('the fixtures are not changed by actions', async () => {
    await mockNodeStore.deleteCrew('r3');
    expect(mockNodeCreate.directory.rooms.some((room) => room.id === 'r3')).toBe(true);
  });
});

describe('the chats list follows the store (mock mode)', () => {
  const avatar = { shape: 'hex', color: '#E07A5F', eyes: 'dot' };

  test('a node made in Create has its chat in the bootstrap', async () => {
    const { node, roomId } = await mockNodeStore.createNode({ name: 'Tester', slug: 'tester', role: 'tester', charter: '', avatar });
    const boot = mockNodeStore.withChanges(mockBootstrap);
    expect(boot.nodes.some((row) => row.id === node.id)).toBe(true);
    const room = boot.rooms.find((row) => row.id === roomId)!;
    expect(room.kind).toBe('dm');
    expect(room.members.some((member) => member.kind === 'node' && member.node.id === node.id)).toBe(true);
  });

  test('a crew made in Create has its chat; a deleted one and a deleted node leave', async () => {
    const crewRoom = await mockNodeStore.createCrew({ title: 'Research desk', nodeIds: ['n1', 'n8'] });
    expect(mockNodeStore.withChanges(mockBootstrap).rooms.find((row) => row.id === crewRoom.id)?.kind).toBe('crew');
    await mockNodeStore.deleteCrew('r3');
    await mockNodeStore.deleteNode('n4');
    const boot = mockNodeStore.withChanges(mockBootstrap);
    expect(boot.rooms.map((row) => row.id)).not.toContain('r3');
    expect(boot.rooms.some((row) => row.members.some((member) => member.kind === 'node' && member.node.id === 'n4') && row.kind === 'dm')).toBe(false);
    expect(boot.nodes.map((row) => row.id)).not.toContain('n4');
  });

  test('a renamed crew shows its new name', async () => {
    await mockNodeStore.updateCrew('r3', { title: 'Core team' });
    expect(mockNodeStore.withChanges(mockBootstrap).rooms.find((row) => row.id === 'r3')?.title).toBe('Core team');
  });
});

describe('node settings (mock store, as the server does them)', () => {
  test('autonomy merges key by key, the permission mode included; a bad mode is refused', async () => {
    await mockNodeStore.updateNode('n1', { autonomy: { sharedRooms: 'auto' } });
    const node = await mockNodeStore.updateNode('n1', { autonomy: { computerFiles: true, permissionMode: 'ask' } });
    expect(node.autonomy).toEqual({ sharedRooms: 'auto', computerFiles: true, permissionMode: 'ask' });
    await expect(mockNodeStore.updateNode('n1', { autonomy: { permissionMode: 'sometimes' } })).rejects.toThrow('Choose ask, review or unattended.');
  });

  test('pause and resume', async () => {
    expect((await mockNodeStore.updateNode('n1', { status: 'paused' })).status).toBe('paused');
    expect((await mockNodeStore.updateNode('n1', { status: 'active' })).status).toBe('active');
  });

  test('routines: make, turn off, delete', async () => {
    const made = await mockNodeStore.createRoutine({ title: 'Check prices', nodeId: 'n2', instruction: 'Check the list.', cron: '0 7 * * 1-5' });
    expect(made).toMatchObject({ roomId: 'r2', status: 'active', when: 'Weekdays at 07:00' });
    await mockNodeStore.updateRoutine(made.id, { status: 'paused' });
    expect(mockNodeStore.routines().find((row) => row.id === made.id)?.status).toBe('paused');
    await mockNodeStore.deleteRoutine(made.id);
    expect(mockNodeStore.routines().some((row) => row.id === made.id)).toBe(false);
  });

  test('memory: add, pin, archive, delete; pinned first, archived last', async () => {
    await mockNodeStore.addMemory('n1', 'Prefer short reports.');
    expect(mockNodeStore.memories('n1')[0]!.content).toBe('Cite the publisher page for every paper, never a preprint mirror.');
    const added = mockNodeStore.memories('n1').find((row) => row.content === 'Prefer short reports.')!;
    await mockNodeStore.changeMemory('n1', added.id, { archived: true });
    const after = mockNodeStore.memories('n1');
    expect(after.slice(-2).map((row) => row.id)).toContain(added.id);
    expect(after.slice(-2).every((row) => row.archived)).toBe(true);
    await mockNodeStore.changeMemory('n1', added.id, 'delete');
    expect(mockNodeStore.memories('n1').some((row) => row.id === added.id)).toBe(false);
  });
});
