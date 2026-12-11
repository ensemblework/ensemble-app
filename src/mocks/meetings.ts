/**
 * Meeting notes mock data: the "Weekly sync" a mock page mentions (src/mocks/page-editor.ts), in the shape of
 * `GET /api/meetings/sessions/:id` (src/api/hub/meetings.ts). No design file: notes look like a page.
 */
import type { Meeting } from '@/api/hub/meetings';
import type { PageDocument } from '@/dom/page-editor/page-doc';

const text = (words: string) => [{ type: 'text', text: words }];
const paragraph = (words: string) => ({ type: 'paragraph', content: text(words) });
const item = (words: string) => ({ type: 'listItem', content: [paragraph(words)] });

const weeklyNotes: PageDocument = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: text('Decisions') },
    { type: 'bulletList', content: [item('Ship the board redesign behind the new tab.'), item('Keep the old list one more week.')] },
    { type: 'heading', attrs: { level: 2 }, content: text('Next steps') },
    { type: 'bulletList', content: [item('Mira drafts the column swipe spec.'), item('Sam checks the tag colours on a phone.')] },
    paragraph('Write by hand beside any line with a pencil.'),
  ],
} as PageDocument;

const weekly: Meeting = {
  session: {
    id: 'meeting-weekly',
    title: 'Weekly sync',
    content: weeklyNotes,
    status: 'ended',
    startedAt: new Date(Date.UTC(2026, 11, 1, 10)).toISOString(),
    endedAt: new Date(Date.UTC(2026, 11, 1, 10, 45)).toISOString(),
    projectId: null,
  },
  attendees: [
    { id: 'person-mira', name: 'Mira Chen' },
    { id: 'person-sam', name: 'Sam Okafor' },
  ],
};

/** A meeting by id: the weekly sync, or empty notes in progress under that id. */
export function mockMeetingFor(id: string): Meeting {
  if (id === weekly.session.id) return weekly;
  return {
    session: { id, title: 'Meeting notes', content: { type: 'doc', content: [] } as PageDocument, status: 'live', startedAt: new Date(Date.UTC(2026, 11, 3, 15)).toISOString(), endedAt: null, projectId: null },
    attendees: [],
  };
}
