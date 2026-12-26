import type { Repo, TerminalOutput } from '@/api/hub/code';
import type { Device } from '@/api/hub/devices';
import { mockPendingDecisions, useMockNeedsMe } from '@/api/hub/decisions-mock';
import type { Ask, ThreadDetail, ThreadSummary, Turn, TurnFile, TurnRun } from '@/api/hub/threads';

/**
 * Mock-mode fixtures (`EXPO_PUBLIC_USE_MOCKS=1`) for Agents: Agents home, a live
 * and a finished thread, the terminal and New thread. Content
 * is copied from design/02-agents (agent names, titles, diffs and numbers there
 * are mock data too). The live thread streams: its reply grows a few words at
 * each read, as a real turn's steps do while the screen polls them.
 *
 * Owned by the Agents area (docs/WORK_SPLIT.md).
 */

const MIN = 60_000;
const started = Date.now();
const ago = (ms: number) => new Date(started - ms).toISOString();

/** Mock computers, as drawn in the Agents header and the sign-out sheet. */
export const mockDevices: Device[] = [
  {
    id: 'dev-home',
    name: "Akash's-HomeServer",
    platform: 'linux',
    online: true,
    lastSeenAt: '2026-12-04T09:40:00.000Z',
    createdAt: '2026-10-01T10:00:00.000Z',
    folders: ['~/code/ensemble'],
    capabilities: {
      engines: ['claude-code', 'codex', 'cursor-agent', 'copilot-cli'],
      webTerminal: true,
      agents: [
        { id: 'codex', signedIn: true, models: [{ id: 'gpt-6.1-sol', label: 'gpt-6.1-sol', isDefault: true }, { id: 'gpt-6.1-terra', label: 'gpt-6.1-terra' }, { id: 'gpt-6-luna', label: 'gpt-6-luna' }] },
        { id: 'claude-code', signedIn: true, models: [{ id: 'opus', label: 'Opus', isDefault: true }, { id: 'sonnet', label: 'Sonnet' }] },
        { id: 'cursor-agent', signedIn: true, models: [{ id: 'auto', label: 'Auto', isDefault: true }] },
        { id: 'copilot-cli', signedIn: true, models: [{ id: 'mai-code-2', label: 'MAI Code 2', isDefault: true }] },
      ],
    },
  },
  {
    id: 'dev-mac',
    name: "Akash's MacBook",
    platform: 'darwin',
    online: false,
    lastSeenAt: '2026-12-02T18:10:00.000Z',
    createdAt: '2026-11-12T10:00:00.000Z',
    folders: [],
    capabilities: { engines: ['claude-code', 'codex'], agents: [{ id: 'claude-code', signedIn: true, models: [] }, { id: 'codex', signedIn: true, models: [] }] },
  },
];

const HOME = { deviceId: 'dev-home', deviceName: "Akash's-HomeServer", folder: '~/code/ensemble' };
const TRELLIS = { deviceId: 'dev-home', deviceName: "Akash's-HomeServer", folder: '~/code/trellis' };

/** The Code tab's projects (`GET /api/agent/projects`). */
const projects = [
  { id: 'p-phone', name: 'Phone app', folder: '~/code/ensemble-app', threads: 2 },
  { id: 'p-node', name: 'Node brain', folder: '~/code/ensemble-node', threads: 0 },
];
const PHONE = { id: 'p-phone', name: 'Phone app' };

const LIVE_ID = 't-summarise';
const FINISHED_ID = 't-board-columns';
const EXPLAIN_ID = 't-explain';

/**
 * Agents home rows. Test reply working and Agent's own cloud wait on the person:
 * their ids match `mockDecisions` d1 and d2 in `src/mocks/needs-me.ts` (`origin.task.id`, `sessionId`).
 */
