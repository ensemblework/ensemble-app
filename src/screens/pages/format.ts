import type { LabelColor } from '@/api/hub/labels';
import type { AgentKind } from '@/components/avatar';
import type { IconName } from '@/components/icon';
import type { TagTone } from '@/components/tag';

/** Words and small mappings the Pages & Boards screens share. Pure, so `format.test.ts` covers them. */

const STATUS: Record<string, string> = {
  proposed: 'Proposed',
  todo: 'To do',
  in_progress: 'In progress',
  waiting_approval: 'Waiting',
  blocked: 'Blocked',
  done: 'Done',
  dropped: 'Dropped',
};
export const statusLabel = (status: string) => STATUS[status] ?? status;

const PRIORITY: Record<string, string> = { critical: 'Critical', p0: 'High', p1: 'Medium', p2: 'Low' };
export const priorityLabel = (priority: string) => PRIORITY[priority] ?? priority;

const DAY_MS = 86_400_000;
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** A due date on a page: "Fri, 11 Dec". */
export function dueLabel(iso: string): string {
  const date = new Date(iso);
  return `${date.toLocaleDateString('en-GB', { weekday: 'short' })}, ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}

/** A due date on a card: "Today", "Tomorrow", the weekday within a week, else "11 Dec". */
export function shortDueLabel(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const days = Math.round((startOfDay(date) - startOfDay(now)) / DAY_MS);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  if (days > 1 && days < 7) return date.toLocaleDateString('en-GB', { weekday: 'short' });
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/**
 * A board label's colour as one of the three tag tones the app draws (`Tag`): never amber, and
 * no orange (orange is only send and stop).
 */
export function tagTone(color: LabelColor): TagTone {
  if (color === 'purple' || color === 'pink') return 'purple';
  if (color === 'green' || color === 'yellow' || color === 'orange') return 'green';
  return 'blue';
}

const AGENTS: { test: RegExp; kind: AgentKind; name: string }[] = [
  { test: /codex|gpt|openai/i, kind: 'codex', name: 'Codex' },
  { test: /claude|anthropic/i, kind: 'claude-code', name: 'Claude Code' },
  { test: /cursor/i, kind: 'cursor', name: 'Cursor' },
  { test: /copilot/i, kind: 'copilot', name: 'Copilot' },
];

/** Which coding agent a run used, from its model name, when it says. */
export function agentOf(model: string | null | undefined): { kind: AgentKind; name: string } | null {
  if (!model) return null;
  const found = AGENTS.find((agent) => agent.test.test(model));
  return found ? { kind: found.kind, name: found.name } : null;
}

/** "#271" for a task that came from a GitHub pull request. */
export function pullRequestOf(url: string | null | undefined): string | null {
  const match = url?.match(/^https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/(\d+)/);
  return match ? `#${match[1]}` : null;
}

/** Line icons a page may show. Anything else (an emoji from the API, nothing) shows the plain page icon. */
const PAGE_ICONS = new Set<IconName>(['document', 'board', 'compass', 'puzzle', 'sync', 'book', 'paperPlane', 'compose', 'device', 'target', 'folder', 'calendar', 'list', 'flag', 'globe', 'sparkle']);

export function pageIcon(record: object): IconName | null {
  const icon = (record as { icon?: unknown }).icon;
  return typeof icon === 'string' && PAGE_ICONS.has(icon as IconName) ? (icon as IconName) : null;
}
