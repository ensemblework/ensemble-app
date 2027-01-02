import type { Decision } from '@/api/hub/decisions';
import { followUpSettings, pendingTurn, turnBody, withChanges, withoutAsk, type ThreadDetail, type ThreadSummary, type TurnFile } from '@/api/hub/threads';

import {
  askCommand,
  askedText,
  askView,
  binWords,
  chatItems,
  checksLine,
  durationWords,
  folderName,
  homeGroups,
  imagesCaption,
  pullRequestUrl,
  rowStatus,
  rowSubtitle,
  runSegments,
  runTrace,
  separateGluedMessages,
  turnArtifacts,
  workedMs,
} from './thread-model';

const place = { deviceId: 'dev', deviceName: 'Home', folder: '~/code/ensemble' };

function thread(id: string, title: string, status: string, updatedAt: string, lastId = `j-${id}`): ThreadSummary {
  return { id, title, updatedAt, turns: 1, last: { id: lastId, status, engine: 'codex', model: null }, place };
}

function decision(fields: Partial<Decision> & Pick<Decision, 'id' | 'title' | 'event'>): Decision {
  return { source: 'codex', toolName: null, detail: null, cwd: null, canAnswer: true, status: 'pending', requestedAt: '2026-12-04T09:00:00.000Z', expiresAt: '2026-12-05T09:00:00.000Z', ...fields };
}

describe('homeGroups', () => {
  const threads = [
    thread('a', 'Summarise repo', 'running', '2026-12-04T09:40:00.000Z'),
    thread('b', 'Test reply working', 'waiting_approval', '2026-12-04T09:30:00.000Z'),
    thread('c', 'Peek tap feedback', 'succeeded', '2026-12-04T09:35:00.000Z'),
    thread('d', 'Older one', 'failed', '2026-12-01T09:00:00.000Z'),
    { ...thread('e', 'A role thread', 'running', '2026-12-04T09:41:00.000Z'), parentId: 'a' },
  ];

  it('groups needs you, pinned in pin order, and the rest newest first', () => {
    const decisions = [
      decision({ id: 'd1', title: 'Test reply working wants to run a command', event: 'permission' }),
      decision({ id: 'd2', title: 'Run `pnpm test`', event: 'permission', toolName: 'Bash', sessionId: 'j-c' }),
      decision({ id: 'd3', title: 'Which branch?', event: 'question' }),
      decision({ id: 'd4', title: 'Not for you', event: 'permission', canAnswer: false }),
    ];
    const groups = homeGroups(threads, decisions, ['d-missing', 'a']);
    expect(groups.needsYou.map((item) => [item.title, item.subtitle, item.action])).toEqual([
      ['Test reply working', 'Wants to run a command', 'Allow'],
      ['Peek tap feedback', 'Wants to run a command', 'Allow'],
      ['Question', 'Which branch?', 'Reply'],
    ]);
    expect(groups.pinned.map((row) => [row.thread.id, row.children.map((child) => child.id)])).toEqual([['a', ['e']]]);
    // b and c wait on the person; e is the thread a's agent started.
    expect(groups.groups.flatMap((group) => group.nodes.map((row) => row.thread.id))).toEqual(['d']);
  });

  it('filters every group by the search text', () => {
    const groups = homeGroups(threads, [decision({ id: 'd1', title: 'Test reply working wants to run a command', event: 'permission' })], ['a'], 'peek');
    expect(groups.needsYou).toEqual([]);
    expect(groups.pinned).toEqual([]);
    expect(groups.groups.flatMap((group) => group.nodes.map((row) => row.thread.id))).toEqual(['c']);
  });

  it('groups by project, then folder, then no folder, the latest work first', () => {
    const list = [
      { ...thread('p1', 'In a project', 'succeeded', '2026-12-04T08:00:00.000Z'), project: { id: 'p', name: 'Phone app' } },
      { ...thread('f1', 'Trellis one', 'succeeded', '2026-12-04T09:00:00.000Z'), place: { ...place, folder: '~/code/trellis' } },
      thread('f2', 'Ensemble one', 'succeeded', '2026-12-04T07:00:00.000Z'),
      thread('f3', 'Ensemble two', 'succeeded', '2026-12-04T09:30:00.000Z'),
      { ...thread('n1', 'Nowhere', 'succeeded', '2026-12-04T10:00:00.000Z'), place: { ...place, folder: null } },
    ];
    const groups = homeGroups(list, [], []).groups;
    expect(groups.map((group) => [group.title, group.nodes.map((row) => row.thread.id)])).toEqual([
      ['Phone app', ['p1']],
      ['ensemble', ['f3', 'f2']],
      ['trellis', ['f1']],
      ['No folder', ['n1']],
    ]);
  });

  it('keeps working or unread threads', () => {
    expect(homeGroups(threads, [], [], '', { filter: 'working' }).groups.flatMap((group) => group.nodes.map((row) => row.thread.id))).toEqual(['a', 'b']);
    expect(homeGroups(threads, [], [], '', { filter: 'unread', unread: (row) => row.id === 'c' }).groups.flatMap((group) => group.nodes.map((row) => row.thread.id))).toEqual(['c']);
  });
});

