type RoomLike = { id: string; kind: string; members: readonly ({ kind: 'node'; node: { id: string } } | { kind: 'person' })[] };

/** Pinned messages on the profiles. Pure, tested in `profiles.test.ts`. */

/** One pinned message as a line in the list: its first words, on one line. */
export function pinLabel(preview: string, max = 60): string {
  const line = preview.replace(/\s+/g, ' ').trim();
  if (!line) return 'Message';
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

/** A node's direct chat with you, for its profile's pinned messages. */
export function directChatOf(rooms: readonly RoomLike[] | undefined, nodeId: string): string | undefined {
  return rooms?.find((room) => room.kind === 'dm' && room.members.some((member) => member.kind === 'node' && member.node.id === nodeId))?.id;
}