const threads: ThreadSummary[] = [
  { id: LIVE_ID, title: 'Summarise repo', updatedAt: ago(0), turns: 1, last: { id: 'j-summarise', status: 'running', engine: 'codex', model: 'gpt-6.1-sol' }, place: HOME },
  { id: 't-summarise-docs', parentId: LIVE_ID, title: 'Read the docs folder', updatedAt: ago(MIN), turns: 1, last: { id: 'j-summarise-docs', status: 'succeeded', engine: 'claude-code', model: 'sonnet' }, place: HOME },
  { id: 'thread-1', title: 'Test reply working', updatedAt: ago(2 * MIN), turns: 2, last: { id: 'job-1', status: 'waiting_approval', engine: 'claude-code', model: 'opus' }, place: HOME },
  { id: 'thread-2', title: "Agent's own cloud", updatedAt: ago(3 * MIN), turns: 1, last: { id: 'job-2', status: 'waiting_approval', engine: 'codex', model: 'gpt-6.1-sol' }, place: HOME },
  { id: 't-peek', title: 'Peek tap feedback', updatedAt: ago(4 * MIN), turns: 2, last: { id: 'j-peek', status: 'running', engine: 'cursor-agent', model: 'auto' }, place: HOME, project: PHONE },
  { id: EXPLAIN_ID, title: 'Explain repository layout', updatedAt: ago(20 * MIN), turns: 1, last: { id: 'j-explain', status: 'succeeded', engine: 'copilot-cli', model: 'mai-code-2' }, place: TRELLIS },
  { id: 't-board-build', parentId: FINISHED_ID, role: { id: 'role-builder', name: 'Builder' }, title: 'Snap columns one per swipe', updatedAt: ago(62 * MIN), turns: 2, last: { id: 'j-board-build', status: 'succeeded', engine: 'codex', model: 'gpt-5.5-codex' }, place: HOME },
  { id: 't-board-review', parentId: FINISHED_ID, role: { id: 'role-reviewer', name: 'Reviewer' }, title: 'Review the column snap', updatedAt: ago(61 * MIN), turns: 1, last: { id: 'j-board-review', status: 'succeeded', engine: 'claude-code', model: 'claude-opus-5-5' }, place: HOME },
  { id: FINISHED_ID, title: 'Board columns swipe', updatedAt: ago(60 * MIN), turns: 1, last: { id: 'j-board', status: 'succeeded', engine: 'codex', model: 'gpt-6.1-sol' }, place: HOME, project: PHONE },
  { id: 't-settings', title: 'Settings grouped list', updatedAt: ago(3 * 60 * MIN), turns: 3, last: { id: 'j-settings', status: 'succeeded', engine: 'copilot-cli', model: 'mai-code-2' }, place: HOME, project: PHONE },
  { id: 't-sync', title: 'Retry calendar sync', updatedAt: ago(26 * 60 * MIN), turns: 1, last: { id: 'j-sync', status: 'failed', engine: 'claude-code', model: 'opus' }, place: TRELLIS },
  { id: 't-lint', title: 'Fix lint warnings', updatedAt: ago(30 * 60 * MIN), turns: 1, last: { id: 'j-lint', status: 'succeeded', engine: 'gemini-cli', model: null }, place: { deviceId: 'dev-home', deviceName: "Akash's-HomeServer", folder: null } },
];

/** Already in the Bin. */
const binned = new Map<string, ThreadSummary>([
  ['t-old', { id: 't-old', title: 'Try the old sync worker', updatedAt: ago(2 * 24 * 60 * MIN), turns: 1, last: { id: 'j-old', status: 'cancelled', engine: 'codex', model: null }, place: HOME, deletedAt: ago(24 * 60 * MIN), purgeAt: new Date(started + 6 * 24 * 60 * MIN).toISOString() }],
]);
const renamed = new Map<string, string>();
const moved = new Map<string, { id: string; name: string } | null>();

/** This session's renames and moves on a row. */
function withEdits(thread: ThreadSummary): ThreadSummary {
  return { ...thread, title: renamed.get(thread.id) ?? thread.title, ...(moved.has(thread.id) ? { project: moved.get(thread.id) } : {}) };
}

/** Pinned on this phone, as drawn: Summarise repo and Board columns swipe. */
const pinned = [LIVE_ID, FINISHED_ID];

