import type { FileDiff, Repo, ReviewSource, TerminalOutput } from '@/api/hub/code';
import type { Device } from '@/api/hub/devices';
import { mockPendingDecisions, useMockNeedsMe } from '@/api/hub/decisions-mock';
import type { Ask, ThreadDetail, ThreadSummary, Turn, TurnFile, TurnRun } from '@/api/hub/threads';
import { parseUnifiedDiff } from '@/screens/agents/diff';

/**
 * Mock-mode fixtures (`EXPO_PUBLIC_USE_MOCKS=1`) for Agents: Agents home, a live
 * and a finished thread, Changes review, the terminal and New thread. Content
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

const LIVE_ID = 't-summarise';
const FINISHED_ID = 't-board-columns';
const EXPLAIN_ID = 't-explain';

/**
 * Agents home rows. Test reply working and Agent's own cloud wait on the person:
 * their ids match `mockDecisions` d1 and d2 in `src/mocks/needs-me.ts` (`origin.task.id`, `sessionId`).
 */
const threads: ThreadSummary[] = [
  { id: LIVE_ID, title: 'Summarise repo', updatedAt: ago(0), turns: 1, last: { id: 'j-summarise', status: 'running', engine: 'codex', model: 'gpt-6.1-sol' }, place: HOME },
  { id: 'thread-1', title: 'Test reply working', updatedAt: ago(2 * MIN), turns: 2, last: { id: 'job-1', status: 'waiting_approval', engine: 'claude-code', model: 'opus' }, place: HOME },
  { id: 'thread-2', title: "Agent's own cloud", updatedAt: ago(3 * MIN), turns: 1, last: { id: 'job-2', status: 'waiting_approval', engine: 'codex', model: 'gpt-6.1-sol' }, place: HOME },
  { id: 't-peek', title: 'Peek tap feedback', updatedAt: ago(4 * MIN), turns: 2, last: { id: 'j-peek', status: 'running', engine: 'cursor-agent', model: 'auto' }, place: HOME },
  { id: EXPLAIN_ID, title: 'Explain repository layout', updatedAt: ago(20 * MIN), turns: 1, last: { id: 'j-explain', status: 'succeeded', engine: 'copilot-cli', model: 'mai-code-2' }, place: HOME },
  { id: FINISHED_ID, title: 'Board columns swipe', updatedAt: ago(60 * MIN), turns: 1, last: { id: 'j-board', status: 'succeeded', engine: 'codex', model: 'gpt-6.1-sol' }, place: HOME },
  { id: 't-settings', title: 'Settings grouped list', updatedAt: ago(3 * 60 * MIN), turns: 3, last: { id: 'j-settings', status: 'succeeded', engine: 'copilot-cli', model: 'mai-code-2' }, place: HOME },
  { id: 't-sync', title: 'Retry calendar sync', updatedAt: ago(26 * 60 * MIN), turns: 1, last: { id: 'j-sync', status: 'failed', engine: 'claude-code', model: 'opus' }, place: HOME },
];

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

/** How much of the live reply has "arrived": a few more words at each read. */
function streamedReply(): string {
  const words = LIVE_REPLY.split(' ');
  const shown = Math.min(words.length, 4 + Math.floor((Date.now() - started) / 450));
  return words.slice(0, shown).join(' ');
}

const call = (name: string, path: string, ok: boolean | null = true) => ({ name, args: JSON.stringify({ path }), summary: path, ...(ok === null ? {} : { ok }) });