describe('binWords', () => {
  it('says when it was deleted and when it goes', () => {
    const now = Date.parse('2026-12-05T12:00:00.000Z');
    expect(binWords({ deletedAt: '2026-12-03T12:00:00.000Z', purgeAt: '2026-12-10T12:00:00.000Z' }, now)).toBe('Deleted 2 days ago · 5 days left');
    expect(binWords({ deletedAt: '2026-12-05T11:00:00.000Z', purgeAt: null }, now)).toBe('Deleted today');
  });
});

describe('row words', () => {
  it('maps statuses to dots and words', () => {
    expect(rowStatus('running')).toBe('working');
    expect(rowStatus('waiting_approval')).toBe('needs-you');
    expect(rowStatus('succeeded')).toBe('done');
    expect(rowStatus('failed')).toBeUndefined();
    expect(rowSubtitle(thread('x', 'X', 'cancelled', ''))).toBe('ensemble · Stopped');
    expect(rowSubtitle(thread('x', 'X', 'succeeded', ''), false)).toBe('Done');
    expect(folderName(null)).toBe('Workspace');
    expect(folderName('/home/me/code/app/')).toBe('app');
  });
});

describe('runSegments', () => {
  const run = {
    steps: [
      { id: 's1', index: 0, title: 'Thinking', status: 'done', reasoning: 'Plan it.', startedAt: '2026-12-04T09:00:00.000Z', endedAt: '2026-12-04T09:00:04.200Z' },
      { id: 's2', index: 1, title: 'Message', status: 'done', output: 'Info: Remote index: queued x for indexingI’ll read the docs first.' },
      {
        id: 's3',
        index: 2,
        title: 'Tools',
        status: 'running',
        toolCalls: [
          { name: 'Read', args: '{"path":"a.md"}', ok: true },
          { name: 'Grep', args: '{"pattern":"Needs me"}', ok: true },
          { name: 'Bash', args: { command: 'pnpm test' }, ok: false },
          { name: 'Read', args: '{"file_path":"docs/16_CODE_TAB.md"}' },
        ],
      },
    ],
  };

  it('puts each run of thinking and tools between the messages, with the program’s lines as notes', () => {
    const segments = runSegments(run, true);
    expect(segments.map((segment) => segment.type)).toEqual(['trace', 'text', 'trace']);
    expect(segments[0]).toMatchObject({ type: 'trace', steps: [{ type: 'thought', text: 'Plan it.', ms: 4200 }, { type: 'note', text: 'Remote index: queued x for indexing' }] });
    expect(segments[1]).toMatchObject({ type: 'text', text: 'I’ll read the docs first.' });
    const tools = segments[2]!.type === 'trace' ? segments[2]!.steps : [];
    expect(tools.map((step) => (step.type === 'tool' ? step.state : step.type))).toEqual(['ok', 'ok', 'failed', 'running']);
  });

  it('has nothing running once the turn ended', () => {
    const segments = runSegments(run, false);
    const tools = segments[2]!.type === 'trace' ? segments[2]!.steps : [];
    expect(tools.some((step) => step.type === 'tool' && step.state === 'running')).toBe(false);
    expect(runSegments(null, false)).toEqual([]);
  });

  it('drops a result that repeats the last message', () => {
    const done = { steps: [{ id: 'm', index: 0, title: 'Message', status: 'done', output: 'All **done**.' }, { id: 'r', index: 1, title: 'Result', status: 'done', output: 'All done.' }] };
    expect(runSegments(done, false).filter((segment) => segment.type === 'text')).toHaveLength(1);
  });

  it('lists what was said on the way in the trace, but not what the answer says', () => {
    const steps = runTrace(run, 'Something else entirely.');
    expect(steps.some((step) => step.type === 'thought' && step.text === 'I’ll read the docs first.')).toBe(true);
    expect(runTrace(run, 'I’ll read the docs first. Then more.').some((step) => step.type === 'thought' && step.text === 'I’ll read the docs first.')).toBe(false);
  });
});

