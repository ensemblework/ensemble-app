import type { EnsembleSkill, OwnerSkill } from '@/api/hub/thread-skills';

/** Mock `GET /api/skills/ensemble`: a few of Ensemble's own skills for agents. */
export const mockEnsembleSkills: EnsembleSkill[] = [
  {
    name: 'ensemble',
    description: 'Work with Ensemble: tasks, pages, boards, projects and people.',
    license: 'MIT',
    body: '# Ensemble\n\nStart with `ensemble_brief` for the task you work on, then step through linked records with `ensemble_context`.',
    references: [],
  },
  {
    name: 'diagrams',
    description: 'Draw and explain block diagrams.',
    license: 'MIT',
    body: '# Diagrams\n\nPick the diagram type first, then keep to nine blocks.',
    references: ['references/types.md'],
  },
];

/** Mock `GET /api/skills?view=list`: the owner's skills. */
export const mockOwnerSkills: OwnerSkill[] = [
  { id: 'sk-review', name: 'Code review', description: 'How we review pull requests.', enabled: true },
  { id: 'sk-release', name: 'Release notes', description: 'Write release notes in our style.', enabled: true },
  { id: 'sk-old', name: 'Old style guide', description: null, enabled: false },
];
