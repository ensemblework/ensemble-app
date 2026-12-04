import type { Decision } from './decisions';
import type { ApplyItem } from './decisions-apply-view';
import type { NodeCard } from './decisions-node';
import { decisionView, type DecisionView } from './decisions-view';
import type { WaitingTask } from './decisions-waiting';

/**
 * Everything Needs me lists, in one order, with the filter counts
 * (design/03-needs-me/01-needs-me.png: All / Approvals / Replies / Apply).
 *
 * - Approvals: a request to allow a tool call, and a Node run's card (a sign-in, captures to check).
 * - Replies: an agent's question.
 * - Apply: a routine's changes held for Apply.
 * - Blocked board tasks show under All only: the server counts them in Needs me.
 *
 * Newest first, then blocked tasks oldest first. Requests only someone else can
 * answer (a shared space) are listed apart and not counted.
 */

export type NeedsMeFilter = 'all' | 'approvals' | 'replies' | 'apply';

export type NeedsMeItem =
  | { type: 'decision'; key: string; at: string; view: DecisionView }
  | { type: 'node'; key: string; at: string; card: NodeCard }
  | { type: 'apply'; key: string; at: string; item: ApplyItem }
  | { type: 'waiting'; key: string; at: string; task: WaitingTask };

export type NeedsMeCounts = Record<NeedsMeFilter, number>;

export type NeedsMeList = {
  items: NeedsMeItem[];
  /** Shown under "Only someone else can answer", in All only. */
  observe: DecisionView[];
  counts: NeedsMeCounts;
};

type Sources = {
  decisions: readonly Decision[];
  nodeCards: readonly NodeCard[];
  apply: readonly ApplyItem[];
  waiting: readonly WaitingTask[];
};

function matches(item: NeedsMeItem, filter: NeedsMeFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'apply') return item.type === 'apply';
  if (filter === 'replies') return item.type === 'decision' && item.view.kind === 'reply';
  return item.type === 'node' || (item.type === 'decision' && item.view.kind === 'approval');
}

export function needsMeList(sources: Sources, filter: NeedsMeFilter = 'all'): NeedsMeList {
  const views = sources.decisions.map(decisionView);
  const answerable = views.filter((view) => !view.observeOnly);
  const recent: NeedsMeItem[] = [
    ...answerable.map((view): NeedsMeItem => ({ type: 'decision', key: `decision:${view.id}`, at: view.requestedAt, view })),
    ...sources.nodeCards.map((card): NeedsMeItem => ({ type: 'node', key: `node:${card.id}`, at: card.createdAt ?? '', card })),
    ...sources.apply.map((item): NeedsMeItem => ({ type: 'apply', key: `apply:${item.id}`, at: item.createdAt, item })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const waiting = [...sources.waiting]
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
    .map((task): NeedsMeItem => ({ type: 'waiting', key: `waiting:${task.id}`, at: task.updatedAt, task }));
  const all = [...recent, ...waiting];
  const counts: NeedsMeCounts = {
    all: all.length,
    approvals: all.filter((item) => matches(item, 'approvals')).length,
    replies: all.filter((item) => matches(item, 'replies')).length,
    apply: all.filter((item) => matches(item, 'apply')).length,
  };
  return {
    items: all.filter((item) => matches(item, filter)),
    observe: filter === 'all' ? views.filter((view) => view.observeOnly) : [],
    counts,
  };
}

/** "1 of 3": where a request stands in the whole list. */
export function positionOf(list: NeedsMeList, decisionId: string): { index: number; total: number } | null {
  const index = list.items.findIndex((item) => item.key === `decision:${decisionId}`);
  return index < 0 ? null : { index: index + 1, total: list.counts.all };
}