describe('turn text and results', () => {
  it('drops the mentions written for the agent', () => {
    expect(askedText('Fix it\n\n(Mentioned in Ensemble: @Plan [page] ensemble://page/1)')).toBe('Fix it');
    expect(askedText('Fix it\n\n(Attached from Ensemble: …)')).toBe('Fix it');
  });

  it('reads the pull request and the checks line', () => {
    const turn = { results: [{ kind: 'commit', sha: 'dca4b19aa' }, { kind: 'pr', url: 'https://github.com/o/r/pull/1' }], completion: { checks: { state: 'passed' } } };
    expect(pullRequestUrl(turn)).toBe('https://github.com/o/r/pull/1');
    expect(checksLine(turn)).toBe('CI success on dca4b19');
    expect(checksLine({ results: [], completion: null })).toBeNull();
    expect(pullRequestUrl({ results: ['junk'], completion: { pr: { url: 'https://x/pr/2' } } })).toBe('https://x/pr/2');
  });
});

describe('turnArtifacts', () => {
  const file = (path: string, fields: Partial<TurnFile> = {}): TurnFile => ({ path, status: 'added', added: 10, removed: 0, binary: false, stored: true, ...fields });

  it('keeps files outside the changes, images apart', () => {
    const { chips, images } = turnArtifacts(
      [{ path: 'src/a.ts' }],
      [file('src/a.ts'), file('notes/SUMMARY.md'), file('out/report.csv'), file('out/deck.pdf', { binary: true, stored: false }), file('shots/one.png', { binary: true }), file('gone.md', { status: 'deleted' })],
    );
    expect(chips.map((chip) => [chip.name, chip.open, chip.kind])).toEqual([
      ['SUMMARY.md', 'view', 'file'],
      ['report.csv', 'share', 'file'],
      ['deck.pdf', 'none', 'pdf'],
    ]);
    expect(chips[0].meta).toBe('MD · 10 lines');
    expect(chips[2].meta).toBe('PDF · on the computer');
    expect(images.map((image) => image.path)).toEqual(['shots/one.png']);
    expect(imagesCaption(images)).toBe('Shots');
    expect(imagesCaption([file('a/x.png'), file('b/y.png')])).toBe('Images');
  });
});

