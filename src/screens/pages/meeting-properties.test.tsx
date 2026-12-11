import { meetingStatusLabel, meetingWhenLabel } from './meeting-properties';

describe('a meeting in place of page properties', () => {
  it('says when it was: the day, then the time', () => {
    const at = new Date(2026, 11, 1, 10, 5).toISOString();
    expect(meetingWhenLabel(at)).toBe('Tue, 1 Dec · 10:05');
  });

  it('says whether it has ended', () => {
    expect(meetingStatusLabel('ended')).toBe('Ended');
    expect(meetingStatusLabel('live')).toBe('In progress');
  });
});
