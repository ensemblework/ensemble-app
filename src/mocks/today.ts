/**
 * Mock data for building screens before they are wired to the API.
 * Values are copied from the mockups (design/01-today, design/02-agents).
 * Shapes follow the real API responses where known; keep them in sync.
 */
import type { Shell } from '@/api/hub/shell';
import type { MorningBrief, TodayHome } from '@/api/hub/today';
import type { TodayView } from '@/api/hub/today-view';

export const mockShell: Shell = {
  needsMe: 3,
  nodeApprovals: 1,
  user: { id: 'u1', email: 'akash@example.com', name: 'Akash' },
};

/** Design copy for Today while `EXPO_PUBLIC_USE_MOCKS=1`. Pinned tiles use line icons, never emoji. */
export const mockToday = {
  glance: { open: 12, dueToday: 4, overdue: 1, agents: 2 },
  pinned: [
    { id: 'p1', icon: 'target', title: 'Q1 goals' },
    { id: 'p2', icon: 'device', title: 'iPhone app research' },
    { id: 'p3', icon: 'puzzle', title: 'Peek tap feedback' },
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
} satisfies TodayView;

/** API-shaped fixture for `useTodayHome` in mock mode. The screen still draws `mockToday`. */
export const mockTodayHome: TodayHome = {
  timezone: 'Europe/London',
  tasks: [
    {
      id: 'p1',
      title: 'Q1 goals',
      status: 'todo',
      due: null,
      priority: 'p1',
      owner: 'me',
      todayFocus: 'keep',
      taskType: null,
      snoozedUntil: null,
      sourceRef: '',
    },
  ],
};

export const mockBrief: MorningBrief = {
  routine: { id: 'brief', when: 'Every day at 08:00', cron: '0 8 * * *', status: 'active' },
  enabled: true,
  brief: mockToday.brief.text,
};
