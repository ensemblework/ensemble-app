/**
 * Needs me, Apply, as the phone draws it. Pure: the fetch and the hooks are in
 * `decisions-apply.ts`.
 */

/** Under `decisionKeys.all` (`['decisions']`), so every Needs me refresh reaches it. Written out to keep this file free of hooks. */
export const applyKeys = { all: ['decisions', 'apply'] as const };

/** A reply in a routine's conversation, with the fields read here. */
export type HeldMessage = {
  id: string;
  role: string;
  createdAt: string;
  toolCalls: readonly { id: string; name: string; area?: string; summary?: string; state?: string; isWrite?: boolean; input?: Record<string, unknown> }[] | null;
};

export type HeldCall = { id: string; name: string; summary: string; area: string | null; input: Record<string, unknown> };

export type ApplyItem = {
  /** `conversationId:messageId`: one item per routine run that holds writes. */
  id: string;
  routineId: string;
  title: string;
  conversationId: string;
  calls: HeldCall[];
  createdAt: string;
};

/** The held writes of a conversation's latest reply, if it holds any. */
export function heldWrites(messages: readonly HeldMessage[]): { messageId: string; createdAt: string; calls: HeldCall[] } | null {
  const latest = [...messages].reverse().find((message) => message.role === 'assistant');
  if (!latest) return null;
  const calls = (latest.toolCalls ?? [])
    .filter((call) => call.state === 'awaiting_approval' && call.isWrite !== false)
    .map((call) => ({ id: call.id, name: call.name, summary: call.summary?.trim() || call.name, area: call.area ?? null, input: call.input ?? {} }));
  return calls.length ? { messageId: latest.id, createdAt: latest.createdAt, calls } : null;
}

const AREAS: Record<string, string> = { tasks: 'Ensemble board', board: 'Ensemble board', pages: 'Pages', apps: 'Your apps', calendar: 'Calendar', routines: 'Routines' };

/** Where the held writes land, for the card's second line. */
export function applyArea(item: ApplyItem): string | null {
  const area = item.calls.find((call) => call.area && call.area !== 'context')?.area;
  if (!area) return null;
  return AREAS[area] ?? area.charAt(0).toUpperCase() + area.slice(1);
}

/** What applying does: the one change, or the first and how many more. */
export function applySummary(item: ApplyItem): string {
  const [first, ...rest] = item.calls;
  if (!first) return '';
  return rest.length ? `${first.summary} and ${rest.length} more ${rest.length === 1 ? 'change' : 'changes'}` : first.summary;
}