function turn(fields: Partial<Turn> & Pick<Turn, 'id' | 'status' | 'instructions'>): Turn {
  return {
    summary: null,
    progress: null,
    error: null,
    provider: 'codex',
    model: 'gpt-6.1-sol',
    runId: null,
    folder: '~/code/ensemble',
    branch: 'main',
    deviceId: 'dev-home',
    unattended: false,
    accessMode: 'read-write',
    files: [],
    deviceReviewId: null,
    results: [],
    completion: null,
    createdAt: ago(5 * MIN),
    startedAt: ago(5 * MIN),
    finishedAt: null,
    ...fields,
  };
}

// ---------- The live thread (design/02-agents/02-thread-live.png) ----------

const LIVE_REPLY =
  '**Ensemble** is an AI notes app and workspace for tasks, pages and files. It runs your coding agents on a paired computer. Threads live in the `Code` tab, one per folder, and each turn continues the agent session before it.';

/** The live turn reads files for its first few seconds, then writes its answer. */
const READING_MS = 8000;

/** How much of the live reply has "arrived": a few more words at each read. */
function streamedReply(): string {
  const words = LIVE_REPLY.split(' ');
  const shown = Math.min(words.length, 4 + Math.floor(Math.max(0, Date.now() - started - READING_MS) / 450));
  return words.slice(0, shown).join(' ');
}

const call = (name: string, path: string, ok: boolean | null = true) => ({ name, args: JSON.stringify({ path }), summary: path, ...(ok === null ? {} : { ok }) });

function liveRun(): TurnRun {
  const reading = Date.now() - started < READING_MS;
  return {
    id: 'r-summarise',
    startedAt: ago(90_000),
    endedAt: null,
    steps: [
      { id: 's1', index: 0, title: 'Thinking', status: 'done', reasoning: 'Read the overview and the Code tab doc first, then search for how Needs me is wired before summarising.', startedAt: ago(90_000), endedAt: ago(86_000) },
      { id: 's2', index: 1, title: 'Message', status: 'done', output: 'I’ll read the overview and the Code tab doc, then check how Needs me is wired.', startedAt: ago(86_000), endedAt: ago(86_000) },
      {
        id: 's3',
        index: 2,
        title: 'Tools',
        status: 'done',
        startedAt: ago(86_000),
        endedAt: ago(40_000),
        toolCalls: [
          call('Read', 'docs/00_PROJECT_OVERVIEW.md'),
          call('Read', 'docs/01_ARCHITECTURE.md'),
          { name: 'Grep', args: JSON.stringify({ pattern: 'Needs me', path: 'apps' }), summary: 'Grep "Needs me"', ok: true },
          call('Read', 'apps/hub-api/src/routes/decisions.ts'),
          { name: 'Glob', args: JSON.stringify({ pattern: 'apps/*/package.json' }), summary: 'Glob apps/*/package.json', ok: true },
          call('Read', 'README.md'),
        ],
      },
      { id: 's4', index: 3, title: 'Tools', status: reading ? 'running' : 'done', startedAt: ago(40_000), toolCalls: [call('Read', 'docs/16_CODE_TAB.md', reading ? null : true)] },
      ...(reading ? [] : [{ id: 's5', index: 4, title: 'Message', status: 'running', output: streamedReply(), startedAt: ago(10_000) }]),
    ],
  };
}

function liveThread(): ThreadDetail {
  return {
    thread: { id: LIVE_ID, title: 'Summarise repo', place: HOME },
    turns: [turn({ id: 'j-summarise', status: 'running', instructions: 'Summarise repo', runId: 'r-summarise', progress: 'Reading docs/16_CODE_TAB.md', startedAt: ago(90_000) })],
    asks: [
      {
        id: 'ask-install',
        source: 'codex',
        event: 'permission',
        toolName: 'Shell',
        title: 'Run `pnpm install --frozen-lockfile`',
        cwd: '~/code/ensemble',
        canAnswer: true,
        detail: { command: 'pnpm install --frozen-lockfile' },
        sessionId: 'j-summarise',
      },
    ],
  };
}

