import type { NodeCapture } from '@/api/node/captures';
import type { NodeMemory } from '@/api/node/memory';
import type { NodeDirectory, NodeInfo, NodeModels, NodeRoutine, NodeTemplate } from '@/api/node/nodes';

/**
 * Mock-mode fixtures (`EXPO_PUBLIC_USE_MOCKS=1`) for Node create + profiles,
 * from design/04-node (11 to 14, 16 to 24): the ten role templates and two
 * crew suggestions as the server lists them, the nine nodes of "Your nodes",
 * and the EnsembleWork crew (TechLead leads; SWE-1, SWE-2, Docs,
 * issue-maintainer). Ids n1 to n3 and r1 to r3 match `src/mocks/node.ts`, so
 * the chats list opens these profiles. Actions change a copy in memory
 * (`src/api/node/nodes-mock.ts`).
 */

const node = (id: string, slug: string, name: string, role: string, avatar: NodeInfo['avatar'], charter: string, model: string | null = null): NodeInfo => ({
  id,
  slug,
  name,
  role,
  avatar,
  charter,
  provider: model ? 'included' : null,
  model,
  status: 'active',
  templateId: null,
});

const nodes: NodeInfo[] = [
  node('n4', 'browse-amazon', 'browse-amazon', 'marketplace', { shape: 'spark', color: '#E07A5F', eyes: 'dot' }, 'You compare offers on Amazon and report prices, sellers and delivery dates.'),
  node('n5', 'flight-booking', 'Flight-booking', 'flight-booking helper', { shape: 'pebble', color: '#B39DDB', eyes: 'line' }, 'You find flights that fit the dates and budget, and list the best three.'),
  node('n6', 'techlead', 'TechLead', 'techlead', { shape: 'spark', color: '#E07A5F', eyes: 'dot' }, 'You lead the EnsembleWork crew: plan the work, hand it out and check what comes back.'),
  node('n3', 'swe-1', 'SWE-1', 'swe-1', { shape: 'hex', color: '#81B29A', eyes: 'dot' }, 'You build features in the Ensemble repositories through a coding agent session.'),
  node('n7', 'swe-2', 'SWE-2', 'swe-2', { shape: 'leaf', color: '#B39DDB', eyes: 'line' }, 'You fix bugs and keep the tests green.'),
  node('n8', 'docs', 'Docs', 'docs', { shape: 'compass', color: '#F2CC8F', eyes: 'dot' }, 'You keep the docs current with every change.'),
  node('n9', 'issue-maintainer', 'issue-maintainer', 'issue-maintainer', { shape: 'hex', color: '#D7B56F', eyes: 'dot' }, 'You triage new issues, label them and close duplicates.'),
  node(
    'n1',
    'researcher',
    'Researcher',
    'researcher',
    { shape: 'bloom', color: '#E8A3B5', eyes: 'dot' },
    'Investigates questions from primary sources and writes the findings into Ensemble.\n- Cite the publisher page for every paper.\n- Report in a few lines: what you found, what is still open.',
    'gpt-6-luna',
  ),
  node('n2', 'steam-buy', 'steam-buy', 'steam-buy', { shape: 'spark', color: '#E07A5F', eyes: 'dot' }, 'You watch Steam prices and say when a game on the list is on sale.'),
];

const crewIds = ['n6', 'n3', 'n7', 'n8', 'n9'];

const template = (id: string, name: string, slug: string, role: string, summary: string, avatar: NodeTemplate['avatar']): NodeTemplate => ({
  id,
  name,
  slug,
  role,
  summary,
  avatar,
  charter: `${summary}\n- Check the result before you report it.\n- Keep answers short; ask one question only when a wrong guess would waste work.`,
});

