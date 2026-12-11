/**
 * Projects mock data: what `GET /api/projects` and `GET /api/projects/:id` return. Task ids are
 * the Ensemble board's mock tasks (src/mocks/pages.ts), so a project's task opens its page.
 */
import type { Project, ProjectSummary } from '@/api/hub/projects';

const at = (day: number, hour = 9) => new Date(Date.UTC(2026, 11, day, hour)).toISOString();

export const mockProjectDetails: Project[] = [
  {
    id: 'pr-phone',
    name: 'Ensemble phone app',
    summary: 'Today, Agents, Node and Pages on the iPhone.',
    notes: 'Ship the phone app to friends.\n\nGoals: pages, boards and Node on the phone.',
    content: {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: { blockId: 'prp-1' }, content: [{ type: 'text', text: 'Ship the phone app to friends.' }] },
        { type: 'heading', attrs: { level: 2, blockId: 'prp-2' }, content: [{ type: 'text', text: 'Goals' }] },
        { type: 'paragraph', attrs: { blockId: 'prp-3' }, content: [{ type: 'text', text: 'Pages, boards and Node on the phone.' }] },
      ],
    },
    status: 'active',
    people: [{ person: { id: 'p-maya', name: 'Maya Chen' }, role: 'Design' }],
    repoLinks: [{ repo: { id: 'r-app', fullName: 'ensemblework/ensemble-app' } }],
    tasks: [
      { id: 't-board-columns', title: 'Board columns swipe one at a time', status: 'in_progress', priority: 'p0', due: at(11) },
      { id: 't-i2', title: 'Settings as a grouped list', status: 'in_progress', due: at(7) },
      { id: 't-t1', title: 'Pages list favourites', status: 'todo', due: at(7) },
      { id: 't-d3', title: 'Dark tokens', status: 'done', due: null },
    ],
    deliverables: [
      { id: 'd-beta', title: 'Beta on the owner’s iPhone', status: 'upcoming', due: at(12) },
      { id: 'd-android', title: 'Android build', status: 'completed', due: at(4) },
    ],
    // The weekly sync's notes (src/mocks/meetings.ts).
    meetingSessions: [{ id: 'meeting-weekly', title: 'Weekly sync', startedAt: at(1, 10), status: 'ended' }],
  },
  {
    id: 'pr-routines',
    name: 'Routines',
    summary: 'Scheduled work that runs while you sleep.',
    notes: '',
    status: 'active',
    people: [],
    repoLinks: [],
    tasks: [{ id: 't-t3', title: 'Run a routine now', status: 'todo', due: null }],
    deliverables: [],
  },
  {
    id: 'pr-launch',
    name: 'Website launch',
    summary: '',
    // An older project: Markdown notes and no page yet (shown read-only on the phone).
    notes: 'Launch the website with the beta.\n\n- Landing page\n- Sign-up form',
    status: 'done',
    people: [],
    repoLinks: [],
    tasks: [],
    deliverables: [{ id: 'd-site', title: 'Landing page live', status: 'completed', due: at(1) }],
  },
];

export const mockProjects: ProjectSummary[] = mockProjectDetails.map((project) => ({
  id: project.id,
  name: project.name,
  summary: project.summary,
  status: project.status,
  taskCount: project.tasks.length,
  deliverableCount: project.deliverables.length,
}));

export function mockProjectFor(id: string): Project {
  return mockProjectDetails.find((project) => project.id === id) ?? { ...mockProjectDetails[0]!, id, name: 'Untitled project', tasks: [], deliverables: [] };
}
