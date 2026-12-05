/**
 * Mock-mode fixtures (`EXPO_PUBLIC_USE_MOCKS=1`) for More: Runs, Routines,
 * Metrics, Weekly recap and Files, copied from design/06-more. Shapes are the
 * real API's (types from src/api/hub/{runs,routines,metrics,recap,documents}.ts).
 * Times are relative to now, so "Today" and "Yesterday" stay true.
 * Owned by the More + Settings + account area (docs/WORK_SPLIT.md). No emoji.
 */
import type { FileRecord } from '@/api/hub/documents';
import type { MetricsDay, Usage } from '@/api/hub/metrics';
import type { Recap } from '@/api/hub/recap';
import type { RoutineList } from '@/api/hub/routines';
import type { LogChunk, Run, RunDetailResponse, RunStep } from '@/api/hub/runs';

const now = Date.now();
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const ahead = (minutes: number) => new Date(now + minutes * 60_000).toISOString();
/** Today (or `days` ago) at a clock time, never in the future. */
function at(days: number, hour: number, minute: number): string {
  const date = new Date(now);
  date.setDate(date.getDate() - days);
  date.setHours(hour, minute, 0, 0);
  return new Date(Math.min(date.getTime(), now - 60_000)).toISOString();
}
/** Tomorrow at a clock time. */
function tomorrowAt(hour: number, minute: number): string {
  const date = new Date(now);
  date.setDate(date.getDate() + 1);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}
/** The next weekday (0 = Sunday) at 00:00, at least a day ahead. */
function nextWeekday(day: number): string {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + (((day - date.getDay() + 7) % 7) || 7));
  return date.toISOString();
}

export const mockRuns: Run[] = [
  { id: 'run-1', title: 'Summarise repo', outcome: null, engineName: 'Codex', where: 'device', deviceName: 'ensemble', jobId: 'job-1', jobStatus: 'running', startedAt: ago(1.32), endedAt: null },
  { id: 'run-2', title: 'Board columns swipe', outcome: 'success', engineName: 'Codex', where: 'device', deviceName: 'HomeServer', jobId: 'job-2', jobStatus: 'succeeded', startedAt: ago(95), endedAt: ago(83) },
  { id: 'run-3', title: 'Test reply working', outcome: 'cancelled', engineName: 'Claude Code', where: 'device', deviceName: 'HomeServer', jobId: 'job-3', jobStatus: 'cancelled', startedAt: ago(190), endedAt: ago(186) },
  { id: 'run-4', title: "Agent's own cloud #265", outcome: 'success', engineName: 'Codex', where: 'server', deviceName: null, jobId: 'job-4', jobStatus: 'succeeded', startedAt: at(1, 22, 31), endedAt: at(1, 22, 37) },
  { id: 'run-5', title: 'Settings grouped list', outcome: 'success', engineName: 'GitHub Copilot', where: 'device', deviceName: 'HomeServer', jobId: 'job-5', jobStatus: 'succeeded', startedAt: at(1, 16, 2), endedAt: at(1, 16, 26) },
];

const baseJob = { model: 'gpt-5.5-codex', modelUsed: 'gpt-5.5-codex', where: 'device', folder: '~/code/ensemble', repoUrl: 'https://github.com/ensemblework/ensemble' };

/** `GET /api/runs/:id` as the server sends it: the title on `task`, the agent and status on `job`. */
function detailRun(run: Run, steps: RunStep[]): RunDetailResponse['run'] {
  return { id: run.id, task: { id: `task-${run.id}`, title: run.title }, outcome: run.outcome, error: run.error ?? null, requestedModel: null, startedAt: run.startedAt, endedAt: run.endedAt, steps };
}