const directory: NodeDirectory = {
  me: { id: 'me', name: 'Akash sharma' },
  nodes,
  rooms: [
    {
      id: 'r1',
      kind: 'dm',
      title: 'Researcher',
      createdBy: 'me',
      leadNodeIds: [],
      members: [
        { id: 'm1', kind: 'person', handle: 'akash', name: 'Akash sharma', me: true },
        { id: 'm2', kind: 'node', handle: 'researcher', lead: false, node: nodes.find((row) => row.id === 'n1')! },
      ],
    },
    {
      id: 'r2',
      kind: 'dm',
      title: 'steam-buy',
      createdBy: 'me',
      leadNodeIds: [],
      members: [
        { id: 'm3', kind: 'person', handle: 'akash', name: 'Akash sharma', me: true },
        { id: 'm4', kind: 'node', handle: 'steam-buy', lead: false, node: nodes.find((row) => row.id === 'n2')! },
      ],
    },
    {
      id: 'r3',
      kind: 'crew',
      title: 'EnsembleWork',
      createdBy: 'me',
      leadNodeIds: ['n6'],
      mode: 'coordinated',
      members: [
        { id: 'm5', kind: 'person', handle: 'akash', name: 'Akash sharma', me: true },
        ...crewIds.map((id, index) => {
          const member = nodes.find((row) => row.id === id)!;
          return { id: `m${6 + index}`, kind: 'node' as const, handle: member.slug, lead: id === 'n6', node: member };
        }),
      ],
    },
  ],
  models: { default: 'gpt-5-mini', options: [] },
  limits: { crewNodes: 24 },
  roles: [
    { id: 'role-researcher', name: 'Researcher', summary: 'Finds and checks sources.' },
    { id: 'role-reviewer', name: 'Reviewer', summary: 'Reads changes and says what to fix.' },
    { id: 'role-orchestrator', name: 'Orchestrator', summary: 'Leads a crew and splits the work.', leads: true },
  ],
  templates: {
    nodes: [
      template('assistant', 'Assistant', 'assistant', 'assistant', 'Your personal assistant: tasks, pages, plans and errands in Ensemble, and work on your computer.', { shape: 'orb', color: '#D7B56F', eyes: 'dot' }),
      template('manager', 'Manager', 'manager', 'manager', 'Turns requests into a plan, hands each piece to the right node, follows up and reports back.', { shape: 'compass', color: '#D7B56F', eyes: 'line' }),
      template('developer', 'Software developer', 'developer', 'developer', 'Builds features and fixes bugs in your repositories through your own coding agent.', { shape: 'square', color: '#7FB3D5', eyes: 'wide' }),
      template('tester', 'Tester', 'tester', 'tester', 'Finds bugs, runs checks and writes clear reproduction steps.', { shape: 'hex', color: '#E07A5F', eyes: 'dot' }),
      template('writer', 'Technical writer', 'writer', 'writer', 'Writes and updates documentation, guides and Ensemble pages in your house style.', { shape: 'leaf', color: '#81B29A', eyes: 'line' }),
      template('researcher', 'Researcher', 'researcher', 'researcher', 'Investigates questions from primary sources and writes the findings into Ensemble.', { shape: 'spark', color: '#B39DDB', eyes: 'wide' }),
      template('research-writer', 'Research writer', 'research-writer', 'research writer', 'Writes papers, literature reviews and related work, citing official publisher pages.', { shape: 'leaf', color: '#B39DDB', eyes: 'dot' }),
      template('designer', 'Designer', 'designer', 'designer', 'Reviews UI and UX with screenshots at phone and desktop sizes, and writes design specs.', { shape: 'orb', color: '#E8A3B5', eyes: 'wide' }),
      template('devops', 'DevOps', 'devops', 'devops', 'Deploys, servers, CI, cloud CLIs and monitoring, carefully with production.', { shape: 'compass', color: '#5FB4A2', eyes: 'wide' }),
      template('analyst', 'Data analyst', 'analyst', 'analyst', 'Analyses data and spreadsheets with Python, and answers with clear tables and charts.', { shape: 'hex', color: '#F2CC8F', eyes: 'line' }),
    ],
    crews: [
      { id: 'software-team', title: 'Software team', summary: 'A manager with a software developer, a tester and a technical writer.', nodes: ['manager', 'developer', 'tester', 'writer'], lead: 'manager' },
      { id: 'research-desk', title: 'Research desk', summary: 'A manager with a researcher and a research writer.', nodes: ['manager', 'researcher', 'research-writer'], lead: 'manager' },
    ],
  },
};