// ---------- The finished thread (design/02-agents/03-thread-artifacts.png) ----------

const BOARD_FILES = [
  { path: 'components/board/BoardColumn.tsx', added: 84, removed: 12 },
  { path: 'components/board/BoardView.tsx', added: 61, removed: 9 },
  { path: 'hooks/useColumnSnap.ts', added: 102, removed: 0 },
  { path: 'styles/board.module.css', added: 48, removed: 27 },
  { path: 'tests/board-columns.test.tsx', added: 17, removed: 0 },
];

const finishedThread: ThreadDetail = {
  // A thread that led a team (mock roles in src/mocks/roles.ts): its roles' threads, the plan and their reports.
  thread: { id: FINISHED_ID, title: 'Board columns', place: HOME, team: { on: true, roleIds: ['role-lead', 'role-builder', 'role-reviewer'] }, toolsOff: [] },
  children: [
    { id: 't-board-build', title: 'Snap columns one per swipe', role: { id: 'role-builder', name: 'Builder' }, agent: 'codex', model: 'gpt-5.5-codex', state: 'done', lastLine: 'Added useColumnSnap and a test.', round: 2, report: 'Columns snap one per swipe.' },
    { id: 't-board-review', title: 'Review the column snap', role: { id: 'role-reviewer', name: 'Reviewer' }, agent: 'claude-code', model: 'claude-opus-5-5', state: 'done', lastLine: 'One important finding, fixed in round 2.', round: 1, report: 'Looks good after the fix.' },
  ],
  plan: [
    { title: 'Snap columns one per swipe', roles: ['Builder'], status: 'done' },
    { title: 'Review the change', roles: ['Reviewer'], status: 'done' },
    { title: 'Screenshot the board', roles: [], status: 'done' },
  ],
  reports: [
    { childId: 't-board-review', jobId: 'j-board-review', role: 'Reviewer', agent: 'claude-code', model: 'claude-opus-5-5', round: 1, outcome: 'succeeded', text: 'The snap works. The last column overshot on a fast fling; fixed by clamping the target index.', findings: [{ severity: 'important', text: 'Fast fling overshoots the last column', file: 'hooks/useColumnSnap.ts', line: 42 }, { severity: 'minor', text: 'Test name could say what it checks' }], at: ago(61 * MIN) },
    { childId: 't-board-build', jobId: 'j-board-build', role: 'Builder', agent: 'codex', model: 'gpt-5.5-codex', round: 2, outcome: 'succeeded', text: 'Added `useColumnSnap` and a test. Clamped the target index after review.', findings: [], at: ago(62 * MIN) },
  ],
  teamAsks: [],
  turns: [
    turn({
      id: 'j-board',
      status: 'succeeded',
      instructions: 'Make board columns snap one per swipe, then screenshot it.',
      summary: 'Done. Columns now snap one per swipe via `useColumnSnap`. Notes and a test are attached.',
      runId: 'r-board',
      branch: 'feat/board-columns',
      files: BOARD_FILES,
      deviceReviewId: 'rev-board',
      results: [
        { kind: 'commit', url: null, sha: 'dca4b19' },
        { kind: 'pr', url: 'https://github.com/ensemblework/ensemble/pull/271' },
      ],
      completion: { checks: { state: 'passed', passed: 3, failed: 0 }, pr: { state: 'open', url: 'https://github.com/ensemblework/ensemble/pull/271' }, accepted: { state: 'pending' } },
      createdAt: ago(70 * MIN),
      startedAt: ago(70 * MIN),
      finishedAt: ago(60 * MIN),
    }),
  ],
  asks: [],
};

