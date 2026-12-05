import { dueChoices, dueDay, dueDayLabel, isOverdue } from './page-due';

describe('due dates', () => {
  it('reads a whole-day due date as that day, in any time zone', () => {
    expect(dueDay('2026-12-11T00:00:00.000Z')).toBe('2026-12-11');
    expect(dueDay('2026-12-11')).toBe('2026-12-11');
    expect(dueDay(null)).toBeNull();
    expect(dueDay('not a date')).toBeNull();
  });

  it('reads a due moment on the phone’s own calendar', () => {
    const at = new Date(2026, 11, 11, 18, 30);
    expect(dueDay(at.toISOString())).toBe('2026-12-11');
  });

  it('labels a day, with the year only when it is not this year', () => {
    const now = new Date(2026, 11, 5);
    expect(dueDayLabel('2026-12-11', now)).toBe('Fri, 11 Dec');
    expect(dueDayLabel('2027-01-08', now)).toBe('Fri, 8 Jan 2027');
  });

  it('offers today, tomorrow, next Monday and a week from today', () => {
    const choices = dueChoices(new Date(2026, 11, 7, 10)); // a Monday
    expect(choices.map((choice) => choice.day)).toEqual(['2026-12-07', '2026-12-08', '2026-12-14', '2026-12-14']);
    expect(isOverdue('2026-12-06', new Date(2026, 11, 7))).toBe(true);
    expect(isOverdue('2026-12-07', new Date(2026, 11, 7))).toBe(false);
  });
});
