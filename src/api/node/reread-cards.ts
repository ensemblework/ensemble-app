import type { QueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { nodeKeys } from './bootstrap';
import { upsertMessage, type MessagePage } from './messages-cache';
import { waitsOnOwner } from './card-answers';
import { NodeMessageSchema, type NodeMessage } from './messages-schema';

const OneMessageSchema = z.object({ message: NodeMessageSchema }).loose();

/** One message by id (`GET /api/node/messages/:id`): a card read again. */
export function fetchMessage(id: string): Promise<NodeMessage> {
  return apiFetch(`/api/node/messages/${encodeURIComponent(id)}`, { schema: OneMessageSchema }).then((result) => result.message);
}

/**
 * The open ask cards in the chats loaded on this phone that `ids` are about (the card itself, or the card of that
 * decision), newest first, at most `limit`; every open one for `all`.
 */
export function openCardsAbout(pages: Iterable<MessagePage | undefined>, ids: ReadonlySet<string> | 'all', limit = 12): NodeMessage[] {
  const open = new Map<string, NodeMessage>();
  for (const page of pages) {
    for (const row of page?.messages ?? []) {
      if (row.kind !== 'approval' || row.local || !waitsOnOwner(row.data)) continue;
      const decisionId = typeof row.data.decisionId === 'string' ? row.data.decisionId : null;
      if (ids === 'all' || ids.has(row.id) || (decisionId !== null && ids.has(decisionId))) open.set(row.id, row);
    }
  }
  return [...open.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, limit);
}

/** A card read again replaces the chat's copy, unless that copy was answered meanwhile and the read is older. */
export function keepNewer(cached: NodeMessage | undefined, fetched: NodeMessage): boolean {
  return !(cached && !waitsOnOwner(cached.data) && waitsOnOwner(fetched.data));
}

let timer: ReturnType<typeof setTimeout> | null = null;
let wanted: Set<string> | 'all' = new Set();

/**
 * Needs me changed somewhere (`node.needs`, `id`: the decision or card it is about): the matching open cards in the
 * chats loaded here are read again, once per burst, so a card answered on the web or in Needs me settles in its chat
 * even when its own `node.message.updated` was missed, wherever it is in the chat (not only on the newest page).
 */
export function rereadOpenCards(client: QueryClient, id: string | null): void {
  if (config.useMocks) return;
  if (wanted !== 'all') {
    if (id) wanted.add(id);
    else wanted = 'all';
  }
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    const ids = wanted;
    wanted = new Set();
    const pages = client.getQueriesData<MessagePage>({ queryKey: [...nodeKeys.all, 'messages'] }).map(([, page]) => page);
    for (const card of openCardsAbout(pages, ids)) {
      void fetchMessage(card.id).then(
        (message) => {
          const key = nodeKeys.messages(message.roomId);
          const page = client.getQueryData<MessagePage>(key);
          if (!keepNewer(page?.messages.find((row) => row.id === message.id), message)) return;
          const next = upsertMessage(page, message);
          if (next) client.setQueryData(key, next);
        },
        () => undefined,
      );
    }
  }, 400);
}
