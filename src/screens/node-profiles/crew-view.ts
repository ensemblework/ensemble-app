import type { NodeInfo, NodeMember, NodeRoomInfo, NodeRoutine } from '@/api/node/nodes';

/**
 * What the crew and node profiles show, from the bootstrap's rooms and
 * nodes: the crew's nodes (lead first), its subtitle, which of the person's
 * nodes are in it, and routine counts.
 */

/** The crew's nodes, the lead first, then in the order they joined. */
export function crewNodes(room: NodeRoomInfo): NodeMember[] {
  const nodes = room.members.filter((member): member is NodeMember => member.kind === 'node');
  const isLead = (member: NodeMember) => member.lead ?? room.leadNodeIds.includes(member.node.id);
  return [...nodes.filter(isLead), ...nodes.filter((member) => !isLead(member))];
}

export function isLeadMember(room: NodeRoomInfo, member: NodeMember): boolean {
  return member.lead ?? room.leadNodeIds.includes(member.node.id);
}

/** "5 nodes · TechLead leads". */
export function crewSubtitle(room: NodeRoomInfo): string {
  const nodes = crewNodes(room);
  const count = `${nodes.length} ${nodes.length === 1 ? 'node' : 'nodes'}`;
  const lead = nodes.find((member) => isLeadMember(room, member));
  return lead ? `${count} · ${lead.node.name} leads` : count;
}

/** Each of the person's nodes, and its member id in the crew when it is in it (design 19: "✓ In the crew" or "+ Add"). */
export function yourNodesIn(room: NodeRoomInfo, nodes: readonly NodeInfo[]): { node: NodeInfo; memberId: string | null }[] {
  const members = crewNodes(room);
  return nodes.map((node) => ({ node, memberId: members.find((member) => member.node.id === node.id)?.id ?? null }));
}

/** Routines that run as this node. */
export function nodeRoutineCount(routines: readonly NodeRoutine[] | undefined, nodeId: string): number {
  return (routines ?? []).filter((routine) => routine.nodeId === nodeId).length;
}

/** Routines of this crew that are on ("0 on"). */
export function crewRoutinesOn(routines: readonly NodeRoutine[] | undefined, roomId: string): number {
  return (routines ?? []).filter((routine) => routine.roomId === roomId && routine.status === 'active').length;
}

/** The first line of a node's instructions, for the profile row. */
export function firstLine(text: string | null | undefined): string {
  return (text ?? '').split('\n').find((line) => line.trim())?.trim() ?? '';
}