export const mockRunDetails: Record<string, RunDetailResponse> = {
  'run-1': {
    run: detailRun(mockRuns[0], [{ id: 's1', index: 0, title: 'Read the repository', status: 'done' }, { id: 's2', index: 1, title: 'Write the summary', status: 'running' }]),
    job: { ...baseJob, id: 'job-1', status: 'running', engineName: 'Codex', deviceName: 'HomeServer', branch: null, files: [], results: [], startedAt: mockRuns[0].startedAt, finishedAt: null },
  },
  'run-2': {
    run: detailRun(mockRuns[1], [
        { id: 's1', index: 0, title: 'Find the board column code', status: 'done' },
        { id: 's2', index: 1, title: 'Snap one column per swipe', status: 'done' },
        { id: 's3', index: 2, title: 'Run the tests', status: 'done' },
      ]),
    job: {
      ...baseJob,
      id: 'job-2',
      status: 'succeeded',
      engineName: 'Codex',
      deviceName: 'HomeServer',
      branch: 'codex/board-columns-swipe',
      files: [
        { path: 'apps/hub-web/components/board/columns.tsx', added: 214, removed: 41 },
        { path: 'apps/hub-web/components/board/snap.ts', added: 62, removed: 0 },
        { path: 'apps/hub-web/components/board/snap.test.ts', added: 36, removed: 7 },
      ],
      results: [{ kind: 'pr', url: 'https://github.com/ensemblework/ensemble/pull/271' }],
      startedAt: mockRuns[1].startedAt,
      finishedAt: mockRuns[1].endedAt,
    },
  },
  'run-3': {
    run: detailRun(mockRuns[2], [{ id: 's1', index: 0, title: 'Reply to the test thread', status: 'skipped' }]),
    job: { ...baseJob, id: 'job-3', status: 'cancelled', engineName: 'Claude Code', model: 'claude-opus-5-5', modelUsed: 'claude-opus-5-5', deviceName: 'HomeServer', branch: null, files: [], results: [], startedAt: mockRuns[2].startedAt, finishedAt: mockRuns[2].endedAt },
  },
  'run-4': {
    run: detailRun(mockRuns[3], []),
    job: { ...baseJob, id: 'job-4', status: 'succeeded', engineName: 'Codex', where: 'server', deviceName: null, branch: 'codex/cloud-265', files: [{ path: 'apps/hub-api/src/routes/runs.ts', added: 18, removed: 4 }], results: [{ kind: 'pr', url: 'https://github.com/ensemblework/ensemble/pull/265' }], startedAt: mockRuns[3].startedAt, finishedAt: mockRuns[3].endedAt },
  },
  'run-5': {
    run: detailRun(mockRuns[4], []),
    job: { ...baseJob, id: 'job-5', status: 'succeeded', engineName: 'GitHub Copilot', model: 'gpt-6-luna', modelUsed: 'gpt-6-luna', deviceName: 'HomeServer', branch: 'copilot/settings-list', files: [{ path: 'apps/hub-web/components/settings/grouped-list.tsx', added: 1938, removed: 0 }], results: [{ kind: 'pr', url: 'https://github.com/ensemblework/ensemble/pull/268' }], startedAt: mockRuns[4].startedAt, finishedAt: mockRuns[4].endedAt },
  },
};

export const mockJobLogs: Record<string, LogChunk[]> = {
  'job-1': [
    { seqFrom: 1, seqTo: 4, at: ago(1.3), text: '$ git ls-files | wc -l\n1843\n$ cat README.md | head -40\n' },
    { seqFrom: 5, seqTo: 7, at: ago(0.6), text: 'Reading apps/hub-api/src/app.ts\nReading apps/hub-web/app/layout.tsx\nWriting SUMMARY.md\n' },
  ],
  'job-2': [{ seqFrom: 1, seqTo: 3, at: ago(84), text: '$ pnpm test --filter hub-web snap\n PASS  components/board/snap.test.ts (3 tests)\nOpened pull request #271\n' }],
  'job-3': [{ seqFrom: 1, seqTo: 2, at: ago(187), text: 'Starting Claude Code\nStopped by you.\n' }],
};

