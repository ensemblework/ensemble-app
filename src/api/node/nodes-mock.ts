import { mockNodeCreate } from '@/mocks/node-create';

import { ApiError } from '../client';
import type { Bootstrap, RoomMember } from './bootstrap';
import type { NodeCapture } from './captures';
import type { CrewChanges, NewCrewInput } from './crews';
import type { MemoryChange, NodeMemory } from './memory';
import type { NewNodeInput, NewRoutineInput, NodeChanges, NodeDirectory, NodeInfo, NodeMember, NodeRoomInfo, NodeRoutine } from './nodes';

/**
 * Mock mode only: the Node create fixtures as a small in-memory server, so
 * every action on these screens works with no account. Refusals use the
 * server's words (`apps/hub-api/src/node/routes.ts`). Nothing is saved.
 */

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const wait = () => new Promise((resolve) => setTimeout(resolve, 250));
const norm = (value: string) => value.trim().toLowerCase();

let state: NodeDirectory = clone(mockNodeCreate.directory);
let routines: NodeRoutine[] = clone(mockNodeCreate.routines);
let memories: Record<string, NodeMemory[]> = clone(mockNodeCreate.memories);
let next = 100;
const newId = (prefix: string) => `${prefix}${(next += 1)}`;

function room(id: string): NodeRoomInfo {
  const found = state.rooms.find((row) => row.id === id);
  if (!found) throw new ApiError(404, 'That room is not available.');
  return found;
}

function nodeMembers(target: NodeRoomInfo): NodeMember[] {
  return target.members.filter((member): member is NodeMember => member.kind === 'node');
}

/** Members' `lead` follows `leadNodeIds`, as the server's room view does. */
function view(target: NodeRoomInfo): NodeRoomInfo {
  for (const member of nodeMembers(target)) member.lead = target.leadNodeIds.includes(member.node.id);
  return clone(target);
}

