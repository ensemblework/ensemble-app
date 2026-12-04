import type { Bootstrap, NodeRoom } from '@/api/node/bootstrap';
import { faceOf } from '@/api/node/bootstrap';
import { messagePreview } from '@/api/node/messages-schema';
import type { ClusterMember } from '@/components/member-cluster';
import { relativeTime } from '@/utils/relative-time';

/**
 * The Chats list, worked out from bootstrap: direct chats and crews (rooms
 * with other people and helpers' task rooms are not on the phone), newest
 * first, with unread counts and what waits for me. Pure, tested in
 * `chat-list.test.ts`.
 */
export type ChatFilter = 'all' | 'unread' | 'groups';

export type ChatRowModel = {
  id: string;
  kind: 'dm' | 'crew';
  title: string;
  /** The last message in one line, or "Start a conversation". */
  preview: string;
  /** No messages yet: the preview is a prompt, drawn fainter. */
  empty: boolean;
  /** The last message is private to me (a stop line, a card): a lock before it. */
  locked: boolean;
  time: string;
  unread: number;
  /** Things waiting for me here: "Needs you" instead of the time. */
  waiting: number;
  /** A direct chat's node face. */
  face?: { shape?: string; color?: string; eyes?: string };
  /** A crew's nodes, lead first. */
  members: ClusterMember[];
};

export const isListed = (room: Pick<NodeRoom, 'kind'>) => room.kind === 'dm' || room.kind === 'crew';

/** Conversations with something unread: the number beside the Unread filter. */
export function unreadConversations(rooms: readonly NodeRoom[]): number {
  return rooms.filter((room) => isListed(room) && room.unread > 0).length;
}

export function chatRows(boot: Pick<Bootstrap, 'rooms'> | undefined, waiting: ReadonlyMap<string, number>, filter: ChatFilter = 'all', now = new Date()): ChatRowModel[] {
  if (!boot) return [];
  return boot.rooms
    .filter(isListed)
    .filter((room) => (filter === 'unread' ? room.unread > 0 : filter === 'groups' ? room.kind === 'crew' : true))
    .slice()
    .sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''))
    .map((room) => rowFor(room, waiting.get(room.id) ?? 0, now));
}

function rowFor(room: NodeRoom, waiting: number, now: Date): ChatRowModel {
  const nodes = room.members.flatMap((member) => (member.kind === 'node' ? [member] : []));
  // The lead first, then the order they joined.
  const ordered = [...nodes.filter((member) => room.leadNodeIds.includes(member.node.id)), ...nodes.filter((member) => !room.leadNodeIds.includes(member.node.id))];
  const dmNode = room.kind === 'dm' ? nodes[0]?.node : undefined;
  const preview = room.last ? messagePreview(room.last) : '';
  return {
    id: room.id,
    kind: room.kind === 'crew' ? 'crew' : 'dm',
    title: dmNode?.name ?? room.title ?? 'Conversation',
    preview: preview || (room.last ? '' : 'Start a conversation'),
    empty: !room.last,
    locked: Boolean(room.last?.private),
    time: room.lastMessageAt ? relativeTime(room.lastMessageAt, now) : '',
    unread: room.unread,
    waiting,
    face: dmNode ? faceOf(dmNode.avatar) : undefined,
    members: ordered.map((member) => ({ id: member.node.id, appearance: faceOf(member.node.avatar), name: member.node.name })),
  };
}

/** "5 nodes · TechLead leads" under a crew's name. */
export function crewSubtitle(room: Pick<NodeRoom, 'members' | 'leadNodeIds'>): string {
  const nodes = room.members.flatMap((member) => (member.kind === 'node' ? [member.node] : []));
  const lead = nodes.find((node) => room.leadNodeIds.includes(node.id));
  const count = `${nodes.length} ${nodes.length === 1 ? 'node' : 'nodes'}`;
  return lead ? `${count} · ${lead.name} leads` : count;
}