export const mockRoutines: RoutineList = {
  enabled: true,
  timezone: 'Asia/Kolkata',
  routines: [
    { id: 'brief', title: 'Morning brief', instruction: 'Summarise what’s due today on my boards, what my agents finished overnight, and anything that needs me.', when: 'Daily · 08:00 IST', timezone: 'Asia/Kolkata', status: 'active', nextRunAt: tomorrowAt(8, 0), lastRunAt: at(0, 8, 0), lastStatus: 'ok', lastSummary: '4 tasks due today. Codex opened #271 and checks passed. 2 pinned tasks still in To do.', conversationId: 'conv-brief', runCount: 41 },
    { id: 'rt-2', title: 'Friday board tidy', instruction: 'Move finished cards to Done and tell me what moved.', when: 'Weekly · Fri 17:00', timezone: 'Asia/Kolkata', status: 'active', nextRunAt: ahead(60 * 24 * 6), lastRunAt: at(7, 17, 0), lastStatus: 'ok', lastSummary: 'Moved 6 cards to Done.', conversationId: 'conv-2', runCount: 12 },
    { id: 'rt-3', title: 'Plan my week', instruction: 'Pick my three priorities for the week and hand off what an agent can do.', when: 'Weekly · Mon 09:00', timezone: 'Asia/Kolkata', status: 'active', nextRunAt: nextWeekday(1), lastRunAt: at(4, 9, 0), lastStatus: 'ok', lastSummary: '3 priorities, 2 agent hand-offs.', conversationId: 'conv-3', runCount: 9 },
    { id: 'rt-4', title: 'Inbox digest', instruction: 'Summarise the mail that needs an answer.', when: 'Daily · 18:00 IST', timezone: 'Asia/Kolkata', status: 'paused', nextRunAt: null, lastRunAt: at(6, 18, 0), lastStatus: 'ok', lastSummary: '5 threads need an answer.', conversationId: null, runCount: 20 },
  ],
};

export const mockUsage: Usage = {
  computers: [{ id: 'dev-home', name: "Akash's-HomeServer" }],
  plans: [
    { agent: 'codex', label: 'Codex', plan: 'ChatGPT Pro', windows: [{ id: 'w1', label: '5-hour limit', usedPercent: 86, resetsAt: ahead(65), kind: 'session' }, { id: 'w2', label: 'Weekly limit', usedPercent: 41, resetsAt: nextWeekday(0), kind: 'weekly' }], note: null },
    { agent: 'claude', label: 'Claude Code', plan: 'Max', windows: [{ id: 'w3', label: '5-hour limit', usedPercent: 6, resetsAt: ahead(192), kind: 'session' }, { id: 'w4', label: 'Weekly limit', usedPercent: 2, resetsAt: nextWeekday(1), kind: 'weekly' }], note: null },
    {
      agent: 'cursor',
      label: 'Cursor',
      plan: 'pro',
      windows: [
        { id: 'total', label: 'Monthly limit', usedPercent: 62, resetsAt: '2027-01-01T00:00:00.000Z', kind: 'monthly' },
        { id: 'auto', label: 'Monthly · Cursor models', usedPercent: 48, resetsAt: '2027-01-01T00:00:00.000Z', kind: 'monthly' },
        { id: 'api', label: 'Monthly · Other models', usedPercent: 0.4, resetsAt: '2027-01-01T00:00:00.000Z', kind: 'monthly' },
      ],
      note: null,
    },
    { agent: 'copilot', label: 'Copilot', plan: 'pro', windows: [{ id: 'premium_interactions', label: 'Monthly premium requests', usedPercent: 34, resetsAt: '2027-01-01T00:00:00.000Z', kind: 'monthly', used: 102, limit: 300, unit: 'premium requests' }], note: null },
    { agent: 'codex', label: 'Codex (API key)', plan: null, windows: [], note: 'Codex runs on an API key or its own model provider here: no plan limits.' },
    { agent: 'gemini', label: 'Gemini CLI', plan: null, windows: [], note: 'Plan usage not reported', usagePage: 'https://aistudio.google.com/usage' },
  ],
};

export const mockCredits: MetricsDay[] = [40, 58, 34, 66, 48, 82, 52].map((credits, index) => {
  const date = new Date(now);
  date.setDate(date.getDate() - (6 - index));
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return { day, credits, estimatedUsd: null };
});

