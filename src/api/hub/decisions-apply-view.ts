/**
 * Needs me, Apply, as the phone draws it. Pure: the fetch and the hooks are in
 * `decisions-apply.ts`.
 */

/**
 * Not under `decisionKeys.all`: a request being answered must not re-read every
 * routine's conversation. `routine` and `assistant.acted` events refresh it.
 */
export const applyKeys = { all: ['needs-me-apply'] as const };

/** A reply in a routine's conversation, with the fields read here. */
export type HeldMessage = {
  id: string;
  role: string;
  createdAt: string;
  toolCalls: readonly { id: string; name: string; area?: string; summary?: string; state?: string; isWrite?: boolean; error?: string; input?: Record<string, unknown> }[] | null;
};

export type HeldCall = {
  id: string;
  name: string;
  summary: string;
  area: string | null;
  input: Record<string, unknown>;
  /** Why an earlier Apply of this change failed; it can be applied again. */
  error: string | null;
};

export type ApplyItem = {
  /** `conversationId:messageId`: one item per routine run that holds writes. */
  id: string;
  routineId: string;
  title: string;
  conversationId: string;
  calls: HeldCall[];
  createdAt: string;
};

/**
 * The held writes of a conversation's latest reply, if it holds any: waiting for
 * Apply, or failed on an earlier Apply (the server applies those again by id).
 */
export function heldWrites(messages: readonly HeldMessage[]): { messageId: string; createdAt: string; calls: HeldCall[] } | null {
  const latest = [...messages].reverse().find((message) => message.role === 'assistant');
  if (!latest) return null;
  const calls = (latest.toolCalls ?? [])
    .filter((call) => (call.state === 'awaiting_approval' || call.state === 'failed') && call.isWrite !== false)
    .map((call) => ({
      id: call.id,
      name: call.name,
      // A failed change's `summary` is its error (assistant.ts `mark`): name it by its tool instead.
      summary: (call.state === 'failed' ? null : call.summary?.trim()) || toolTitle(call.name),
      area: call.area ?? null,
      input: call.input ?? {},
      error: call.state === 'failed' ? call.error?.trim() || 'It did not apply.' : null,
    }));
  return calls.length ? { messageId: latest.id, createdAt: latest.createdAt, calls } : null;
}

/** `hub_move_tasks` as "Move tasks". */
export function toolTitle(name: string): string {
  const words = name.replace(/^hub_/, '').replace(/[_-]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : name;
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

/** Why the last Apply of this item failed, when one of its changes did. */
export function applyError(item: ApplyItem): string | null {
  return item.calls.find((call) => call.error)?.error ?? null;
}
