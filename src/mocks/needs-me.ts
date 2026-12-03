import type { Decision } from '@/api/hub/decisions';

/** Needs me items as drawn in design/03-needs-me and the Agents "Needs you" group. */
export const mockDecisions: Decision[] = [
  {
    id: 'd1',
    source: 'claude-code',
    event: 'permission',
    toolName: 'Bash',
    title: 'Test reply working wants to run a command',
    cwd: '~/code/ensemble',
    canAnswer: true,
    status: 'pending',
    requestedAt: '2026-12-03T18:20:00.000Z',
    expiresAt: '2026-12-04T18:20:00.000Z',
    detail: { command: 'pnpm test --filter web' },
  },
  {
    id: 'd2',
    source: 'codex',
    event: 'question',
    toolName: null,
    title: "Agent's own cloud asks which branch",
    cwd: null,
    canAnswer: true,
    status: 'pending',
    requestedAt: '2026-12-03T18:10:00.000Z',
    expiresAt: '2026-12-04T18:10:00.000Z',
    detail: { options: ['main', 'release/1.4'] },
  },
];
