import type { TodayTask } from './today';
import { briefClock, calendarDay, dueDay, todayView, todayZone } from './today-view';

const now = new Date('2026-12-04T18:00:00.000Z');

function task(partial: Partial<TodayTask> & Pick<TodayTask, 'id' | 'title'>): TodayTask {
  return {
    status: 'todo',
    due: null,
    priority: 'p1',
    owner: 'me',
    todayFocus: 'auto',
    taskType: null,
    snoozedUntil: null,
    sourceRef: '',
    ...partial,
  };
}

test('calendar day follows the zone', () => {
  expect(calendarDay(new Date('2026-12-05T02:00:00.000Z'), 'America/Los_Angeles')).toBe('2026-12-04');
  expect(calendarDay(new Date('2026-12-05T02:00:00.000Z'), 'UTC')).toBe('2026-12-05');
});

test('brief clock reads a single daily time', () => {
  expect(briefClock('0 8 * * *')).toBe('08:00');
  expect(briefClock('30 9 * * 1-5')).toBe('09:30');
  expect(briefClock('0 * * * *')).toBeUndefined();
});

test('today view counts open work, pins, focus and the brief', () => {
  const view = todayView(
    {
      timezone: 'UTC',
      tasks: [
        task({ id: 'late', title: 'Late', status: 'blocked', due: '2026-12-03T12:00:00.000Z' }),
        task({ id: 'today', title: 'Today', due: '2026-12-04T15:00:00.000Z', todayFocus: 'keep' }),
        task({ id: 'pin', title: 'Pinned', todayFocus: 'keep' }),
        task({ id: 'agent', title: 'Agent task', owner: 'agent', priority: 'p0', due: '2026-12-05T12:00:00.000Z' }),
        task({ id: 'soon', title: 'Soon', due: '2026-12-06T12:00:00.000Z' }),
        task({ id: 'done', title: 'Done', status: 'done', due: '2026-12-04T12:00:00.000Z' }),
        task({ id: 'later', title: 'Later', status: 'proposed', snoozedUntil: '2026-12-10T00:00:00.000Z' }),
        task({ id: 'internal', title: 'Node run', sourceRef: 'node:n1', due: '2026-12-03T12:00:00.000Z' }),
        task({ id: 'code', title: 'Thread', sourceRef: 'code:abc' }),
        task({ id: 'mock', title: 'Mock', taskType: 'mock', due: '2026-12-01T12:00:00.000Z' }),
      ],
    },
    { routine: { id: 'b', when: 'Every day at 08:00', cron: '0 8 * * *', status: 'active' }, enabled: true, brief: '  Three things.  ' },
    now,
    'UTC',
  );

  expect(view.glance).toEqual({ open: 6, dueToday: 1, overdue: 2, agents: 1 });
  expect(view.pinned.map((item) => item.title)).toEqual(['Today', 'Pinned']);
  expect(view.pinned.every((item) => !('emoji' in item))).toBe(true);
  expect(view.brief).toEqual({ time: '08:00', text: 'Three things.' });
  expect(view.focus.map((item) => item.title)).toEqual(['Today', 'Agent task', 'Soon']);
  expect(view.focus[0]?.meta).toBe('Due today');
  expect(view.focus[1]?.meta).toBe('Due Sat · High');
});

test('a due just after midnight UTC can still be today in the person zone', () => {
  const evening = new Date('2026-12-04T20:00:00.000Z');
  const view = todayView(
    {
      timezone: 'America/Los_Angeles',
      tasks: [task({ id: 'late', title: 'Tonight', due: '2026-12-05T07:00:00.000Z', priority: 'p0' })],
    },
    null,
    evening,
    'America/Los_Angeles',
  );
  expect(view.glance.dueToday).toBe(1);
  expect(view.glance.overdue).toBe(0);
  expect(view.focus[0]?.meta).toBe('Due today · High');
});

test('a date-only due keeps its date west of UTC', () => {
  // The hub stores "due 4 Dec" as midnight UTC. In New York that instant is still 3 Dec.
  expect(dueDay('2026-12-04T00:00:00.000Z', 'America/New_York')).toBe('2026-12-04');
  expect(dueDay('2026-12-04', 'Asia/Kolkata')).toBe('2026-12-04');
  expect(dueDay('2026-12-05T01:00:00.000Z', 'America/Los_Angeles')).toBe('2026-12-04');
  expect(dueDay('soon', 'UTC')).toBeNull();

  const morning = new Date('2026-12-04T14:00:00.000Z'); // 09:00 in New York
  const view = todayView(
    {
      timezone: 'Asia/Kolkata',
      tasks: [
        task({ id: 'today', title: 'Due today', due: '2026-12-04T00:00:00.000Z' }),
        task({ id: 'sat', title: 'Due Saturday', due: '2026-12-05T00:00:00.000Z' }),
      ],
    },
    null,
    morning,
    'America/New_York',
  );
  expect(view.glance).toEqual({ open: 2, dueToday: 1, overdue: 0, agents: 0 });
  expect(view.focus.map((item) => item.meta)).toEqual(['Due today', 'Due Sat']);
});

test('Today counts in the phone zone, and the saved zone only when the phone is vague', () => {
  expect(todayZone('Asia/Kolkata', 'Europe/London')).toBe('Europe/London');
  expect(todayZone('Asia/Kolkata', 'UTC')).toBe('Asia/Kolkata');
  expect(todayZone('UTC', 'Etc/GMT')).toBe('Etc/GMT');
});
