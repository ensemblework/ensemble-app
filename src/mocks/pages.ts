/**
 * Pages & Boards mock data, from design/05-pages-and-boards: the page tree (01-pages-list), a
 * task's page (02-page-doc) and the Ensemble board (03-board). Shapes follow the API responses
 * in src/api/hub/{pages,boards,labels}.ts. No emoji: pages show line icons (DESIGN_SYSTEM.md).
 */
import type { Board, BoardPage, BoardTask } from '@/api/hub/boards';
import type { LiveJob } from '@/api/hub/boards-jobs';
import type { BoardLabel } from '@/api/hub/labels';
import type { DirectoryPage, Page, TaskPage } from '@/api/hub/pages';
import type { Task, TaskRun } from '@/api/hub/pages-task';
import type { IconName } from '@/components/icon';
import type { PageDocument, PageNode } from '@/dom/page-editor/page-doc';

import { mockTodayHome, mockTodayStore } from './today';

const ENSEMBLE = { id: 'ensemble', title: 'Ensemble board' };
const at = (day: number, hour = 9) => new Date(Date.UTC(2026, 11, day, hour)).toISOString();

/**
 * The API has no page icons. Mock pages carry the line icon the mockup draws (`icon`, an
 * `Icon` name), so mock mode matches the design; real pages show the plain page icon.
 */
const entry = (id: string, title: string, icon: IconName | null, options: Partial<DirectoryPage> = {}): DirectoryPage => ({
  id,
  kind: 'page',
  title,
  parentId: null,
  board: null,
  updatedAt: at(3),
  ...(icon ? { icon } : {}),
  ...options,
});

/** `GET /api/pages?all=true`: the Ensemble board's task pages, then pages of their own. */
export const mockPageDirectory: DirectoryPage[] = [
  entry('t-agents-spec', 'Agents tab spec', 'compass', { kind: 'task', board: ENSEMBLE, updatedAt: at(3, 18) }),
  entry('t-board-redesign', 'Board redesign', 'puzzle', { kind: 'task', board: ENSEMBLE, updatedAt: at(3, 16) }),
  entry('pg-column-swipe', 'Column swipe', null, { parentId: 't-board-redesign' }),
  entry('pg-card-peek', 'Card peek states', null, { parentId: 't-board-redesign' }),
  entry('pg-tag-colours', 'Tag colours', null, { parentId: 't-board-redesign' }),
  entry('pg-empty-columns', 'Empty columns', null, { parentId: 't-board-redesign' }),
  entry('t-routines-ideas', 'Routines ideas', 'sync', { kind: 'task', board: ENSEMBLE, updatedAt: at(2) }),
  entry('pg-deep-learning', 'Deep Learning Prep', 'book', { updatedAt: at(2, 20) }),
  entry('pg-iphone-research', 'iPhone app research', 'device', { parentId: 'pg-deep-learning', updatedAt: at(3, 19) }),
  entry('pg-q1-goals', 'Q1 goals', 'target', { parentId: 'pg-deep-learning', updatedAt: at(1) }),
  entry('pg-transformers', 'Transformers reading list', null, { parentId: 'pg-deep-learning' }),
  entry('pg-backprop', 'Backprop by hand', null, { parentId: 'pg-deep-learning' }),
  entry('pg-gpu-setup', 'GPU setup', null, { parentId: 'pg-deep-learning' }),
  entry('pg-release-notes', 'Release notes', 'paperPlane', { updatedAt: at(1, 12) }),
  entry('pg-writing-drafts', 'Writing drafts', 'compose', { updatedAt: at(1, 8) }),
];

/** Favourites are kept on the phone (the web has none); these are the two in the mockup. */
export const mockFavouritePageIds = ['pg-iphone-research', 'pg-q1-goals'];

const text = (value: string): PageNode => ({ type: 'text', text: value });
const paragraph = (...content: PageNode[]): PageNode => ({ type: 'paragraph', content });
const heading = (level: 1 | 2 | 3, value: string): PageNode => ({ type: 'heading', attrs: { level }, content: [text(value)] });
const task = (checked: boolean, value: string): PageNode => ({ type: 'taskItem', attrs: { checked }, content: [paragraph(text(value))] });
const bullet = (value: string): PageNode => ({ type: 'listItem', content: [paragraph(text(value))] });