/** `GET /api/node/models`: the included models first, then own keys and AI plans. */
const models: NodeModels = {
  default: 'gpt-5-mini',
  options: [
    { provider: 'included', model: 'gpt-5-mini', label: 'GPT-5 mini', group: 'included', default: true, role: 'everyday', relativeCost: 1 },
    { provider: 'included', model: 'gpt-6-luna', label: 'GPT-6 Luna (2026-09-22)', group: 'included', default: false, role: 'everyday', relativeCost: 2 },
    { provider: 'claude-code', model: 'claude-code', label: 'Claude Code', group: 'plans', computer: 'MacBook Pro', vendor: 'Claude Code', default: false },
  ],
};

/** `GET /api/node/routines`: two for Researcher, one for the crew (its lead's). */
const routines: NodeRoutine[] = [
  { id: 'rt1', title: 'Morning papers', nodeId: 'n1', roomId: 'r1', status: 'active', trigger: 'schedule', when: 'Every day at 08:00', nextRunAt: '2026-12-16T08:00:00.000Z', lastRunAt: '2026-12-15T08:00:00.000Z' },
  { id: 'rt2', title: 'Weekly reading list', nodeId: 'n1', roomId: 'r1', status: 'paused', trigger: 'schedule', when: 'Mondays at 09:00', nextRunAt: null, lastRunAt: null },
  { id: 'rt3', title: 'Stand-up summary', nodeId: 'n6', roomId: 'r3', status: 'active', trigger: 'schedule', when: 'Weekdays at 09:30', nextRunAt: '2026-12-16T09:30:00.000Z', lastRunAt: null },
];

/** `GET /api/node/nodes/:id/memory`: Researcher's, a pinned one first, one about the person, one archived. */
const memories: Record<string, NodeMemory[]> = {
  n1: [
    { id: 'mem1', content: 'Cite the publisher page for every paper, never a preprint mirror.', createdAt: '2026-12-10T09:00:00.000Z', scope: 'node', pinned: true, archived: false, supersededById: null },
    { id: 'mem2', content: 'Akash writes in British English and prefers short reports.', createdAt: '2026-12-12T09:00:00.000Z', scope: 'owner', ownerWide: true, pinned: false, archived: false, supersededById: null },
    { id: 'mem3', content: 'The reading list lives on the page “Papers to read”.', createdAt: '2026-12-13T09:00:00.000Z', scope: 'node', key: 'reading-list', pinned: false, archived: false, supersededById: null },
    { id: 'mem4', content: 'Use arXiv for drafts.', createdAt: '2026-11-02T09:00:00.000Z', scope: 'node', pinned: false, archived: true, supersededById: null },
  ],
};

/** `GET /api/node/evidence?nodeId=`: Researcher's, oldest first as the server lists them. */
const captures: Record<string, NodeCapture[]> = {
  n1: [
    { id: 'ev1', kind: 'screenshot', name: 'publisher-page.png', mime: 'image/png', size: 182_000, createdAt: '2026-12-12T10:02:00.000Z' },
    { id: 'ev2', kind: 'video', name: 'search-walkthrough.mp4', mime: 'video/mp4', size: 2_400_000, createdAt: '2026-12-13T11:20:00.000Z', durationMs: 42_000 },
    { id: 'ev3', kind: 'screenshot', name: 'results-table.png', mime: 'image/png', size: 96_000, createdAt: '2026-12-14T09:15:00.000Z' },
    { id: 'ev4', kind: 'screenshot', name: 'sign-in.png', mime: 'image/png', size: 0, createdAt: '2026-12-15T08:05:00.000Z', held: true, holdReason: 'It may show a sign-in.' },
  ],
};

export const mockNodeCreate = { directory, models, routines, memories, captures } satisfies Record<string, unknown>;