describe('asks', () => {
  it('reads the command and the options', () => {
    const base = { id: 'a', source: 'codex', toolName: 'Shell', cwd: '~/code', canAnswer: true };
    expect(askCommand({ title: 'Run `ls -la`' })).toBe('ls -la');
    expect(askCommand({ title: 'Use Edit', detail: { input: { command: 'make' } } })).toBe('make');
    expect(askView({ ...base, event: 'permission', title: 'Run `pnpm i`' })).toMatchObject({ kind: 'permission', command: 'pnpm i', cwd: '~/code' });
    expect(askView({ ...base, event: 'question', title: 'Which branch?', detail: { options: ['main', 3, 'dev'] } })).toMatchObject({ kind: 'question', options: ['main', 'dev'] });
    expect(askView({ ...base, event: 'permission', title: 'Run `git push`', detail: { confirm: true, deviceId: 'dev' } })).toMatchObject({ confirm: true, approveOn: null });
    expect(askView({ ...base, event: 'permission', title: 'Run `git push`', detail: { tier: 'run_branch_push', deviceId: 'dev', deviceName: 'Home' } })).toMatchObject({ approveOn: 'Home' });
    expect(askView({ ...base, event: 'permission', title: 'Run `rm`', detail: { tier: 'high_risk' } })).toMatchObject({ approveOn: null });
  });

  it('leaves a node’s own computer question out of Agents home', () => {
    const computer = { id: 'nq', source: 'ensemble', event: 'question', toolName: 'Computer tools', title: '@notes wants to run commands', canAnswer: true } as unknown as Decision;
    const command = { id: 'c1', source: 'claude', event: 'permission', toolName: 'Bash', title: 'Run `ls`', canAnswer: true } as unknown as Decision;
    expect(homeGroups([], [computer, command], []).needsYou.map((item) => item.decision.id)).toEqual(['c1']);
  });

  it('offers a typed answer only where the server takes one', () => {
    const base = { id: 'a', source: 'ensemble', toolName: 'AskUserQuestion', cwd: '~/code', canAnswer: true, event: 'question', title: 'Which branch?' };
    expect(askView({ ...base, detail: { options: ['main'] } })).toMatchObject({ typed: false });
    expect(askView({ ...base, detail: { options: ['main'], allowCustom: true } })).toMatchObject({ typed: true });
    expect(askView({ ...base, detail: { options: [] } })).toMatchObject({ typed: true });
    // A paired computer's question takes typed words only when it asks for them (with no options: Continue or Skip).
    expect(askView({ ...base, detail: { options: [], deviceId: 'dev' } })).toMatchObject({ typed: false });
    expect(askView({ ...base, detail: { options: [], deviceId: 'dev', allowCustom: true } })).toMatchObject({ typed: true });
  });

  it('an answered ask leaves the thread, and the agent shows working again', () => {
    const turn = { id: 'j1', status: 'waiting_approval', progress: 'Waiting for approval', instructions: 'Go', summary: null, error: null, provider: 'codex', model: null, deviceId: 'dev', files: [], results: [], createdAt: '', startedAt: null, finishedAt: null };
    const ask = { id: 'q', source: 'codex', event: 'permission', toolName: 'Shell', title: 'Run `ls`', cwd: '~', canAnswer: true };
    const detail = { thread: { id: 't', title: 'T', place: { deviceId: 'dev', folder: null } }, turns: [turn], asks: [ask] } as unknown as ThreadDetail;
    const after = withoutAsk(detail, 'q');
    expect(after.asks).toEqual([]);
    expect(after.turns[0]).toMatchObject({ status: 'running', progress: null });
    // Another ask still waits: the turn still waits too.
    const two = withoutAsk({ ...detail, asks: [ask, { ...ask, id: 'q2' }] } as ThreadDetail, 'q');
    expect(two.turns[0]!.status).toBe('waiting_approval');
    // Not this thread's ask: nothing changes.
    expect(withoutAsk(detail, 'other')).toBe(detail);
  });
});

describe('chatItems', () => {
  const base = { summary: null, progress: null, error: null, provider: 'codex', model: null, deviceId: 'dev', files: [], results: [], createdAt: '', startedAt: null, finishedAt: null };
  const finished = { ...base, id: 'j1', status: 'succeeded', instructions: 'Make columns snap', summary: 'Done.', files: [{ path: 'a.ts', added: 3, removed: 1 }], deviceReviewId: 'rev', results: [{ kind: 'commit', sha: 'abc1234' }], completion: { checks: { state: 'passed' } } };
  const live = { ...base, id: 'j2', status: 'running', instructions: 'Now screenshot it\n\n(Mentioned in Ensemble: @x [page] ensemble://page/1)', runId: 'r2' };
  const ask = { id: 'q', source: 'codex', event: 'permission', toolName: 'Shell', title: 'Run `ls`', cwd: '~', canAnswer: true };

  it('lays out turns, changes, the live turn and asks', () => {
    const run = { steps: [{ id: 't', index: 0, title: 'Tools', status: 'done', toolCalls: [{ name: 'Read', args: '{"path":"a.ts"}', ok: true }] }, { id: 's', index: 1, title: 'Message', status: 'running', output: 'Taking it' }] };
    const items = chatItems({ turns: [finished, live], asks: [ask, { ...ask, id: 'other', canAnswer: false }] }, run, [{ path: 'a.ts', status: 'modified', added: 3, removed: 1, stored: true }, { path: 'notes/N.md', status: 'added', added: 4, removed: 0, stored: true }]);
    expect(items.map((item) => item.type)).toEqual(['me', 'reply', 'artifacts', 'changes', 'ci', 'me', 'trace', 'reply', 'ask']);
    expect(items[3]).toMatchObject({ added: 3, removed: 1, prUrl: null });
    expect(items[5]).toMatchObject({ text: 'Now screenshot it' });
    expect(items[6]).toMatchObject({ label: { text: 'Read a file', running: false } });
    expect(items[7]).toMatchObject({ text: 'Taking it', streaming: true, last: false });
  });

  it('shows what is running while the agent is in its tools', () => {
    const run = { steps: [{ id: 't', index: 0, title: 'Tools', status: 'running', toolCalls: [{ name: 'Read', args: '{"path":"docs/b.md"}' }] }] };
    const items = chatItems({ turns: [live], asks: [] }, run, undefined);
    expect(items.map((item) => item.type)).toEqual(['me', 'trace']);
    expect(items[1]).toMatchObject({ label: { text: 'Reading b.md', running: true } });
  });

  it('says how a turn ended when it did not finish', () => {
    const failed = { ...base, id: 'j3', status: 'failed', instructions: 'Go', error: 'No network' };
    const queued = { ...base, id: 'local-1', status: 'queued', instructions: 'Next' };
    const items = chatItems({ turns: [failed, queued], asks: [] }, null, undefined);
    expect(items.map((item) => [item.type, 'text' in item ? item.text : ''])).toEqual([
      ['me', 'Go'],
      ['note', 'Failed: No network'],
      ['me', 'Next'],
      ['note', 'Waiting to start'],
    ]);
    expect(items[2]).toMatchObject({ pending: true });
  });
});

