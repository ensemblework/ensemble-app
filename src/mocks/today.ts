/**
 * Mock data for building screens before they are wired to the API.
 * Values are copied from the mockups (design/01-today, design/02-agents).
 * Shapes follow the real API responses where known; keep them in sync.
 */
import type { Shell } from '@/api/hub/shell';
import type { MorningBrief, TodayHome, TodayTask } from '@/api/hub/today';
import type { TodayView } from '@/api/hub/today-view';
import type { LiveWork } from '@/api/hub/today-work';
import type { IconName } from '@/components/icon';

export const mockShell: Shell = {
  needsMe: 3,
  nodeApprovals: 1,
  // The picture avatar chosen in Ensemble; set it to null to see the initials ("AS").
  user: { id: 'u1', email: 'akash@example.com', name: 'Akash Sharma', avatar: 'dots.3.teal.hills' },
  // `drawings` is a preview module: on here, so mock mode shows Whiteboards.
  modules: 'diagrams,drawings',
};

/**
 * Design copy for Today while `EXPO_PUBLIC_USE_MOCKS=1`. Pinned tiles use line icons, never emoji.
 * Pinned and Focus ids are tasks: they open the task's page from the Pages mocks
 * (`mockTaskFor` reads the ones the board has not got from `mockTodayHome`).
 */
export const mockToday = {
  glance: { open: 12, dueToday: 4, overdue: 1, agents: 2 },
  pinned: [
    { id: 't-q1-goals', icon: 'target', title: 'Q1 goals' },
    { id: 't-iphone-research', icon: 'device', title: 'iPhone app research' },
    { id: 't-i3', icon: 'puzzle', title: 'Peek tap feedback' },
  ],
  brief: {
    time: '08:00',
    // Markdown, as the brief routine writes it ("short sections"): Today sets it as a lead and sections.
    text: [
      '# Morning brief',
      '',
      'Start with **Review #268 settings list**: it was due yesterday and Codex is waiting on it.',
      '',
      "## Today's focus",
      '- **4 tasks** due today on the Ensemble board',
      '- Board columns swipe is in progress, due Friday',
      '- 2 pinned tasks are still in To do',
      '',
      '## Waiting on you',
      '- Codex opened #271 and checks passed',
      '- 3 requests in Needs me',
      '',
      '## Meetings',
      '1. Design sync at 10:00',
      '2. 1:1 with Priya at 14:30',
      '',
      '## Coming up',
      '- Release notes for 0.2, due Monday',
      '- Q1 goals draft, due next week',
    ].join('\n'),
  },
  focus: [
    { id: 't-board-columns', title: 'Board columns swipe', meta: 'Due Fri · High' },
    { id: 't-card-peek-tap', title: 'Tap feedback on card peek', meta: 'Due Fri' },
    { id: 't-review-268', title: 'Review #268 settings list', meta: 'Overdue · 1d' },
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

const todayTask = (id: string, title: string, fields: Partial<TodayTask> = {}): TodayTask => ({
  id,
  title,
  status: 'todo',
  due: null,
  priority: 'p1',
  owner: 'me',
  todayFocus: 'auto',
  taskType: null,
  snoozedUntil: null,
  sourceRef: '',
  ...fields,
});

/**
 * API-shaped fixture for `useTodayHome` in mock mode: the pinned tasks, the Focus tasks and a few
 * more from the Ensemble board (same ids as `src/mocks/pages.ts`) for "Pin to Today" to offer.
 * The screen draws `mockToday`, with the pinned tiles taken from here (`mockTodayView`).
 */
export const mockTodayHome: TodayHome = {
  timezone: 'Europe/London',
  tasks: [
    todayTask('t-q1-goals', 'Q1 goals', { todayFocus: 'keep' }),
    todayTask('t-iphone-research', 'iPhone app research', { todayFocus: 'keep' }),
    todayTask('t-i3', 'Peek tap feedback', { status: 'in_progress', owner: 'agent', todayFocus: 'keep', due: '2026-12-04T09:00:00.000Z' }),
    todayTask('t-board-columns', 'Board columns swipe one at a time', { status: 'in_progress', owner: 'agent', priority: 'p0', due: '2026-12-11T09:00:00.000Z' }),
    todayTask('t-card-peek-tap', 'Tap feedback on card peek', { due: '2026-12-11' }),
    todayTask('t-review-268', 'Review #268 settings list', { due: '2026-12-02' }),
    todayTask('t-i2', 'Settings as a grouped list', { status: 'in_progress', owner: 'agent', due: '2026-12-07T09:00:00.000Z' }),
    todayTask('t-t1', 'Pages list favourites', { due: '2026-12-07T09:00:00.000Z' }),
    todayTask('t-t6', 'Release notes for 0.2'),
  ],
};

/** Mock mode only: what "Pin to Today" and "Unpin from Today" changed this session, by task id. */
const focusChanges = new Map<string, string>();

export const mockTodayStore = {
  /** `GET /api/today/home` with this session's pins. */
  home(): TodayHome {
    return { ...mockTodayHome, tasks: mockTodayHome.tasks.map((task) => (focusChanges.has(task.id) ? { ...task, todayFocus: focusChanges.get(task.id)! } : task)) };
  },
  /** A task's `todayFocus` now, for its page; undefined when Today does not know it. */
  focusOf(id: string): string | undefined {
    return focusChanges.get(id) ?? mockTodayHome.tasks.find((task) => task.id === id)?.todayFocus;
  },
  setFocus(id: string, todayFocus: string) {
    focusChanges.set(id, todayFocus);
  },
};

/** Line icons for the mock's pinned tiles (the API sends none). */
const PIN_ICONS: Record<string, IconName> = { 't-q1-goals': 'target', 't-iphone-research': 'device', 't-i3': 'puzzle' };

/** Today in mock mode: the design copy, with the pinned tiles of the tasks pinned now. */
export function mockTodayView(home: TodayHome): TodayView {
  const pinned = home.tasks.filter((task) => task.todayFocus === 'keep' && task.status !== 'done' && task.status !== 'dropped');
  return { ...mockToday, pinned: pinned.map((task) => ({ id: task.id, title: task.title, icon: PIN_ICONS[task.id] })) };
}

export const mockBrief: MorningBrief = {
  routine: { id: 'brief', when: 'Every day at 08:00', cron: '0 8 * * *', status: 'active' },
  enabled: true,
  brief: mockToday.brief.text,
};