const finishedRun: TurnRun = {
  id: 'r-board',
  startedAt: ago(70 * MIN),
  endedAt: ago(60 * MIN),
  steps: [
    { id: 'b1', index: 0, title: 'Thinking', status: 'done', reasoning: 'Snap needs one column per page width; a hook can own the scroll snapping.', startedAt: ago(70 * MIN), endedAt: ago(70 * MIN - 6000) },
    {
      id: 'b2',
      index: 1,
      title: 'Tools',
      status: 'done',
      startedAt: ago(69 * MIN),
      endedAt: ago(61 * MIN),
      toolCalls: [
        call('Read', 'components/board/BoardColumn.tsx'),
        call('Read', 'components/board/BoardView.tsx'),
        call('Edit', 'components/board/BoardColumn.tsx'),
        call('Write', 'hooks/useColumnSnap.ts'),
        call('Edit', 'styles/board.module.css'),
        { name: 'Bash', args: JSON.stringify({ command: 'pnpm test board-columns' }), summary: 'pnpm test board-columns', ok: true },
      ],
    },
  ],
};

/** The finished turn's files: its five changes, plus the notes, the test script and the screenshots it left outside them. */
const turnFiles: TurnFile[] = [
  ...BOARD_FILES.map((file) => ({ ...file, status: 'modified', binary: false, stored: true })),
  { path: 'notes/SUMMARY.md', status: 'added', added: 48, removed: 0, binary: false, stored: true },
  { path: 'notes/snap_test.py', status: 'added', added: 36, removed: 0, binary: false, stored: true },
  { path: 'screenshots/board-1.png', status: 'added', added: 0, removed: 0, binary: true, stored: false },
  { path: 'screenshots/board-2.png', status: 'added', added: 0, removed: 0, binary: true, stored: false },
  { path: 'screenshots/board-3.png', status: 'added', added: 0, removed: 0, binary: true, stored: false },
  { path: 'screenshots/board-4.png', status: 'added', added: 0, removed: 0, binary: true, stored: false },
];

// ---------- A long finished reply (every kind of Markdown a reply can hold) ----------

/**
 * Copilot's engine joins its messages with no space ("…and tests.I have…"),
 * as the owner saw on the iPhone: the thread splits them into paragraphs.
 */
const EXPLAIN_REPLY = [
  'Info: Remote index: queued ensemblework/trellis for indexingI’ll read the project docs, map the main folders, and check the entry points before summarising.I have the high-level map; I’m tracing the startup, state, and lesson execution paths so the explanation reflects how pieces communicate.**Trellis is a TypeScript/Electron desktop IDE with an AI teacher.** It separates UI, teaching logic and shared utilities, but builds as one desktop application.',
  '',
  '| Folder | Responsibility |',
  '| --- | --- |',
  '| [`apps/ide-shell/`](apps/ide-shell/) | Application entry point: manages windows, native services, `preload/` (the typed bridge) and `renderer/` (the React workbench, state and the teacher stage). |',
  '| [`apps/agent-server/`](apps/agent-server/) | Lesson labs, curated packs, the model runtime and safety checks. |',
  '| `packages/lesson-engine/` | The shared lesson state machine and grading. |',
  '',
  '## Top level',
  '',
  '- `apps/ide-shell/`: Electron entry point, native window, settings, IPC, and the React workbench.',
  '- `apps/agent-server/`: lesson labs, curated packs, model runtime, safety checks, and teacher orchestration.',
  '- `apps/editor-webview/`, `terminal-canvas/`, `browser-pane/`, `chat-panel/`: UI pieces for Monaco, xterm, docs and the teacher panel.',
  '- `packages/lesson-engine/`: the shared lesson state machine and grading, used by both the shell and the server. The [architecture notes](https://github.com/ensemblework/ensemble/blob/main/docs/01_ARCHITECTURE.md) say how a lesson moves between them.',
  '',
  '## How the pieces talk',
  '',
  '| Piece | Talks to | Over | Notes |',
  '| --- | --- | --- | --- |',
  '| `ide-shell` | `agent-server` | IPC and WebSocket | Starts the server as a child process at launch |',
  '| `chat-panel` | `agent-server` | WebSocket | Streams the teacher’s replies token by token |',
  '| `lesson-engine` | both | imports | Pure TypeScript, no input or output of its own |',
  '| `terminal-canvas` | `ide-shell` | IPC | Runs commands in a sandboxed pty |',
  '',
  'The startup path, trimmed:',
  '',
  '```ts',
  '// apps/ide-shell/src/main.ts',
  'app.whenReady().then(async () => {',
  '  const server = await startAgentServer({ port: 0, packs: loadCuratedPacks(settings.packsDir) });',
  '  createWindow({ serverUrl: server.url });',
  '});',
  '```',
  '',
  '![The workbench with the teacher panel open](https://picsum.photos/seed/ensemble-board/960/540)',
  '',
  '> Tests sit next to each package (`*.test.ts`); `pnpm test` runs them all with Vitest.',
  '',
  'I wrote the map up as a page, and the flaky timer test is already a task:',
  '',
  '- [Trellis repository map](ensemble://page/pg-map-2026)',
  '- https://app.ensemblework.com/tasks/t-review-268',
  '',
  '---',
  '',
  '- [x] Read the guidance',
  '- [x] Trace the entry points',
  '- [ ] Fix the flaky `lesson-timer` test',
].join('\n');