describe('follow-up turns', () => {
  it('runs the next message as the last real turn did', () => {
    const detail = {
      thread: { id: 't', title: 'T', place: { deviceId: 'dev', deviceName: null, folder: '/code/app' } },
      turns: [
        { id: 'j1', status: 'succeeded', instructions: 'a', summary: null, progress: null, error: null, provider: 'claude-code', model: 'default', deviceId: 'dev', unattended: false, accessMode: 'auto', files: [], results: [], createdAt: '', startedAt: null, finishedAt: null },
        pendingTurn('b', null),
      ],
      asks: [],
    };
    expect(followUpSettings(detail)).toEqual({ engine: 'claude-code', model: null, effort: null, context: null, deviceId: 'dev', folder: '/code/app', mode: 'review', toolsOff: null, threadSkills: null, team: null });
    expect(turnBody({ engine: 'codex', model: 'gpt', deviceId: 'dev', folder: null, mode: 'ask' }, 'hi')).toEqual({ kind: 'code', engine: 'codex', model: 'gpt', instructions: 'hi', deviceId: 'dev', chat: true, surface: 'code', branchMode: 'as-is', markDone: false, mode: 'ask' });
  });
});

describe('follow-up turns with a team', () => {
  const turn = { id: 'j1', status: 'succeeded', instructions: 'a', summary: null, progress: null, error: null, provider: 'codex', model: 'gpt-5.5', reasoningEffort: 'high', contextTier: 'long_context', deviceId: 'dev', unattended: false, accessMode: 'ask', files: [], results: [], createdAt: '', startedAt: null, finishedAt: null };
  const place = { deviceId: 'dev', deviceName: null, folder: '/code/app' };

  it('carries the thread’s team, tools off, thinking and context on to the next message', () => {
    const detail: ThreadDetail = { thread: { id: 't', title: 'T', place, team: { on: true, roleIds: ['r1', 'r2'] }, toolsOff: ['gmail'] }, turns: [turn], asks: [] };
    const settings = followUpSettings(detail)!;
    expect(settings).toMatchObject({ engine: 'codex', model: 'gpt-5.5', effort: 'high', context: 'long_context', mode: 'ask', team: { on: true, roleIds: ['r1', 'r2'] }, toolsOff: ['gmail'] });
    expect(turnBody(settings, 'go on')).toMatchObject({ engine: 'codex', model: 'gpt-5.5', reasoningEffort: 'high', team: { on: true, roleIds: ['r1', 'r2'] }, toolsOff: ['gmail'] });
  });

  it('carries the thread’s skills choice on, and sends none for Ensemble’s picks', () => {
    const detail: ThreadDetail = { thread: { id: 't', title: 'T', place, skills: { off: ['diagrams'], add: ['sk-review'] } }, turns: [turn], asks: [] };
    const settings = followUpSettings(detail)!;
    expect(turnBody(settings, 'go on')).toMatchObject({ threadSkills: { off: ['diagrams'], add: ['sk-review'] } });
    expect(turnBody(withChanges(settings, { threadSkills: null }), 'x')).not.toHaveProperty('threadSkills');
    expect(turnBody(followUpSettings({ ...detail, thread: { ...detail.thread, skills: null } })!, 'x')).not.toHaveProperty('threadSkills');
  });

  it('sends a team that is off, so the thread keeps it off', () => {
    const detail: ThreadDetail = { thread: { id: 't', title: 'T', place, team: { on: false, roleIds: ['r1'] } }, turns: [turn], asks: [] };
    expect(turnBody(followUpSettings(detail)!, 'x')).toMatchObject({ team: { on: false, roleIds: ['r1'] } });
  });

  it('gives a role’s own thread no team of its own', () => {
    const detail: ThreadDetail = { thread: { id: 't', title: 'T', place, team: { on: true, roleIds: ['r1'] }, parent: { id: 'lead', title: 'Lead' }, role: { id: 'r1', name: 'Builder' } }, turns: [turn], asks: [] };
    expect(followUpSettings(detail)!.team).toBeNull();
    expect(turnBody(followUpSettings(detail)!, 'x')).not.toHaveProperty('team');
  });

  it('puts the changes made in the composer over the last turn’s settings', () => {
    const base = followUpSettings({ thread: { id: 't', title: 'T', place }, turns: [turn], asks: [] })!;
    const next = withChanges(base, { mode: 'unattended', team: { on: true, roleIds: ['r3'] }, effort: undefined });
    expect(next).toMatchObject({ engine: 'codex', effort: 'high', mode: 'unattended', team: { on: true, roleIds: ['r3'] } });
    expect(withChanges(base, null)).toBe(base);
  });

  it('answers a role’s ask in the lead’s thread: it leaves, and the role works on', () => {
    const ask = { id: 'a1', source: 'ensemble', event: 'question', toolName: null, title: 'Which branch?', cwd: null, canAnswer: true, role: { id: 'r1', name: 'Builder' }, thread: { id: 'c1', title: 'Build' } };
    const child = { id: 'c1', title: 'Build', role: { id: 'r1', name: 'Builder' }, state: 'needs_you', needsYou: true, question: 'Which branch?', round: 1 };
    const detail: ThreadDetail = { thread: { id: 't', title: 'T', place }, turns: [turn], asks: [], teamAsks: [ask], children: [child] };
    const after = withoutAsk(detail, 'a1');
    expect(after.teamAsks).toEqual([]);
    expect(after.children![0]).toMatchObject({ state: 'running', needsYou: false });
  });

  it('shows a role’s ask among the thread’s, named by its role, and a wake as a note', () => {
    const ask = { id: 'a1', source: 'ensemble', event: 'question', toolName: null, title: 'Which branch?', cwd: null, canAnswer: true, detail: { question: 'Which branch?' }, role: { id: 'r1', name: 'Reviewer' }, thread: { id: 'c1', title: 'Review' } };
    const items = chatItems({ turns: [{ ...turn, wake: true }], asks: [], teamAsks: [ask] }, null, undefined);
    expect(items[0]).toMatchObject({ type: 'note' });
    expect(items.at(-1)).toMatchObject({ type: 'ask', by: 'Reviewer' });
  });
});

