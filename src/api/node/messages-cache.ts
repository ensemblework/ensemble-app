import type { ChatMessage, MessageFile, NodeMessage, ReplyTo } from './messages-schema';

/**
 * The message cache of one room, kept as one sorted list so live events can
 * patch it in place (`upsertMessage`) instead of refetching the thread.
 * Pure functions, tested in `messages-cache.test.ts`.
 */
export type MessagePage = {
  /** Oldest first. Messages still being sent (`local`) come last, in send order. */
  messages: ChatMessage[];
  /** Whether older messages exist on the server (load them with `before`). */
  hasOlder: boolean;
};

/** Messages per request (the server allows 1 to 200). */
export const PAGE_SIZE = 60;

const bySeq = (a: ChatMessage, b: ChatMessage) => a.seq - b.seq;

/**
 * Adds or replaces one message: the server's copy of a message sent from
 * this phone replaces its local copy (same `clientId`); a known id is
 * replaced where it is. Returns undefined when the room was never loaded,
 * so an event cannot invent a thread. A change to a message older than the
 * loaded pages is left out, so it cannot leave a gap before the next page.
 */
export function upsertMessage(page: MessagePage | undefined, message: NodeMessage): MessagePage | undefined {
  if (!page) return undefined;
  const rest = page.messages.filter((row) => !(row.local && message.clientId && row.clientId === message.clientId));
  const index = rest.findIndex((row) => row.id === message.id);
  if (index >= 0) {
    const next = rest.slice();
    next[index] = message;
    return { ...page, messages: next };
  }
  const oldest = oldestSeq(page);
  if (page.hasOlder && oldest !== null && message.seq < oldest) return rest.length === page.messages.length ? page : { ...page, messages: rest };
  const sent = rest.filter((row) => !row.local);
  const locals = rest.filter((row) => row.local);
  return { ...page, messages: [...sent, message].sort(bySeq).concat(locals) };
}

/**
 * The newest page, read again, merged with what is cached: older messages
 * stay when the new page reaches back to them, messages still being sent
 * stay until their server copy arrives. A page that does not reach the
 * cached messages may have left a gap, so older ones are dropped and loaded
 * again on scroll.
 */
export function mergeLatestPage(cached: MessagePage | undefined, fetched: readonly NodeMessage[], limit = PAGE_SIZE): MessagePage {
  const full = fetched.length >= limit;
  if (!cached) return { messages: fetched.slice(), hasOlder: full };
  const fetchedIds = new Set(fetched.map((row) => row.id));
  const echoed = new Set(fetched.map((row) => row.clientId).filter(Boolean));
  const sent = cached.messages.filter((row) => !row.local);
  // Messages that arrived (a live event, a send's answer) while this page was on its way.
  const last = fetched.length ? fetched[fetched.length - 1]!.seq : -1;
  const newer = sent.filter((row) => row.seq > last && !fetchedIds.has(row.id));
  const echoedNewer = new Set(newer.map((row) => row.clientId).filter(Boolean));
  const locals = cached.messages.filter((row) => row.local && !(row.clientId && (echoed.has(row.clientId) || echoedNewer.has(row.clientId))));
  if (!fetched.length) return { messages: [...newer, ...locals], hasOlder: false };
  const first = fetched[0]!.seq;
  const newestCached = sent.length ? sent[sent.length - 1]!.seq : -1;
  const reaches = !full || newestCached >= first;
  const older = reaches && full ? sent.filter((row) => row.seq < first) : [];
  return { messages: [...older, ...fetched, ...newer, ...locals], hasOlder: older.length ? cached.hasOlder : full };
}

/** Older messages loaded on scroll, put in front without repeats. */
export function prependOlder(cached: MessagePage | undefined, older: readonly NodeMessage[], limit = PAGE_SIZE): MessagePage {
  const current = cached ?? { messages: [], hasOlder: true };
  const known = new Set(current.messages.map((row) => row.id));
  const fresh = older.filter((row) => !known.has(row.id));
  return { messages: [...fresh, ...current.messages].sort((a, b) => (a.local === b.local ? bySeq(a, b) : a.local ? 1 : -1)), hasOlder: older.length >= limit };
}

/** The oldest seq loaded: where `before` starts. */
export function oldestSeq(page: MessagePage | undefined): number | null {
  const first = page?.messages.find((row) => !row.local);
  return first ? first.seq : null;
}

export type SendInput = {
  body: string;
  clientId: string;
  replyTo?: ReplyTo | null;
  files?: MessageFile[];
};

/** The message shown at once while it is sent; the server's copy replaces it by `clientId`. */
export function optimisticMessage(roomId: string, meId: string, input: SendInput, now = new Date()): ChatMessage {
  const data: Record<string, unknown> = {};
  if (input.replyTo) data.replyTo = input.replyTo;
  if (input.files?.length) data.files = input.files;
  return {
    id: `local-${input.clientId}`,
    roomId,
    seq: Number.MAX_SAFE_INTEGER,
    authorKind: 'human',
    authorAccountId: meId,
    authorNodeId: null,
    kind: 'text',
    body: input.body,
    data,
    private: false,
    clientId: input.clientId,
    createdAt: now.toISOString(),
    local: true,
    sending: true,
  };
}

/** Adds a local message at the end. */
export function appendLocal(page: MessagePage | undefined, message: ChatMessage): MessagePage {
  const current = page ?? { messages: [], hasOlder: false };
  return { ...current, messages: [...current.messages.filter((row) => row.id !== message.id), message] };
}

/** A local message's send state: sending again, or failed with a reason. */
export function setLocalState(page: MessagePage | undefined, clientId: string, state: { sending: boolean; failed?: string }): MessagePage | undefined {
  if (!page) return page;
  return {
    ...page,
    messages: page.messages.map((row) => (row.local && row.clientId === clientId ? { ...row, sending: state.sending, failed: state.failed } : row)),
  };
}

/** Drops a local message (Retry sends it again under the same clientId). */
export function removeLocal(page: MessagePage | undefined, clientId: string): MessagePage | undefined {
  if (!page) return page;
  return { ...page, messages: page.messages.filter((row) => !(row.local && row.clientId === clientId)) };
}

/** A new client id for a send: unique enough for one person's phone. */
export function newClientId(): string {
  const random = globalThis.crypto?.randomUUID?.();
  if (random) return random;
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
