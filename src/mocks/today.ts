/**
 * Mock data for building screens before they are wired to the API.
 * Values are copied from the mockups (design/01-today, design/02-agents).
 * Shapes follow the real API responses where known; keep them in sync.
 */
import type { Shell } from '@/api/hub/shell';

export const mockShell: Shell = { needsMe: 3, nodeApprovals: 1 };

export const mockToday = {
  greetingName: 'Akash',
  glance: { open: 12, dueToday: 4, overdue: 1, agents: 2 },
  pinned: [
    { id: 'p1', icon: 'target' as const, title: 'Q1 goals' },
    { id: 'p2', icon: 'device' as const, title: 'iPhone app research' },
    { id: 'p3', icon: 'puzzle' as const, title: 'Peek tap feedback' },
  ],
  brief: {
    time: '08:00',
    text: '4 tasks due today on Ensemble board. Codex opened #271 and checks passed. 2 pinned tasks still in To do.',
  },
  focus: [
    { id: 't1', title: 'Board columns swipe', meta: 'Due Fri · High' },
    { id: 't2', title: 'Tap feedback on card peek', meta: 'Due Fri' },
    { id: 't3', title: 'Review #268 settings list', meta: 'Due Sat' },
  ],
};
