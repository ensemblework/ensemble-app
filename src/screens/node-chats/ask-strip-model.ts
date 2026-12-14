import { withLocalAnswer, type LocalAnswer } from '@/api/node/card-answers';
import { approvalState, messagePreview, type ChatMessage } from '@/api/node/messages-schema';

import { cardsIn, type TimelineItem } from './timeline';

/** Owner cards that show something rather than ask (a live session, a device code): never in the strip. */
const SHOWN = new Set(['live', 'device_code']);

/**
 * The questions in this chat that still wait for me, oldest first: my own cards (only their owner answers them)
 * still pending, with what I answered here counted as answered.
 */
export function waitingAsks(items: readonly TimelineItem[], meId: string, local: Readonly<Record<string, LocalAnswer>>): ChatMessage[] {
  return [...cardsIn(items).values()]
    .filter((message) => message.authorAccountId === meId && !message.local && !SHOWN.has(String(message.data.type)))
    .filter((message) => approvalState({ kind: message.kind, data: withLocalAnswer(message.data, local[message.id]) }) === 'pending')
    .sort((a, b) => a.seq - b.seq);
}

/** One line naming a question: its first line, else its title. */
export function askLine(message: ChatMessage): string {
  const title = typeof message.data.title === 'string' ? message.data.title.trim() : '';
  const first = messagePreview(message);
  return first && title && !first.includes(title) ? `${first} · ${title}` : first || title || 'A question for you';
}
