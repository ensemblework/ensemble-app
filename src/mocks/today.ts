/**
 * Mock data for building screens before they are wired to the API.
 * Values are copied from the mockups (design/01-today, design/02-agents).
 * Shapes follow the real API responses where known; keep them in sync.
 */
import type { Shell } from '@/api/hub/shell';
import type { MorningBrief, TodayHome } from '@/api/hub/today';
import type { TodayView } from '@/api/hub/today-view';
import type { LiveWork } from '@/api/hub/today-work';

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
    { id: 't3', title: 'Review #268 settings list', meta: 'Overdue · 1d' },
  ],
  triage: {
    count: 3,
    items: [
      { id: 'tr1', title: 'Dark-mode toggle for routines', by: 'Proposed by Morning brief' },
      { id: 'tr2', title: 'Retry button on failed runs', by: 'From GitHub' },
      { id: 'tr3', title: 'Weekly digest in Slack', by: 'From a meeting' },
    ],
  },
  reminders: {
    count: 2,
    items: [
      { id: 'r1', title: 'Follow up on #268 review', when: 'Today · 5:00 pm' },
      { id: 'r2', title: 'Inbox digest has gone quiet', when: 'Paused since 28 Nov' },
    ],
  },
  week: {
    days: [
      { date: '2026-11-27', day: 'F', finished: 2, today: false },
      { date: '2026-11-28', day: 'S', finished: 4, today: false },
      { date: '2026-11-29', day: 'S', finished: 2, today: false },
      { date: '2026-11-30', day: 'M', finished: 4, today: false },
      { date: '2026-12-01', day: 'T', finished: 3, today: false },
      { date: '2026-12-02', day: 'W', finished: 5, today: false },
      { date: '2026-12-03', day: 'T', finished: 3, today: true },
    ],
    finished: 23,
    streak: 5,
  },
} satisfies TodayView;

/** Agents at work in the mockup: 2 running, 1 queued, on Akash's-HomeServer. */
export const mockLiveWork: LiveWork = {
  running: [
    { id: 'j1', provider: 'codex', deviceName: 'Akash’s-HomeServer' },
    { id: 'j2', provider: 'cursor', deviceName: 'Akash’s-HomeServer' },
  ],
  queued: [{ id: 'j3', provider: 'claude', deviceName: 'Akash’s-HomeServer' }],
  waiting: [],
};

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