function liveRun(): TurnRun {
  return {
    id: 'r-summarise',
    startedAt: ago(90_000),
    endedAt: null,
    steps: [
      { id: 's1', index: 0, title: 'Thinking', status: 'done', reasoning: 'Read the overview and the Code tab doc first, then search for how Needs me is wired before summarising.', startedAt: ago(90_000), endedAt: ago(86_000) },
      {
        id: 's2',
        index: 1,
        title: 'Tools',
        status: 'running',
        startedAt: ago(86_000),
        toolCalls: [
          call('Read', 'docs/00_PROJECT_OVERVIEW.md'),
          call('Read', 'docs/01_ARCHITECTURE.md'),
          call('Grep', '"Needs me"'),
          call('Read', 'apps/hub-api/src/routes/decisions.ts'),
          call('Glob', 'apps/*/package.json'),
          call('Read', 'README.md'),
          call('Read', 'docs/16_CODE_TAB.md', null),
        ],
      },
      { id: 's3', index: 2, title: 'Message', status: 'running', output: streamedReply(), startedAt: ago(10_000) },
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
  thread: { id: FINISHED_ID, title: 'Board columns', place: HOME },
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
  'I’ll map the top-level structure, read the repository guidance, and trace the main entry points and tests.I have the high-level map; I’m tracing the startup, state, and lesson execution paths so the explanation reflects how pieces communicate.Trellis is a pnpm monorepo for an Electron-based AI tutoring IDE.',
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
    { id: 'e1', index: 0, title: 'Thinking', status: 'done', reasoning: 'Start from the README and the workspace file, then follow each app’s entry point.', startedAt: ago(23 * MIN), endedAt: ago(23 * MIN - 5000) },
    {
      id: 'e2',
      index: 1,
      title: 'Tools',
      status: 'done',
      startedAt: ago(23 * MIN - 5000),
      endedAt: ago(20 * MIN),
      toolCalls: [
        call('Read', 'README.md'),
        call('Read', 'pnpm-workspace.yaml'),
        call('Glob', 'apps/*/package.json'),
        call('Read', 'apps/ide-shell/src/main.ts'),
        call('Read', 'apps/agent-server/src/index.ts'),
        call('Grep', 'startAgentServer'),
        { name: 'Bash', args: JSON.stringify({ command: 'pnpm test --filter lesson-engine' }), summary: 'pnpm test --filter lesson-engine', ok: false },
      ],
    },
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
    thread: { id: summary.id, title: summary.title, place: summary.place },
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

// ---------- Changes review (design/02-agents/04-changes-review.png) ----------

const reviewSource: ReviewSource = {
  review: { id: 'rev-board', completedAt: null, runBranch: true, canPush: true },
  repo: '~/code/ensemble',
  branch: 'feat/board-columns',
  title: 'Board columns swipe',
  files: BOARD_FILES.map((file) => ({ ...file, status: file.path.includes('useColumnSnap') || file.path.includes('.test.') ? 'A' : 'M', binary: false })),
  decisions: [],
};

const COLUMN_DIFF = `--- a/components/board/BoardColumn.tsx
+++ b/components/board/BoardColumn.tsx
@@ -34,5 +34,6 @@
 export function BoardColumn({ cards }) {
-  return <div style={{ width: 280 }}>
+  const ref = useColumnSnap()
+  return <section ref={ref} className={s.col}>
     {cards.map(renderCard)}
-  </div>
+    <ColumnFooter n={cards.length} />
+  </section>
@@ -75,3 +76,3 @@
 }
-export default BoardColumn
+export default memo(BoardColumn)
`;

const GENERIC_DIFF = (path: string) => `--- a/${path}
+++ b/${path}
@@ -1,4 +1,5 @@
 import { useRef } from 'react'
-const WIDTH = 280
+const WIDTH = 'calc(100vw - 32px)'
+const SNAP = 'x mandatory'
 export const board = { WIDTH }
-// old layout
+export const snap = { SNAP }
`;

function fileDiff(path: string): FileDiff {
  const [parsed] = parseUnifiedDiff(path.endsWith('BoardColumn.tsx') ? COLUMN_DIFF : GENERIC_DIFF(path));
  return {
    diff: {
      path,
      isNew: false,
      binary: false,
      hunks: (parsed?.hunks ?? []).map((hunk, index) => ({
        key: `${path}#${index}`,
        oldStart: hunk.oldStart,
        newStart: hunk.newStart,
        lines: hunk.lines.map((line) => ({ type: line.kind, text: line.text, oldNo: line.oldNo, newNo: line.newNo })),
      })),
    },
    decisions: [],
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
  return { ...detail, turns, asks: detail.asks.filter((ask) => !answered.includes(ask.id)) };
}

export const mockAgents = {
  liveThreadId: LIVE_ID,
  finishedThreadId: FINISHED_ID,
  threads,
  pinned,
  /** `GET /api/agent/threads` with this session's answers. */
  threadsNow(): ThreadSummary[] {
    return threads.map(withAnswers);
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
  reviewSource,
  fileDiff,
  repos,
  log,
  terminalOutput,
};