/** The body of design/05-pages-and-boards/02-page-doc.png. */
const boardColumnsDoc: PageDocument = {
  type: 'doc',
  content: [
    heading(2, 'Problem'),
    paragraph(text('Columns scroll sideways at phone width and get cut off.')),
    { type: 'taskList', content: [task(true, 'Snap one column per swipe'), task(false, 'Tap feedback on card peek')] },
  ],
};

/** `GET /api/tasks/:id/page` for the task in the mockup. */
export const mockTaskPage: TaskPage = {
  taskId: 't-board-columns',
  icon: 'puzzle',
  revision: 4,
  content: boardColumnsDoc,
  notes: '',
  updatedAt: at(3, 18),
};

/** `GET /api/pages/:id`: a page of its own, with the blocks the editor renders. */
export const mockPage: Page = {
  id: 'pg-iphone-research',
  title: 'iPhone app research',
  parentId: 'pg-deep-learning',
  ancestors: [{ id: 'pg-deep-learning', title: 'Deep Learning Prep', taskId: null }],
  revision: 7,
  labels: [],
  updatedAt: at(3, 19),
  content: {
    type: 'doc',
    content: [
      paragraph(
        text('Notes from trying '),
        { type: 'text', text: 'Notion', marks: [{ type: 'bold' }] },
        text(' and '),
        { type: 'text', text: 'Things', marks: [{ type: 'italic' }, { type: 'highlight', attrs: { color: 'green' } }] },
        text(' on '),
        { type: 'text', text: 'the phone', marks: [{ type: 'highlight', attrs: { color: 'yellow' } }] },
        text(' with '),
        { type: 'mention', attrs: { id: 'person-mira', label: 'Mira', kind: 'people', height: null } },
        text('.'),
      ),
      heading(2, 'What works'),
      {
        type: 'bulletList',
        content: [bullet('One column per swipe on boards'), bullet('Properties above the text, the text below'), bullet('A floating + for new blocks')],
      },
      heading(2, 'Sketch'),
      // A writing space: blank room for the pen, 0.35 column widths tall.
      { type: 'paragraph', attrs: { blockId: 'mockSketch01', space: 0.35 } },
      heading(2, 'Next'),
      { type: 'taskList', content: [task(true, 'Read the web editor schema'), task(false, 'Try the editor in Expo Go')] },
      { type: 'pageLink', attrs: { pageId: 'pg-q1-goals', externalPageId: null, label: 'Q1 goals' } },
      {
        type: 'paragraph',
        content: [
          text('Spec: '),
          { type: 'text', text: 'docs.expo.dev', marks: [{ type: 'link', attrs: { href: 'https://docs.expo.dev/guides/dom-components/', target: '_blank', rel: 'noopener noreferrer nofollow', class: null } }] },
          text(', the '),
          { type: 'text', text: 'use dom', marks: [{ type: 'code' }] },
          text(' guide.'),
        ],
      },
      { type: 'codeBlock', attrs: { language: 'ts' }, content: [text("const editor = useEditor({ extensions });")] },
      { type: 'blockquote', content: [paragraph(text('Pages and boards may be edited on the phone.'))] },
    ],
  },
};

/** `GET /api/labels?board=ensemble`. */
export const mockLabels: BoardLabel[] = [
  { id: 'l-mobile', name: 'mobile', color: 'purple', count: 6 },
  { id: 'l-board', name: 'board', color: 'green', count: 4 },
  { id: 'l-agents', name: 'agents', color: 'blue', count: 5 },
  { id: 'l-routines', name: 'routines', color: 'yellow', count: 2 },
  { id: 'l-docs', name: 'docs', color: 'gray', count: 3 },
];

