import type { TodayTask } from './today';
import { addDays, briefClock, calendarDay, clockLabel, dueDay, pinCandidates, proposedBy, reminderWhen, todayView, todayZone, weekView } from './today-view';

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

test('Pin to Today offers open board work that is not pinned yet, soonest due first', () => {
  const candidates = pinCandidates(
    {
      timezone: 'UTC',
      tasks: [
        task({ id: 'plain', title: 'No due date' }),
        task({ id: 'pinned', title: 'Already pinned', todayFocus: 'keep' }),
        task({ id: 'friday', title: 'Due Friday', due: '2026-12-11' }),
        task({ id: 'working', title: 'In progress', status: 'in_progress' }),
        task({ id: 'monday', title: 'Due Monday', due: '2026-12-07T09:00:00.000Z', status: 'blocked' }),
        task({ id: 'proposal', title: 'A proposal', status: 'proposed' }),
        task({ id: 'done', title: 'Done', status: 'done' }),
        task({ id: 'internal', title: 'Node run', sourceRef: 'node:n1' }),
        task({ id: 'time', title: 'Time block', taskType: 'time' }),
        task({ id: 'hidden', title: 'Hidden from Today', todayFocus: 'hidden' }),
      ],
    },
    now,
    'UTC',
  );
  expect(candidates.map((item) => item.id)).toEqual(['monday', 'friday', 'working', 'plain', 'hidden']);
});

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

test('triage lists open proposals, not ones put off or a Node room request', () => {
  const view = todayView(
    {
      timezone: 'UTC',
      tasks: [
        task({ id: 'p1', title: 'Dark-mode toggle', status: 'proposed', sourceRef: 'assistant:brief-chat' }),
        task({ id: 'p2', title: 'From a meeting', status: 'proposed', sourceKind: 'meeting' }),
        task({ id: 'later', title: 'Later', status: 'proposed', snoozedUntil: '2026-12-10T00:00:00.000Z' }),
        task({ id: 'room', title: 'Asked in a room', status: 'proposed', peerRequestId: 'pr1' }),
        task({ id: 'internal', title: 'Node', status: 'proposed', sourceRef: 'node:n1' }),
      ],
      reminders: [],
    },
    { routine: { id: 'b', when: '', cron: '0 8 * * *', status: 'active', conversationId: 'brief-chat' }, enabled: true, brief: null },
    now,
    'UTC',
  );
  expect(view.triage.count).toBe(2);
  expect(view.triage.items).toEqual([
    { id: 'p1', title: 'Dark-mode toggle', by: 'Proposed by Morning brief' },
    { id: 'p2', title: 'From a meeting', by: 'From a meeting' },
  ]);
});

test('who proposed a task', () => {
  const base = task({ id: 'x', title: 'X', status: 'proposed' });
  expect(proposedBy({ ...base, sourceRef: 'assistant:other' }, 'brief')).toBe('Proposed by Ensemble');
  expect(proposedBy({ ...base, sourceKind: 'github' }, null)).toBe('From GitHub');
  expect(proposedBy({ ...base, sourceKind: 'manual', createdBy: 'me' }, null)).toBe('Added by you');
  expect(proposedBy({ ...base, sourceKind: 'manual', createdBy: 'agent' }, null)).toBe('Proposed by an agent');
});

test('reminders, soonest first, said the way Today says them', () => {
  const view = todayView(
    {
      timezone: 'UTC',
      tasks: [],
      reminders: [
        { id: 'r2', title: 'Later today', dueDate: '2026-12-04', dueTime: '17:00', timeZone: 'UTC' },
        { id: 'r3', title: 'Next week', dueDate: '2026-12-14', dueTime: null, timeZone: 'UTC' },
        { id: 'r1', title: 'Morning', dueDate: '2026-12-04', dueTime: '09:30', timeZone: 'UTC' },
        { id: 'r4', title: 'Fourth', dueDate: '2026-12-20', dueTime: null, timeZone: 'UTC' },
      ],
    },
    null,
    now,
    'UTC',
  );
  expect(view.reminders.count).toBe(4);
  expect(view.reminders.items.map((item) => `${item.title}: ${item.when}`)).toEqual(['Morning: Today · 9:30 am', 'Later today: Today · 5:00 pm', 'Next week: Mon 14 Dec']);
  expect(reminderWhen({ dueDate: '2026-12-05', dueTime: '00:15' }, '2026-12-04')).toBe('Tomorrow · 12:15 am');
  expect(reminderWhen({ dueDate: '2026-12-08', dueTime: null }, '2026-12-04')).toBe('Tue');
  expect(reminderWhen({ dueDate: '2026-12-02', dueTime: '12:00' }, '2026-12-04')).toBe('Overdue · 2 Dec · 12:00 pm');
  expect(clockLabel('25:00')).toBeNull();
});

test('the week counts board tasks finished each day, and the streak runs back from today', () => {
  const done = (id: string, completedAt: string, extra: Partial<Parameters<typeof task>[0]> = {}) => task({ id, title: id, status: 'done', completedAt, ...extra });
  const tasks = [
    done('a', '2026-12-04T09:00:00.000Z'),
    done('b', '2026-12-04T10:00:00.000Z'),
    done('c', '2026-12-03T10:00:00.000Z'),
    done('d', '2026-12-02T10:00:00.000Z'),
    done('e', '2026-11-30T10:00:00.000Z'),
    done('old', '2026-11-20T10:00:00.000Z'),
    done('node', '2026-12-04T10:00:00.000Z', { sourceRef: 'node:x' }),
    task({ id: 'reopened', title: 'Reopened', status: 'todo', completedAt: '2026-12-04T10:00:00.000Z' }),
  ];
  const week = weekView(tasks, '2026-12-04', 'UTC');
  expect(week.days.map((day) => `${day.day}${day.finished}`)).toEqual(['S0', 'S0', 'M1', 'T0', 'W1', 'T1', 'F2']);
  expect(week.days.at(-1)?.today).toBe(true);
  expect(week.finished).toBe(5);
  expect(week.streak).toBe(3);
  // Nothing finished yet today: the streak still counts up to yesterday.
  expect(weekView(tasks.filter((item) => !['a', 'b'].includes(item.id)), '2026-12-04', 'UTC').streak).toBe(2);
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
});