const explainThread: ThreadDetail = {
  thread: { id: EXPLAIN_ID, title: 'Explain repository layout', place: HOME },
  turns: [
    turn({
      id: 'j-explain',
      status: 'succeeded',
      instructions: 'Explain how this repository is organised',
      summary: EXPLAIN_REPLY,
      provider: 'copilot-cli',
      model: 'mai-code-2',
      runId: 'r-explain',
      toolCalls: 14,
      createdAt: ago(23 * MIN),
      startedAt: ago(23 * MIN),
      finishedAt: ago(20 * MIN - 25_000),
    }),
  ],
  asks: [],
};

const explainRun: TurnRun = {
  id: 'r-explain',
  startedAt: ago(23 * MIN),
  endedAt: ago(20 * MIN),
  steps: [
    { id: 'e0', index: 0, title: 'Message', status: 'done', output: 'Info: Remote index: queued ensemblework/trellis for indexing', startedAt: ago(23 * MIN), endedAt: ago(23 * MIN) },
    { id: 'e1', index: 1, title: 'Thinking', status: 'done', reasoning: '**Reading the guidance first**\n\nStart from the README and the workspace file, then follow each app’s entry point.', startedAt: ago(23 * MIN), endedAt: ago(23 * MIN - 5000) },
    { id: 'e2', index: 2, title: 'Message', status: 'done', output: 'I’ll read the project docs, map the main folders, and check the entry points before summarising.', startedAt: ago(23 * MIN - 5000), endedAt: ago(23 * MIN - 5000) },
    {
      id: 'e3',
      index: 3,
      title: 'Tools',
      status: 'done',
      startedAt: ago(23 * MIN - 5000),
      endedAt: ago(21 * MIN),
      toolCalls: [
        call('read', 'README.md'),
        call('read', 'pnpm-workspace.yaml'),
        { name: 'search', args: JSON.stringify({ pattern: 'apps/*/package.json' }), summary: 'Glob apps/*/package.json', ok: true },
        call('read', 'apps/ide-shell/src/main.ts'),
        call('read', 'apps/agent-server/src/index.ts'),
        { name: 'search', args: JSON.stringify({ pattern: 'startAgentServer', path: 'apps' }), summary: 'Grep startAgentServer', ok: true },
        { name: 'execute', args: JSON.stringify({ command: 'pnpm test --filter lesson-engine', description: 'Run the lesson engine tests' }), summary: 'pnpm test --filter lesson-engine', ok: false },
      ],
    },
    { id: 'e4', index: 4, title: 'Message', status: 'done', output: 'I have the high-level map; I’m tracing the startup, state, and lesson execution paths so the explanation reflects how pieces communicate.', startedAt: ago(21 * MIN), endedAt: ago(21 * MIN) },
    { id: 'e5', index: 5, title: 'Thinking', status: 'done', reasoning: 'The shell starts the server as a child process; the chat panel streams over a WebSocket.', startedAt: ago(21 * MIN), endedAt: ago(21 * MIN - 3000) },
    { id: 'e6', index: 6, title: 'Tools', status: 'done', startedAt: ago(21 * MIN), endedAt: ago(20 * MIN), toolCalls: [{ name: 'fetch', args: JSON.stringify({ url: 'https://www.electronjs.org/docs/latest/tutorial/ipc' }), summary: 'Electron IPC docs', ok: true }] },
    { id: 'e7', index: 7, title: 'Message', status: 'done', output: '**Trellis is a TypeScript/Electron desktop IDE with an AI teacher.** It separates UI, teaching logic and shared utilities, but builds as one desktop application.', startedAt: ago(20 * MIN), endedAt: ago(20 * MIN) },
  ],
};

