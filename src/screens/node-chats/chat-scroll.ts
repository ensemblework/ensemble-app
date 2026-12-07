import type { TimelineItem } from './timeline';

/**
 * How the conversation sits in its list. The list is inverted: the newest
 * message is item 0 at the bottom, and the scroll offset is the distance
 * from it. Pure, tested in `chat-scroll.test.ts`.
 */

/**
 * Within this distance of the newest message, a new message or a growing
 * reply keeps you on the newest words (`autoscrollToTopThreshold`); further
 * up, what you read stays where it is.
 */
export const FOLLOW_WITHIN = 120;
/** Further than this from the newest message, the jump-to-latest button shows. */
export const JUMP_AFTER = 320;

/** Messages and the replies still being written, newest first, as the inverted list takes them. */
export function newestFirst(messageItems: readonly TimelineItem[], draftItems: readonly TimelineItem[]): TimelineItem[] {
  const items: TimelineItem[] = [];
  for (let index = draftItems.length - 1; index >= 0; index -= 1) items.push(draftItems[index]!);
  for (let index = messageItems.length - 1; index >= 0; index -= 1) items.push(messageItems[index]!);
  return items;
}

/** Where a message is drawn in the list, or -1 when it is not loaded (or drawn inside another reply). */
export function indexOfMessage(items: readonly TimelineItem[], messageId: string): number {
  return items.findIndex((item) => {
    if (item.type === 'day' || item.type === 'draft' || item.type === 'working' || item.type === 'waiting') return false;
    if (item.message.id === messageId) return true;
    return item.type === 'node' && item.cards.some((card) => card.message.id === messageId);
  });
}

/** Whether the jump-to-latest button shows at this distance from the newest message. */
export function showsJump(offsetFromLatest: number): boolean {
  return offsetFromLatest > JUMP_AFTER;
}
