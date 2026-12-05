import type { NodeAssignable } from '@/api/hub/pages-properties';
import type { MentionEntity } from '@/api/hub/pages-mentions';
import type { RunProfileSettings } from '@/api/hub/handoff';

/**
 * Mock data for the page editor: what `@` lists (`GET /api/entities`), the Node owners
 * (`GET /api/node/assignable`) and the run profiles hand-off reads (`GET /api/settings`).
 * Names are made up; no emoji.
 */

export const mockMentionEntities: MentionEntity[] = [
  { kind: 'people', id: 'person-mira', label: 'Mira Chen', detail: 'mira@example.com' },
  { kind: 'people', id: 'person-jonas', label: 'Jonas Weber', detail: 'jonas@example.com' },
  { kind: 'people', id: 'person-alerts', label: 'alerts', detail: 'alerts@example.com' },
  { kind: 'project', id: 'project-phone', label: 'Ensemble phone app', detail: '' },
  { kind: 'project', id: 'project-node', label: 'Ensemble Node', detail: '' },
  { kind: 'repo', id: 'repo-app', label: 'ensemblework/ensemble-app', detail: '' },
  { kind: 'task', id: 't-board-columns', label: 'Board columns swipe one at a time', detail: 'in_progress' },
  { kind: 'task', id: 't-summarise', label: 'Summarise the Q1 planning notes', detail: 'todo' },
  { kind: 'deliverable', id: 'deliverable-beta', label: 'Phone beta for friends', detail: '' },
  { kind: 'page', id: 'pg-iphone-research', label: 'iPhone research', detail: '' },
  { kind: 'page', id: 'pg-q1-goals', label: 'Q1 goals', detail: '' },
  { kind: 'file', id: 'file-spec', label: 'Pages spec.pdf', detail: '1.2 MB' },
  { kind: 'meeting', id: 'meeting-weekly', label: 'Weekly sync', detail: '2026-12-01' },
];

export const mockNodeAssignable: NodeAssignable = {
  nodes: [
    { id: 'node-scout', slug: 'scout', name: 'Scout', role: 'Research' },
    { id: 'node-quill', slug: 'quill', name: 'Quill', role: 'Writing' },
  ],
  crews: [{ roomId: 'crew-launch', title: 'Launch crew', lead: { slug: 'scout' }, members: 3 }],
};

export const mockRunProfileSettings: RunProfileSettings = {
  runProfiles: [],
  defaultRunProfileId: null,
  orchestration: { defaultExecution: 'direct', sandboxNetwork: true },
};