// ---------- Other threads, for opening any row ----------

/**
 * What a waiting thread asks: the Needs me fixture's request from it, so Open thread shows the same
 * ask. Answered in Needs me, in Agents' Needs you or in the thread, it is gone from all three (the
 * Needs me mock store, `decisions-mock.ts`).
 */
function asksOf(threadId: string): Ask[] {
  return mockPendingDecisions()
    .filter((decision) => decision.canAnswer && (decision as { origin?: { task?: { id?: string } } }).origin?.task?.id === threadId)
    .map((decision) => ({
      id: decision.id,
      source: decision.source,
      event: decision.event,
      toolName: decision.toolName ?? null,
      title: decision.title,
      cwd: decision.cwd ?? null,
      canAnswer: true,
      detail: (decision as { detail?: unknown }).detail,
      sessionId: decision.sessionId ?? null,
    }));
}

/** A waiting thread whose asks are all answered works on, as the server's would. */
function withAnswers(summary: ThreadSummary): ThreadSummary {
  if (summary.last?.status !== 'waiting_approval' || asksOf(summary.id).length) return summary;
  return { ...summary, last: { ...summary.last, status: 'running' } };
}

function simpleThread(summary: ThreadSummary): ThreadDetail {
  const status = summary.last?.status ?? 'succeeded';
  const done = status === 'succeeded';
  return {
    thread: {
      id: summary.id,
      title: summary.title,
      place: summary.place,
      // A role's thread of a team: its role, and the lead's thread it works for.
      ...(summary.role ? { role: summary.role, parent: threads.find((row) => row.id === summary.parentId) ? { id: summary.parentId!, title: threads.find((row) => row.id === summary.parentId)!.title } : null } : {}),
    },
    turns: [
      turn({
        id: summary.last?.id ?? `${summary.id}-turn`,
        status,
        provider: summary.last?.engine ?? 'codex',
        model: summary.last?.model ?? null,
        instructions: summary.title,
        summary: done ? 'Done. The change is ready for review.' : null,
        error: status === 'failed' ? 'The calendar answered 503 three times. Try again later.' : null,
        progress: status === 'running' ? 'Editing components/peek/Peek.tsx' : null,
        finishedAt: done || status === 'failed' ? summary.updatedAt : null,
      }),
    ],
    asks: status === 'waiting_approval' ? asksOf(summary.id) : [],
  };
}

// ---------- New thread and terminal ----------

const repos: Repo[] = [
  { path: '~/code/ensemble', name: 'ensemble', branch: 'main' },
  { path: '~/code/ensemble-app', name: 'ensemble-app', branch: 'main' },
  { path: '~/code/ensemble-node', name: 'ensemble-node', branch: 'main' },
];

/** The agent's own session output, as the terminal tab draws it (design/02-agents/06-thread-terminal-advanced.png). */
const log = [
  '› Summarise repo',
  '',
  '● Read docs/00_PROJECT_OVERVIEW.md',
  '● Read docs/16_CODE_TAB.md',
  '● Search "Needs me" · 14 hits',
  '',
  'Ensemble is one account across 4 surfaces:',
  '  1. Hub web app     apps/web',
  '  2. Desktop app     apps/desktop',
  '  3. CLI             packages/cli',
  '  4. Editor bridge   packages/bridge',
  '',
  '✻ Cogitated for 1m 19s',
  '',
].join('\n');