describe('needs you rows with origin', () => {
  it('finds the thread by the run’s task, and names the agent from origin', () => {
    const threads = [thread('thread-1', 'Test reply working', 'waiting_approval', '2026-12-04T09:30:00.000Z')];
    const decisions = [
      decision({ id: 'd1', source: 'ensemble', title: 'Run pnpm test --filter web', event: 'permission', detail: { command: 'pnpm test --filter web' }, origin: { agent: 'Claude Code', task: { id: 'thread-1', title: 'Test reply working' } } }),
      decision({ id: 'd2', source: 'ensemble', title: 'Which branch should I target?', event: 'question', origin: { agent: 'Codex', task: { id: 'thread-x', title: 'Agent’s own cloud' } } }),
    ];
    const groups = homeGroups(threads, decisions, []);
    expect(groups.needsYou.map((item) => [item.title, item.subtitle, item.engine, item.thread?.id ?? null])).toEqual([
      ['Test reply working', 'Wants to run a command', 'codex', 'thread-1'],
      ['Agent’s own cloud', 'Which branch should I target?', 'codex', null],
    ]);
    expect(groups.groups).toEqual([]);
  });
});

describe('separateGluedMessages', () => {
  it('starts a new paragraph where two messages were joined with no space', () => {
    const glued = 'I’ll map the structure and trace the main entry points and tests.I have the high-level map; I’m tracing the paths so it reflects how pieces communicate.Trellis is a pnpm monorepo.';
    expect(separateGluedMessages(glued)).toBe(
      'I’ll map the structure and trace the main entry points and tests.\n\nI have the high-level map; I’m tracing the paths so it reflects how pieces communicate.\n\nTrellis is a pnpm monorepo.',
    );
  });

  it('handles questions, closing quotes, bold and a list item before the join', () => {
    expect(separateGluedMessages('Is it ready?Next I run it.')).toBe('Is it ready?\n\nNext I run it.');
    expect(separateGluedMessages('It said “done.”Then it stopped.')).toBe('It said “done.”\n\nThen it stopped.');
    expect(separateGluedMessages('That is **fixed**.Now the tests.')).toBe('That is **fixed**.\n\nNow the tests.');
    expect(separateGluedMessages('Before summarising.**Trellis is an IDE.** It builds.')).toBe('Before summarising.\n\n**Trellis is an IDE.** It builds.');
    expect(separateGluedMessages('It is **all done.**Next I check it.')).toBe('It is **all done.**\n\nNext I check it.');
    expect(separateGluedMessages('queued it for indexingI’ll read the docs.')).toBe('queued it for indexing\n\nI’ll read the docs.');
    expect(separateGluedMessages('- last item.Now I check it')).toBe('- last item.\n\nNow I check it');
  });

  it('leaves names, abbreviations, numbers and sentences that already have a space alone', () => {
    for (const text of ['Use React.Component here.', 'See e.g.The docs.', 'Made in the U.S.A today.', 'Version 2.5 ships. Then 3.0.', 'It works. Then it stops.', 'Run it.', 'Load com.example.MyClass first.', 'Mail john.Smith@x.com today.', 'Use styles.MyButton.']) {
      expect(separateGluedMessages(text)).toBe(text);
    }
  });

  it('never splits code, links, addresses or tables', () => {
    const text = [
      'Call `foo.Bar()` then [the page](https://example.com/a.B) or https://example.com/x.Y and ensemble://page/abc.Def.',
      '| one.Two | three |',
      'api.ts | fixed.Tests pass',
      'Read [see tests.I have](https://x.y) and ![shot.Png](https://x.y/a.png).',
      '```',
      'const done = x.Then;',
      'it("works.Now")',
      '```',
      '    indented.Code',
    ].join('\n');
    expect(separateGluedMessages(text)).toBe(text);
  });
});

