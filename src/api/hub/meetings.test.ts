import { attendeeNames, MeetingSchema, meetingVersionOf } from './meetings';

describe('meetingVersionOf', () => {
  it('takes the notes and stands in updatedAt for a revision', () => {
    const content = { type: 'doc', content: [{ type: 'paragraph' }] } as never;
    expect(meetingVersionOf({ content, updatedAt: '2026-12-01T10:00:00.000Z' })).toEqual({ revision: Date.parse('2026-12-01T10:00:00.000Z'), content, fromNotes: false });
  });

  it('keeps notes never written as null, which is what the hub compares a save with', () => {
    expect(meetingVersionOf({ content: null, updatedAt: null })).toEqual({ revision: 0, content: null, fromNotes: false });
  });
});

describe('the meeting response', () => {
  it('reads the fields the screen uses and names only the people the hub could name', () => {
    const meeting = MeetingSchema.parse({
      session: { id: 'm1', title: 'Weekly', content: null, status: 'ended', startedAt: '2026-12-01T10:00:00.000Z', endedAt: null, updatedAt: '2026-12-01T11:00:00.000Z', recap: 'x' },
      attendees: [{ id: 'p1', name: 'Mira Chen' }, { id: 'p2', name: 'p2' }],
      prep: [],
    });
    expect(meeting.session.title).toBe('Weekly');
    expect(attendeeNames(meeting)).toEqual(['Mira Chen']);
  });
});