function terminalOutput(_runId: string): TerminalOutput {
  return { chunks: [{ seq: 0, text: 'On branch main\nYour branch is up to date with origin/main.\n\nnothing to commit, working tree clean\n' }], done: true, exitCode: 0 };
}

// ---------- What the person did in mock mode, so the next read keeps it ----------

const stopped = new Set<string>();
const sent = new Map<string, Turn[]>();

function withActions(detail: ThreadDetail): ThreadDetail {
  const extra = sent.get(detail.thread.id) ?? [];
  const turns = [...detail.turns, ...extra].map((row, index, all) => {
    if (stopped.has(row.id)) return { ...row, status: 'cancelled', finishedAt: row.finishedAt ?? new Date().toISOString() };
    // A message sent after a working turn steers it: that turn stops for it.
    if (index < all.length - 1 && extra.length && row.status === 'running') return { ...row, status: 'cancelled' };
    return row;
  });
  const answered = useMockNeedsMe.getState().answered;
  const thread = { ...detail.thread, title: renamed.get(detail.thread.id) ?? detail.thread.title };
  return { ...detail, thread, turns, asks: detail.asks.filter((ask) => !answered.includes(ask.id)) };
}

export const mockAgents = {
  liveThreadId: LIVE_ID,
  finishedThreadId: FINISHED_ID,
  threads,
  pinned,
  /** Finished since you last looked (Agents home's Unread filter). */
  unread: [EXPLAIN_ID],
  /** `GET /api/agent/threads` with this session's answers. */
  threadsNow(): ThreadSummary[] {
    return threads.filter((row) => !binned.has(row.id)).map(withAnswers).map(withEdits);
  },
  binNow(): ThreadSummary[] {
    return [...binned.values()].map(withEdits).sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? ''));
  },
  projects,
  rename(id: string, title: string) {
    renamed.set(id, title);
  },
  move(id: string, project: { id: string; name: string } | null) {
    moved.set(id, project);
  },
  remove(id: string) {
    const row = threads.find((thread) => thread.id === id);
    if (row) binned.set(id, { ...row, deletedAt: new Date().toISOString(), purgeAt: new Date(Date.now() + 7 * 24 * 60 * MIN).toISOString() });
  },
  restore(id: string) {
    binned.delete(id);
  },
  purge(id: string) {
    binned.delete(id);
    const index = threads.findIndex((thread) => thread.id === id);
    if (index >= 0) threads.splice(index, 1);
  },
  thread(id: string): Promise<ThreadDetail> {
    if (id === LIVE_ID) return Promise.resolve(withActions(liveThread()));
    if (id === FINISHED_ID) return Promise.resolve(withActions(finishedThread));
    if (id === EXPLAIN_ID) return Promise.resolve(withActions(explainThread));
    const summary = threads.find((row) => row.id === id);
    return summary ? Promise.resolve(withActions(simpleThread(withAnswers(summary)))) : Promise.reject(new Error('That thread is gone.'));
  },
  /** An ask answered in the thread leaves Needs me and the counts too (one mock store). */
  answer(askId: string) {
    useMockNeedsMe.getState().answer(askId);
  },
  stop(jobId: string) {
    stopped.add(jobId);
  },
  send(threadId: string, text: string, engine: string | null) {
    const list = sent.get(threadId) ?? [];
    const now = new Date().toISOString();
    list.push(turn({ id: `mock-sent-${list.length}`, status: 'queued', instructions: text, provider: engine ?? 'codex', progress: 'Waiting for the computer', createdAt: now, startedAt: null }));
    sent.set(threadId, list);
  },
  run(runId: string): Promise<TurnRun> {
    if (runId === 'r-summarise') return Promise.resolve(liveRun());
    if (runId === 'r-board') return Promise.resolve(finishedRun);
    if (runId === 'r-explain') return Promise.resolve(explainRun);
    return Promise.resolve({ id: runId, startedAt: ago(MIN), endedAt: null, steps: [] });
  },
  turnFiles,
  repos,
  log,
  terminalOutput,
};
