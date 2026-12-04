import type { Decision } from '@/api/hub/decisions';
import type { ApplyRoutine } from '@/api/hub/decisions-apply';
import type { ApplyItem } from '@/api/hub/decisions-apply-view';
import type { NodeCards } from '@/api/hub/decisions-node';
import type { WaitingTask } from '@/api/hub/decisions-waiting';

/**
 * Needs me as drawn in design/03-needs-me and the Agents "Needs you" group:
 * a command to allow, a question with two options, and a routine's change
 * waiting for Apply. Times are relative to now so the list reads "2m", "9m".
 */

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

export const mockDecisions: Decision[] = [
  {
    id: 'd1',
    source: 'ensemble',
    event: 'permission',
    toolName: 'Bash',
    title: 'Run pnpm test --filter web',
    cwd: '~/code/ensemble',
    sessionId: 'job-1',
    canAnswer: true,
    status: 'pending',
    requestedAt: minutesAgo(2),
    expiresAt: hoursFromNow(23),
    detail: { command: 'pnpm test --filter web' },
    origin: { agent: 'Claude Code', folder: 'ensemble', computer: 'Akash’s-HomeServer', task: { id: 'thread-1', title: 'Test reply working' } },
  },
  {
    id: 'd2',
    source: 'ensemble',
    event: 'question',
    toolName: 'AskUserQuestion',
    title: 'Which branch should I target?',
    cwd: '~/code/ensemble',
    sessionId: 'job-2',
    canAnswer: true,
    status: 'pending',
    requestedAt: minutesAgo(9),
    expiresAt: hoursFromNow(23),
    detail: { options: ['main', 'release/1.4'] },
    origin: { agent: 'Codex', folder: 'ensemble', computer: null, task: { id: 'thread-2', title: 'Agent’s own cloud' } },
  },
  {
    id: 'd3',
    source: 'ensemble',
    event: 'permission',
    toolName: 'git push',
    title: 'Push to release/1.4',
    cwd: null,
    sessionId: 'job-3',
    canAnswer: false,
    status: 'pending',
    requestedAt: minutesAgo(14),
    expiresAt: hoursFromNow(20),
    detail: { command: 'git push origin release/1.4' },
    origin: { agent: 'Codex', folder: 'web', computer: null, task: { id: 'thread-3', title: 'Release notes for 1.4' } },
  },
];

/** No Node session cards in the mockup. */
export const mockNodeCards: NodeCards = { approvals: [], nodeUrl: 'https://node.ensemblework.com' };

/** The routine whose conversation holds the change. */
export const mockApplyRoutines: ApplyRoutine[] = [{ id: 'brief', title: 'Morning brief', conversationId: 'conv-brief', lastRunAt: minutesAgo(30) }];

/** A new id each launch, so dismissing it in mock mode does not hide it for good. */
const launch = Date.now().toString(36);

export const mockApplyQueue: ApplyItem[] = [
  {
    id: `conv-brief:msg-${launch}`,
    routineId: 'brief',
    title: 'Morning brief',
    conversationId: 'conv-brief',
    calls: [{ id: 'call-1', name: 'hub_move_tasks', summary: 'Move 3 cards to Done', area: 'tasks', input: {}, error: null }],
    createdAt: minutesAgo(30),
  },
];

/** No blocked tasks in the mockup. */
export const mockWaitingTasks: WaitingTask[] = [];
