import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { apiFetch } from '../client';
import { config } from '../config';
import { nodeKeys } from './bootstrap';
import { messagePreview, NodeMessageSchema, type NodeMessage } from './messages-schema';
import { mockSearchResults } from '@/mocks/node';

/**
 * Search every conversation: messages I can read whose text has every word
 * of the query. All / People / Nodes is the server's `author` filter (what
 * people wrote, or what nodes wrote).
 * Server: `GET /api/node/search?q=&roomId=&author=&limit=` in
 * `apps/hub-api/src/node/routes.ts` (at least two characters).
 */

export type SearchAuthor = 'all' | 'people' | 'nodes';
export const SEARCH_FILTERS: readonly { label: string; author: SearchAuthor }[] = [
  { label: 'All', author: 'all' },
  { label: 'People', author: 'people' },
  { label: 'Nodes', author: 'nodes' },
];

const SearchResultSchema = z
  .object({
    message: NodeMessageSchema,
    room: z.object({ id: z.string(), title: z.string().nullable(), kind: z.string() }).loose(),
  })
  .loose();
export type SearchResult = z.infer<typeof SearchResultSchema>;
const SearchSchema = z.object({ results: z.array(SearchResultSchema) }).loose();

/** The words the server matches: at most six, as it splits them. */
export function searchWords(query: string): string[] {
  return query.trim().split(/\s+/).filter(Boolean).slice(0, 6);
}

export const canSearch = (query: string) => query.trim().length >= 2;

export function useNodeSearch(query: string, author: SearchAuthor) {
  const q = query.trim();
  return useQuery<SearchResult[]>({
    queryKey: nodeKeys.search(q, author),
    queryFn: ({ signal }) => {
      if (config.useMocks) return Promise.resolve(filterMockResults(mockSearchResults, q, author));
      const params = new URLSearchParams({ q, author, limit: '40' });
      return apiFetch(`/api/node/search?${params.toString()}`, { schema: SearchSchema, signal }).then((r) => r.results);
    },
    enabled: canSearch(q),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

/** Mock mode searches the fixtures the way the server does. */
export function filterMockResults(results: readonly SearchResult[], query: string, author: SearchAuthor): SearchResult[] {
  const words = searchWords(query).map((word) => word.toLowerCase());
  return results.filter((row) => {
    if (author === 'people' && row.message.authorKind !== 'human') return false;
    if (author === 'nodes' && row.message.authorKind !== 'node') return false;
    const body = row.message.body.toLowerCase();
    return words.every((word) => body.includes(word));
  });
}

export type SearchRow = { key: string; roomId: string; messageId: string; title: string; at: string; segments: { text: string; match: boolean }[]; message: NodeMessage };

/**
 * One row per hit: the room's name, when, and the words around the match with
 * the match marked. Only direct chats and crews: rooms with other people and
 * helpers' task rooms are not on the phone.
 */
export function searchRows(results: readonly SearchResult[], query: string): SearchRow[] {
  const words = searchWords(query);
  return results.filter((row) => row.room.kind === 'dm' || row.room.kind === 'crew').map((row) => ({
    key: row.message.id,
    roomId: row.room.id,
    messageId: row.message.id,
    title: row.room.title ?? 'Conversation',
    at: row.message.createdAt,
    segments: highlight(excerpt(messagePreview(row.message), words), words),
    message: row.message,
  }));
}

/** About `radius` characters either side of the first match, with "…" where text was cut. */
export function excerpt(text: string, words: readonly string[], radius = 70): string {
  const lower = text.toLowerCase();
  const hits = words.map((word) => lower.indexOf(word.toLowerCase())).filter((index) => index >= 0);
  if (!hits.length || text.length <= radius * 2) return text;
  const at = Math.min(...hits);
  if (at <= radius) return `${text.slice(0, radius * 2).trimEnd()}…`;
  const start = text.lastIndexOf(' ', at - Math.round(radius / 3));
  const from = start > 0 ? start + 1 : at;
  const end = from + radius * 2;
  return `…${text.slice(from, end).trim()}${end < text.length ? '…' : ''}`;
}

/** Splits text into plain and matching parts, case-insensitively. */
export function highlight(text: string, words: readonly string[]): { text: string; match: boolean }[] {
  const terms = words.filter(Boolean).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!terms.length) return [{ text, match: false }];
  const pattern = new RegExp(`(${terms.join('|')})`, 'gi');
  return text
    .split(pattern)
    .filter((part) => part.length > 0)
    .map((part) => ({ text: part, match: terms.some((term) => new RegExp(`^${term}$`, 'i').test(part)) }));
}