let order = 0;
const boardTask = (id: string, title: string, status: string, label: string | null, options: Partial<BoardTask> = {}): BoardTask => ({
  id,
  title,
  status,
  boardOrder: (order += 1),
  labels: label ? [label] : [],
  owner: 'agent',
  priority: 'p1',
  due: null,
  updatedAt: at(3),
  ...options,
});

/** `GET /api/tasks?board=default`: the column counts of design/05-pages-and-boards/03-board.png. */
export const mockEnsembleTasks: BoardTask[] = [
  boardTask('t-p1', 'Weekly recap as one card', 'proposed', 'mobile', { owner: 'unassigned' }),
  boardTask('t-p2', 'Routine run history', 'proposed', 'routines', { owner: 'unassigned' }),
  boardTask('t-p3', 'Share a page as a link', 'proposed', 'mobile', { owner: 'unassigned' }),
  boardTask('t-p4', 'Metrics chart for limits', 'proposed', 'agents', { owner: 'unassigned' }),
  boardTask('t-p5', 'Offline banner copy', 'proposed', 'docs', { owner: 'unassigned' }),
  boardTask('t-p6', 'Files sort order', 'proposed', 'mobile', { owner: 'unassigned' }),
  boardTask('t-p7', 'Crew avatars on Today', 'proposed', null, { owner: 'unassigned' }),
  boardTask('t-p8', 'Search inside pages', 'proposed', 'mobile', { owner: 'unassigned' }),
  boardTask('t-p9', 'Board filter by label', 'proposed', 'board', { owner: 'unassigned' }),
  boardTask('t-t1', 'Pages list favourites', 'todo', 'mobile', { owner: 'me', due: at(7) }),
  boardTask('t-t2', 'Pair a computer from the phone', 'todo', 'agents', { owner: 'me' }),
  boardTask('t-t3', 'Run a routine now', 'todo', 'routines'),
  boardTask('t-t4', 'Needs me detail actions', 'todo', 'agents'),
  boardTask('t-t5', 'Sign-out warning', 'todo', 'mobile', { owner: 'me' }),
  boardTask('t-t6', 'Release notes for 0.2', 'todo', 'docs', { owner: 'me' }),
  boardTask('t-t7', 'Node chat reply quotes', 'todo', 'mobile'),
  boardTask('t-t8', 'Changes review diff colours', 'todo', 'agents'),
  boardTask('t-t9', 'Board card long titles', 'todo', 'board'),
  boardTask('t-t10', 'Weekly recap numbers', 'todo', null, { owner: 'me' }),
  boardTask('t-t11', 'Metrics resets', 'todo', 'agents'),
  boardTask('t-t12', 'Files share menu', 'todo', 'mobile'),
  boardTask('t-board-columns', 'Board columns swipe one at a time', 'in_progress', 'mobile', { priority: 'p0', due: at(11) }),
  boardTask('t-i2', 'Settings as a grouped list', 'in_progress', 'mobile', { due: at(7) }),
  boardTask('t-i3', 'Peek tap feedback', 'in_progress', 'board', { due: at(4) }),
  boardTask('t-i4', 'Needs me badge counts reminders', 'in_progress', 'agents', { owner: 'me' }),
  boardTask('t-i5', 'Thread steps summary', 'waiting_approval', 'agents'),
  boardTask('t-i6', 'Node face sizes', 'in_progress', 'mobile'),
  boardTask('t-i7', 'Crew members sheet', 'blocked', 'mobile', { owner: 'node', nodeAssignee: { name: 'SWE-1' } }),
  boardTask('t-d1', 'Mobile scope for keys', 'done', 'routines', { owner: 'me' }),
  boardTask('t-d2', 'Fix tab bar badge', 'done', 'mobile'),
  boardTask('t-d3', 'Dark tokens', 'done', 'mobile', { owner: 'me' }),
];

/** `GET /api/boards`: the custom boards. */
export const mockBoards: Board[] = [
  {
    id: 'b-reading',
    title: 'Reading',
    revision: 3,
    pageCount: 4,
    updatedAt: at(2),
    columns: [
      { id: 'c-next', name: 'Up next', color: 'gray' },
      { id: 'c-reading', name: 'Reading', color: 'blue' },
      { id: 'c-done', name: 'Read', color: 'green' },
    ],
  },
];