describe('a finished turn', () => {
  it('says how long a turn took', () => {
    expect(durationWords(400)).toBe('1s');
    expect(durationWords(42_000)).toBe('42s');
    expect(durationWords(185_000)).toBe('3m 5s');
    expect(durationWords(180_000)).toBe('3m');
    expect(durationWords(3_840_000)).toBe('1h 4m');
    expect(workedMs({ startedAt: '2026-12-04T09:00:00.000Z', finishedAt: '2026-12-04T09:03:05.000Z' })).toBe(185_000);
    expect(workedMs({ startedAt: null, finishedAt: null })).toBeNull();
  });

  it('shows one "Worked for" row, then the answer without the program’s lines and with glued messages apart', () => {
    const turn = {
      id: 'j9',
      status: 'succeeded',
      instructions: 'Explain the repo',
      summary: 'Info: Remote index: queued ensemblework/trellis for indexingI’ll read the project docs before summarising.**Trellis is an IDE.** It builds as one app.',
      progress: null,
      error: null,
      provider: 'copilot-cli',
      model: null,
      runId: 'r9',
      deviceId: 'dev',
      files: [],
      results: [],
      toolCalls: 34,
      createdAt: '2026-12-04T09:00:00.000Z',
      startedAt: '2026-12-04T09:00:00.000Z',
      finishedAt: '2026-12-04T09:02:38.000Z',
    };
    const items = chatItems({ turns: [turn], asks: [] }, null, undefined);
    expect(items.map((item) => item.type)).toEqual(['me', 'trace', 'reply']);
    expect(items[1]).toMatchObject({ label: { text: 'Worked for 2m 38s' }, runId: 'r9', steps: null, notes: ['Remote index: queued ensemblework/trellis for indexing'], hint: '34 tool calls' });
    expect(items[2]).toMatchObject({ text: 'I’ll read the project docs before summarising.\n\n**Trellis is an IDE.** It builds as one app.', streaming: false, last: true });
  });
});
