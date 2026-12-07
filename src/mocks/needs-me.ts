import type { Decision } from '@/api/hub/decisions';
import type { ApplyRoutine } from '@/api/hub/decisions-apply';
import type { ApplyItem } from '@/api/hub/decisions-apply-view';
import type { NodeCards } from '@/api/hub/decisions-node';
import type { WaitingTask } from '@/api/hub/decisions-waiting';

import { MOCK_CARDS, mockFlightCard } from './node';

/**
 * Needs me as drawn in design/03-needs-me and the Agents "Needs you" group:
 * a command to allow, a question with two options, and a routine's change
 * waiting for Apply. Times are relative to now so the list reads "2m", "9m".
 * Then what nodes wait on, matching the Node chats' fixtures (`./node.ts`):
 * SWE-1's computer question, a run's command in SWE-2's chat, Flight-booking's
 * tools (two answers) and browse-amazon's sign-in (opens the chat).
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
  {
    id: 'd4',
    source: 'ensemble',
    event: 'question',
    toolName: 'Computer tools',
    title: '@swe-1 wants to run commands in ensemble on Akash’s-HomeServer',
    cwd: 'ensemble',
    sessionId: null,
    canAnswer: true,
    status: 'pending',
    requestedAt: minutesAgo(4),
    expiresAt: hoursFromNow(24 * 7),
    detail: {
      options: ['Once', 'This mission', 'Always for this folder'],
      allowCustom: false,
      command: 'Run: pnpm test --filter import',
      nodeTool: { capability: 'run', label: 'ensemble', scope: 'folder', deviceName: 'Akash’s-HomeServer' },
    },
    origin: {
      agent: null,
      folder: null,
      computer: 'Akash’s-HomeServer',
      node: { slug: 'swe-1', name: 'SWE-1', roomId: 'r7', room: 'SWE-1', url: `https://node.ensemblework.com/r/r7#m-${MOCK_CARDS.computer}` },
    },
  },
  {
    id: 'd5',
    source: 'ensemble',
    event: 'permission',
    toolName: 'Bash',
    title: 'Run pnpm install --frozen-lockfile',
    cwd: '~/code/ensemble',
    sessionId: 'job-5',
    canAnswer: true,
    status: 'pending',
    requestedAt: minutesAgo(11),
    expiresAt: hoursFromNow(23),
    detail: { command: 'pnpm install --frozen-lockfile', jobId: 'job-5' },
    origin: {
      agent: 'GitHub Copilot',
      folder: 'ensemble',
      computer: 'Akash’s-HomeServer',
      task: { id: 'job-5', title: 'Update the lockfile' },
      node: { slug: 'swe-2', name: 'SWE-2', roomId: 'r8', room: 'SWE-2', url: `https://node.ensemblework.com/r/r8#m-${MOCK_CARDS.run}` },
    },
  },
];

const flightNode = { id: 'n5', slug: 'flight-booking', name: 'Flight-booking', avatar: { shape: 'pebble', color: '#B39DDB', eyes: 'sleepy' } };
const amazonNode = { id: 'n4', slug: 'browse-amazon', name: 'browse-amazon', avatar: { shape: 'spark', color: '#E07A5F', eyes: 'dot' } };

/** Cards nodes wait on (`GET /api/node/approvals`): one answered in place, one that opens its chat. */
export const mockNodeCards: NodeCards = {
  approvals: [
    {
      id: mockFlightCard.id,
      roomId: 'r5',
      kind: 'approval',
      body: mockFlightCard.body,
      createdAt: minutesAgo(6),
      data: { type: 'tools', status: 'pending' },
      node: flightNode,
      room: { id: 'r5', title: 'Flight-booking', kind: 'dm' },
      url: `https://node.ensemblework.com/r/r5#m-${mockFlightCard.id}`,
    },
    {
      id: MOCK_CARDS.login,
      roomId: 'r4',
      kind: 'approval',
      body: '@browse-amazon needs you to sign in to amazon.in',
      createdAt: minutesAgo(25),
      data: { type: 'login', status: 'pending' },
      node: amazonNode,
      room: { id: 'r4', title: 'browse-amazon', kind: 'dm' },
      url: `https://node.ensemblework.com/r/r4#m-${MOCK_CARDS.login}`,
    },
  ],
  nodeUrl: 'https://node.ensemblework.com',
};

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