export const mockRecap: Recap = {
  label: '30 Nov – 6 Dec',
  start: '2026-11-30',
  end: '2026-12-06',
  narrative: 'A mobile-polish week. Agents shipped 11 PRs, mostly board and settings fixes, and you cleared 23 tasks.',
  markdown: '# Week 49\n\nA mobile-polish week. Agents shipped 11 PRs, mostly board and settings fixes, and you cleared 23 tasks.\n',
  done: [
    { title: 'Board columns swipe', detail: 'Codex' },
    { title: 'Settings grouped list', detail: 'Copilot' },
    { title: 'Label colours', detail: 'Cursor' },
  ],
  stats: { completed: 23, completedByAgents: 11, agentRuns: 14, agentSucceeded: 12 },
  ahead: { dueNextWeek: [{ title: 'Finish iPhone Agents tab spec' }, { title: 'Peek tap feedback' }] },
};

export const mockFiles: FileRecord[] = [
  { id: 'f-1', filename: 'Q4-roadmap.pdf', mediaType: 'application/pdf', byteSize: 2_516_582, format: 'pdf', kind: 'pdf', textStatus: 'ready', source: { app: 'drive', label: 'Google Drive' }, createdAt: ago(120) },
  { id: 'f-2', filename: 'Investor-update.pptx', mediaType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', byteSize: 8_493_465, format: 'pptx', kind: 'slides', textStatus: 'ready', source: null, createdAt: at(1, 11, 0) },
  { id: 'f-3', filename: 'agent-usage-nov.csv', mediaType: 'text/csv', byteSize: 49_152, format: 'csv', kind: 'sheet', textStatus: 'ready', source: null, createdAt: at(6, 10, 0) },
  { id: 'f-4', filename: 'SUMMARY.md', mediaType: 'text/markdown', byteSize: 2_253, format: 'md', kind: 'text', textStatus: 'ready', source: null, createdAt: ago(30) },
  { id: 'f-5', filename: 'snap_test.py', mediaType: 'text/x-python', byteSize: 1_434, format: 'py', kind: 'code', textStatus: 'ready', source: null, createdAt: ago(80) },
  { id: 'f-6', filename: 'board-columns.patch', mediaType: 'text/x-diff', byteSize: 12_288, format: 'patch', kind: 'code', textStatus: 'ready', source: null, createdAt: ago(84) },
];

export const mockFileTexts: Record<string, string> = {
  'f-4': [
    '# Summary: Ensemble repo',
    '',
    'Ensemble is an AI notes app and workspace. Agents run on a paired computer and the hub never holds provider logins.',
    '',
    '## Surfaces',
    '',
    '- Hub web app at `apps/web`',
    '- Desktop app and CLI',
    '- Editor bridge for your IDE',
    '',
    '## Agents tab',
    '',
    'Threads stream a turn, ask for permission, and end in a review you accept or reject.',
    '',
    '```sh',
    'pnpm install',
    'pnpm --filter web dev',
    '```',
    '',
    '## Open questions',
    '',
    '- Which branch do cloud runs target?',
    '- Should Needs me count reminders?',
    '',
  ].join('\n'),
  'f-5': [
    'import pytest',
    'from board import snap_index',
    '',
    'def test_snap_one_column():',
    '    cols = ["todo", "doing", "done"]',
    '    assert snap_index(x=120, w=325) == 0',
    '    assert snap_index(x=330, w=325) == 1',
    '',
    'def test_clamps_at_last():',
    '    assert snap_index(x=9999, w=325, n=4) == 3',
    '',
    'def test_empty_column():',
    '    assert snap_index(x=0, w=325, n=0) == 0',
    '',
  ].join('\n'),
  'f-6': [
    'diff --git a/components/board/snap.ts b/components/board/snap.ts',
    '--- a/components/board/snap.ts',
    '+++ b/components/board/snap.ts',
    '@@ -1,4 +1,9 @@',
    '-export const snap = (x: number) => x;',
    '+export function snapIndex(x: number, width: number, count = Infinity) {',
    '+  if (count <= 0) return 0;',
    '+  const index = Math.round(x / width);',
    '+  return Math.min(Math.max(index, 0), count - 1);',
    '+}',
    '',
  ].join('\n'),
};