const boardPage = (id: string, title: string, columnId: string, labels: string[] = []): BoardPage => ({
  id,
  kind: 'page',
  title,
  columnId,
  boardOrder: (order += 1),
  labels,
  updatedAt: at(2),
});

/** `GET /api/boards/:id` for the custom board. */
export const mockCustomBoard: { board: Board; pages: BoardPage[] } = {
  board: mockBoards[0]!,
  pages: [
    boardPage('pg-r1', 'Attention is all you need', 'c-next', ['paper']),
    boardPage('pg-r2', 'The Bitter Lesson', 'c-reading', ['essay']),
    boardPage('pg-r3', 'Designing Data-Intensive Applications', 'c-reading', ['book']),
    boardPage('pg-r4', 'Shape Up', 'c-done', ['book']),
  ],
};

const shortDoc = (title: string): PageDocument => ({ type: 'doc', content: [paragraph(text(`Notes for ${title}.`))] });

/** `GET /api/pages/:id` for any page in the mock tree. */
export function mockPageFor(id: string): Page {
  if (id === mockPage.id) return mockPage;
  const found = mockPageDirectory.find((page) => page.id === id);
  const parent = found?.parentId ? mockPageDirectory.find((page) => page.id === found.parentId) : undefined;
  const title = found?.title ?? 'Untitled';
  return {
    ...mockPage,
    id,
    title,
    icon: found?.icon,
    parentId: found?.parentId ?? null,
    ancestors: parent ? [{ id: parent.id, title: parent.title, taskId: parent.kind === 'task' ? parent.id : null }] : [],
    revision: 1,
    content: found ? shortDoc(title) : { type: 'doc', content: [{ type: 'paragraph' }] },
  };
}

/** `GET /api/tasks/:id/page` for any task in the mocks. */
export function mockTaskPageFor(taskId: string): TaskPage {
  if (taskId === mockTaskPage.taskId) return mockTaskPage;
  const task = mockTaskFor(taskId);
  return { taskId, revision: 1, content: shortDoc(task.title), notes: '', updatedAt: at(2) };
}

/** `GET /api/tasks/:id` for any task in the mocks: the board's, the page tree's, or Today's (pinned and Focus). */
export function mockTaskFor(id: string): Task {
  const card = mockEnsembleTasks.find((task) => task.id === id);
  const listed = mockPageDirectory.find((page) => page.id === id);
  const today = mockTodayHome.tasks.find((task) => task.id === id);
  const base: Task = {
    id,
    title: card?.title ?? listed?.title ?? today?.title ?? 'Untitled',
    status: card?.status ?? today?.status ?? 'todo',
    owner: card?.owner ?? today?.owner ?? 'me',
    priority: card?.priority ?? today?.priority ?? 'p1',
    due: card?.due ?? today?.due ?? null,
    labels: card?.labels ?? [],
    sourceKind: 'manual',
    sourceUrl: null,
    nodeAssignee: card?.nodeAssignee ?? null,
    todayFocus: mockTodayStore.focusOf(id) ?? 'auto',
    updatedAt: card?.updatedAt ?? at(2),
  };
  if (id !== 't-board-columns') return base;
  return { ...base, labels: ['mobile', 'board'], sourceKind: 'github', sourceUrl: 'https://github.com/ensemblework/ensemble-app/pull/271' };
}

/** `GET /api/tasks/:id/runs` for the mockup's task: Codex at work. */
export const mockTaskRuns: TaskRun[] = [{ id: 'run-1', outcome: null, requestedModel: 'gpt-5-codex', startedAt: at(4, 8) }];

/** `GET /api/workspace?live=1`: the agents at work on the board's cards. */
export const mockLiveJobs: LiveJob[] = [
  { taskId: 't-board-columns', status: 'running', provider: 'codex', model: 'gpt-5-codex' },
  { taskId: 't-i2', status: 'queued', provider: 'copilot', model: null },
  { taskId: 't-i5', status: 'waiting_approval', provider: 'claude-code', model: 'claude-opus' },
];