/** The server's words for the schedules the phone makes (`routine-schedule.ts`). */
function mockWhen(cron: string): string {
  const [minute = '0', hour = '9', , , days = '*'] = cron.split(' ');
  const time = `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
  if (hour === '*') return 'Every hour';
  if (days === '1-5') return `Weekdays at ${time}`;
  if (days === '1') return `Mondays at ${time}`;
  return `Every day at ${time}`;
}

function titleTaken(title: string, except?: string) {
  return state.rooms.some((row) => row.kind !== 'dm' && row.id !== except && norm(row.title ?? '') === norm(title));
}

export const mockNodeStore = {
  directory(): NodeDirectory {
    const included = mockNodeCreate.models.options.filter((row) => row.group === 'included');
    return clone({ ...state, models: { default: mockNodeCreate.models.default, options: included } });
  },

  models() {
    return clone(mockNodeCreate.models);
  },

  routines() {
    return clone(routines.filter((row) => state.nodes.some((node) => node.id === row.nodeId)));
  },

  async createRoutine(input: NewRoutineInput): Promise<NodeRoutine> {
    await wait();
    const node = state.nodes.find((row) => row.id === input.nodeId);
    if (!node) throw new ApiError(404, 'That node is not one of yours.');
    const dm = state.rooms.find((row) => row.kind === 'dm' && nodeMembers(row).some((member) => member.node.id === node.id));
    const made: NodeRoutine = { id: newId('rt'), title: input.title, nodeId: node.id, roomId: input.roomId ?? dm?.id ?? null, status: 'active', trigger: 'schedule', when: mockWhen(input.cron), nextRunAt: null, lastRunAt: null };
    routines = [...routines, made];
    return clone(made);
  },

  async updateRoutine(id: string, changes: { status: 'active' | 'paused' }): Promise<NodeRoutine> {
    await wait();
    const found = routines.find((row) => row.id === id);
    if (!found) throw new ApiError(404, 'That routine is not yours.');
    found.status = changes.status;
    return clone(found);
  },

  async runRoutine(id: string): Promise<void> {
    await wait();
    const found = routines.find((row) => row.id === id);
    if (!found) throw new ApiError(404, 'That routine is not yours.');
    found.lastRunAt = new Date().toISOString();
  },

  async deleteRoutine(id: string): Promise<void> {
    await wait();
    routines = routines.filter((row) => row.id !== id);
  },

  memories(nodeId: string): NodeMemory[] {
    const rows = memories[nodeId] ?? [];
    // The server's order: live ones (pinned, then newest), then archived ones.
    const rank = (row: NodeMemory) => (row.archived ? 2 : row.pinned ? 0 : 1);
    return clone([...rows].sort((a, b) => rank(a) - rank(b)));
  },

  async addMemory(nodeId: string, content: string): Promise<void> {
    await wait();
    const words = content.trim();
    if (!words) throw new ApiError(400, 'Say what to remember.');
    memories = { ...memories, [nodeId]: [{ id: newId('mem'), content: words, createdAt: new Date().toISOString(), scope: 'node', pinned: false, archived: false, supersededById: null }, ...(memories[nodeId] ?? [])] };
  },

  async changeMemory(nodeId: string, memoryId: string, change: MemoryChange): Promise<void> {
    await wait();
    const rows = memories[nodeId] ?? [];
    if (!rows.some((row) => row.id === memoryId)) throw new ApiError(404, 'That memory is not available.');
    memories = {
      ...memories,
      [nodeId]: change === 'delete' ? rows.filter((row) => row.id !== memoryId) : rows.map((row) => (row.id === memoryId ? { ...row, ...change } : row)),
    };
  },

  captures(nodeId: string): NodeCapture[] {
    return clone(mockNodeCreate.captures[nodeId] ?? []);
  },

  async createNode(input: NewNodeInput): Promise<{ node: NodeInfo; roomId: string }> {
    await wait();
    if (state.nodes.some((row) => norm(row.name) === norm(input.name))) throw new ApiError(409, `You already have a node called “${input.name.trim()}”. Pick another name.`);
    if (state.nodes.some((row) => row.slug === input.slug)) throw new ApiError(409, `Another of your nodes is already @${input.slug}. Pick another handle.`);
    if (state.nodes.length >= 24) throw new ApiError(409, 'You have 24 nodes, the most one account can have.');
    const made: NodeInfo = {
      id: newId('n'),
      slug: input.slug,
      name: input.name.trim(),
      role: input.role.trim(),
      avatar: input.avatar,
      charter: input.charter,
      provider: input.model ? (input.provider ?? 'included') : null,
      model: input.model ?? null,
      status: 'active',
      templateId: input.templateId ?? null,
    };
    const dm: NodeRoomInfo = {
      id: newId('r'),
      kind: 'dm',
      title: made.name,
      createdBy: state.me.id,
      leadNodeIds: [],
      members: [
        { id: newId('m'), kind: 'person', handle: 'akash', me: true },
        { id: newId('m'), kind: 'node', handle: made.slug, lead: false, node: made },
      ],
    };
    state = { ...state, nodes: [...state.nodes, made], rooms: [...state.rooms, dm] };
    return { node: clone(made), roomId: dm.id };
  },

  async updateNode(id: string, changes: NodeChanges): Promise<NodeInfo> {
    await wait();
    const current = state.nodes.find((row) => row.id === id);
    if (!current) throw new ApiError(404, 'That node is not available.');
    if (changes.name !== undefined && state.nodes.some((row) => row.id !== id && norm(row.name) === norm(changes.name ?? ''))) {
      throw new ApiError(409, `You already have a node called “${changes.name.trim()}”. Pick another name.`);
    }
    if (changes.slug !== undefined && state.nodes.some((row) => row.id !== id && row.slug === changes.slug)) {
      throw new ApiError(409, `Another of your nodes is already @${changes.slug}. Pick another handle.`);
    }
    const { provider, model, autonomy, ...rest } = changes;
    // As the server today: it keeps the autonomy fields it knows, and drops `permissionMode` (SYSTEM_DESIGN.md §13, S24).
    const { permissionMode: _dropped, ...kept } = autonomy ?? {};
    const updated: NodeInfo = {
      ...current,
      ...rest,
      ...(rest.name !== undefined ? { name: rest.name.trim() } : {}),
      ...(model !== undefined ? { model, provider: model ? (provider ?? 'included') : null } : {}),
      ...(autonomy ? { autonomy: { ...current.autonomy, ...kept } } : {}),
    };
    state = {
      ...state,
      nodes: state.nodes.map((row) => (row.id === id ? updated : row)),
      rooms: state.rooms.map((row) => ({
        ...row,
        title: row.kind === 'dm' && nodeMembers(row).some((member) => member.node.id === id) ? updated.name : row.title,
        members: row.members.map((member) => (member.kind === 'node' && member.node.id === id ? { ...member, handle: updated.slug, node: updated } : member)),
      })),
    };
    return clone(updated);
  },

  async deleteNode(id: string): Promise<void> {
    await wait();
    state = {
      ...state,
      nodes: state.nodes.filter((row) => row.id !== id),
      rooms: state.rooms
        .filter((row) => !(row.kind === 'dm' && nodeMembers(row).some((member) => member.node.id === id)))
        .map((row) => ({ ...row, leadNodeIds: row.leadNodeIds.filter((lead) => lead !== id), members: row.members.filter((member) => !(member.kind === 'node' && member.node.id === id)) })),
    };
  },

  async createCrew(input: NewCrewInput): Promise<NodeRoomInfo> {
    await wait();
    const title = input.title.trim();
    if (!title) throw new ApiError(400, 'Give the crew a name.');
    if (titleTaken(title)) throw new ApiError(409, `You already have a crew or room called “${title}”. Pick another name.`);
    const picked = input.nodeIds.map((id) => state.nodes.find((row) => row.id === id));
    if (picked.some((row) => !row)) throw new ApiError(404, 'That node is not available.');
    const members = picked as NodeInfo[];
    const lead = members.find((row) => row.id === input.leadNodeId) ?? members.find((row) => row.role === 'manager') ?? members[0]!;
    const crew: NodeRoomInfo = {
      id: newId('r'),
      kind: 'crew',
      title,
      createdBy: state.me.id,
      leadNodeIds: [lead.id],
      mode: 'coordinated',
      members: [
        { id: newId('m'), kind: 'person', handle: 'akash', me: true },
        ...members.map((row) => ({ id: newId('m'), kind: 'node' as const, handle: row.slug, lead: row.id === lead.id, node: row })),
      ],
    };
    state = { ...state, rooms: [...state.rooms, crew] };
    return view(crew);
  },

  async updateCrew(roomId: string, changes: CrewChanges): Promise<NodeRoomInfo> {
    await wait();
    const target = room(roomId);
    const title = changes.title?.trim();
    if (title !== undefined) {
      if (!title) throw new ApiError(400, 'Give it a name.');
      if (titleTaken(title, roomId)) throw new ApiError(409, `You already have a crew or room called “${title}”. Pick another name.`);
      target.title = title;
    }
    if (changes.mode) target.mode = changes.mode;
    if (changes.leadNodeIds) target.leadNodeIds = changes.leadNodeIds;
    return view(target);
  },

  async addCrewNode(roomId: string, nodeId: string): Promise<NodeRoomInfo> {
    await wait();
    const target = room(roomId);
    const added = state.nodes.find((row) => row.id === nodeId);
    if (!added) throw new ApiError(404, 'That node is not available.');
    if (nodeMembers(target).some((member) => member.node.id === nodeId)) throw new ApiError(409, `@${added.slug} is already here.`);
    if (nodeMembers(target).length >= 24) throw new ApiError(409, 'A crew holds at most 24 nodes.');
    target.members = [...target.members, { id: newId('m'), kind: 'node', handle: added.slug, lead: false, node: added }];
    return view(target);
  },

  async removeCrewMember(roomId: string, memberId: string): Promise<void> {
    await wait();
    const target = room(roomId);
    const member = target.members.find((row) => row.id === memberId);
    if (!member) throw new ApiError(404, 'That member is not in this room.');
    target.members = target.members.filter((row) => row.id !== memberId);
    if (member.kind === 'node' && target.leadNodeIds.includes(member.node.id)) {
      const remaining = nodeMembers(target);
      const lead = remaining.find((row) => row.node.role === 'manager') ?? remaining[0];
      target.leadNodeIds = lead ? [lead.node.id] : [];
    }
    view(target);
  },

  async makeCrewLead(roomId: string, memberId: string): Promise<NodeRoomInfo> {
    await wait();
    const target = room(roomId);
    const member = nodeMembers(target).find((row) => row.id === memberId);
    if (!member) throw new ApiError(404, 'That is not one of your nodes in this room.');
    target.leadNodeIds = [member.node.id];
    return view(target);
  },

  async deleteCrew(roomId: string): Promise<void> {
    await wait();
    room(roomId);
    state = { ...state, rooms: state.rooms.filter((row) => row.id !== roomId) };
  },

  exportMarkdown(roomId: string): string {
    const target = room(roomId);
    return [`# ${target.title ?? 'Crew'}`, '', `Exported from Ensemble Node on ${new Date().toISOString()}.`, '', '**@techlead** · 2026-12-04T09:00:00.000Z', '', 'Mock export: no messages in mock mode.', ''].join('\n');
  },

  /**
   * The chats list's fixture (`src/mocks/node.ts`, the same ids) with what Create
   * and the profiles changed here: a node or crew made here gets its chat, an
   * edit shows in the list and the chat, a deleted one leaves. Read by
   * `useNodeBootstrap` in mock mode, so the chat Create opens is there.
   */
  withChanges(base: Bootstrap): Bootstrap {
    const madeNodes = new Set(mockNodeCreate.directory.nodes.map((row) => row.id));
    const madeRooms = new Set(mockNodeCreate.directory.rooms.map((row) => row.id));
    const nodes = new Map(state.nodes.map((row) => [row.id, row]));
    const rooms = new Map(state.rooms.map((row) => [row.id, row]));
    const gone = (id: string) => madeNodes.has(id) && !nodes.has(id);
    const node = <T extends { id: string }>(row: T): T => {
      const now = nodes.get(row.id);
      return now ? { ...row, name: now.name, slug: now.slug, role: now.role, avatar: now.avatar } : row;
    };
    const member = (row: RoomMember): RoomMember => (row.kind === 'node' ? { ...row, handle: nodes.get(row.node.id)?.slug ?? row.handle, node: node(row.node) } : row);
    const kept = base.rooms
      .filter((row) => !(madeRooms.has(row.id) && !rooms.has(row.id)))
      .filter((row) => !(row.kind === 'dm' && row.members.some((one) => one.kind === 'node' && gone(one.node.id))))
      .map((row) => {
        const now = rooms.get(row.id);
        if (now && row.kind === 'crew') return { ...row, title: now.title, leadNodeIds: now.leadNodeIds, members: clone(now.members) as RoomMember[] };
        return { ...row, title: row.kind === 'dm' && now ? now.title : row.title, members: row.members.map(member) };
      });
    const known = new Set(base.rooms.map((row) => row.id));
    const added = state.rooms
      .filter((row) => !known.has(row.id))
      .map((row) => ({
        id: row.id,
        kind: row.kind === 'crew' ? ('crew' as const) : ('dm' as const),
        title: row.title,
        lastSeq: 0,
        lastMessageAt: null,
        leadNodeIds: row.leadNodeIds,
        pinned: [],
        members: clone(row.members) as RoomMember[],
        unread: 0,
        last: null,
      }));
    const baseNodes = new Set(base.nodes.map((row) => row.id));
    return {
      ...base,
      nodes: [...base.nodes.filter((row) => !gone(row.id)).map(node), ...state.nodes.filter((row) => !baseNodes.has(row.id)).map((row) => ({ ...clone(row), status: 'active' }))],
      rooms: [...added, ...kept],
    };
  },

  /** Tests: start again from the fixtures. */
  reset() {
    state = clone(mockNodeCreate.directory);
    routines = clone(mockNodeCreate.routines);
    memories = clone(mockNodeCreate.memories);
    next = 100;
  },
};
