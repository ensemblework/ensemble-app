import type { Decision } from '@/api/hub/decisions';
import { followUpSettings, pendingTurn, turnBody, type ThreadSummary, type TurnFile } from '@/api/hub/threads';

import {
  askCommand,
  askedText,
  askView,
  chatItems,
  checksLine,
  durationWords,
  folderName,
  homeGroups,
  imagesCaption,
  pullRequestUrl,
  rowStatus,
  rowSubtitle,
  separateGluedMessages,
  toolKind,
  turnArtifacts,
  turnSteps,
  workedLine,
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
    expect(groups.pinned.map((row) => row.id)).toEqual(['a']);
    // b and c wait on the person; e is a role's thread under a.
    expect(groups.active.map((row) => row.id)).toEqual(['d']);
  });

  it('filters every group by the search text', () => {
    const groups = homeGroups(threads, [decision({ id: 'd1', title: 'Test reply working wants to run a command', event: 'permission' })], ['a'], 'peek');
    expect(groups.needsYou).toEqual([]);
    expect(groups.pinned).toEqual([]);
    expect(groups.active.map((row) => row.id)).toEqual(['c']);
  });
});

describe('row words', () => {
  it('maps statuses to dots and words', () => {
    expect(rowStatus('running')).toBe('working');
    expect(rowStatus('waiting_approval')).toBe('needs-you');
    expect(rowStatus('succeeded')).toBe('done');
    expect(rowStatus('failed')).toBeUndefined();
    expect(rowSubtitle(thread('x', 'X', 'cancelled', ''))).toBe('ensemble · Stopped');
    expect(folderName(null)).toBe('Workspace');
    expect(folderName('/home/me/code/app/')).toBe('app');
  });
});

describe('turnSteps', () => {
  const run = {
    steps: [
      { id: 's1', index: 0, title: 'Thinking', status: 'done', reasoning: 'Plan it.', startedAt: '2026-12-04T09:00:00.000Z', endedAt: '2026-12-04T09:00:04.200Z' },
      {
        id: 's2',
        index: 1,
        title: 'Tools',
        status: 'running',
        toolCalls: [
          { name: 'Read', args: '{"path":"a.md"}', ok: true },
          { name: 'Grep', args: '{"pattern":"Needs me"}', ok: true },
          { name: 'Bash', args: { command: 'pnpm test' }, ok: false },
          { name: 'Read', args: '{"file_path":"docs/16_CODE_TAB.md"}' },
        ],
      },
      { id: 's3', index: 2, title: 'Message', status: 'running', output: 'Ensemble is' },
    ],
  };

  it('summarises thinking, finished calls and the call still running', () => {
    const steps = turnSteps(run, true);
    expect(steps.thought).toEqual({ seconds: 4, text: 'Plan it.' });
    expect(steps.count).toBe(3);
    expect(steps.detail).toBe('Read 2 files · Searched 1 · Ran 1 command');
    expect(steps.current).toBe('Reading docs/16_CODE_TAB.md');
    expect(steps.reply).toBe('Ensemble is');
    expect(steps.lines.map((line) => [line.text, line.ok])).toEqual([
      ['Read a.md', true],
      ['Searched Needs me', true],
      ['Ran pnpm test', false],
      ['Reading docs/16_CODE_TAB.md', null],
    ]);
  });

  it('has nothing running once the turn ended', () => {
    const steps = turnSteps(run, false);
    expect(steps.current).toBeNull();
    expect(steps.count).toBe(4);
    expect(turnSteps(null, false)).toMatchObject({ thought: null, count: 0, detail: '', reply: '' });
  });

  it('knows tool kinds across agents', () => {
    expect(toolKind('commandExecution')).toBe('command');
    expect(toolKind('str_replace_editor')).toBe('edit');
    expect(toolKind('mcp__fs__read_file')).toBe('read');
    expect(toolKind('WebSearch')).toBe('web');
    expect(toolKind('Glob')).toBe('search');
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
});

describe('chatItems', () => {
  const base = { summary: null, progress: null, error: null, provider: 'codex', model: null, deviceId: 'dev', files: [], results: [], createdAt: '', startedAt: null, finishedAt: null };
  const finished = { ...base, id: 'j1', status: 'succeeded', instructions: 'Make columns snap', summary: 'Done.', files: [{ path: 'a.ts', added: 3, removed: 1 }], deviceReviewId: 'rev', results: [{ kind: 'commit', sha: 'abc1234' }], completion: { checks: { state: 'passed' } } };
  const live = { ...base, id: 'j2', status: 'running', instructions: 'Now screenshot it\n\n(Mentioned in Ensemble: @x [page] ensemble://page/1)', runId: 'r2' };
  const ask = { id: 'q', source: 'codex', event: 'permission', toolName: 'Shell', title: 'Run `ls`', cwd: '~', canAnswer: true };

  it('lays out turns, changes, the live turn and asks', () => {
    const run = { steps: [{ id: 's', index: 0, title: 'Message', status: 'running', output: 'Taking it' }] };
    const items = chatItems({ turns: [finished, live], asks: [ask, { ...ask, id: 'other', canAnswer: false }] }, run, [{ path: 'a.ts', status: 'modified', added: 3, removed: 1, stored: true }, { path: 'notes/N.md', status: 'added', added: 4, removed: 0, stored: true }]);
    expect(items.map((item) => item.type)).toEqual(['me', 'reply', 'artifacts', 'changes', 'ci', 'me', 'reply', 'ask']);
    expect(items[3]).toMatchObject({ count: 1, added: 3, removed: 1, prUrl: null });
    expect(items[5]).toMatchObject({ text: 'Now screenshot it' });
    expect(items[6]).toMatchObject({ text: 'Taking it', streaming: true });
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
    expect(followUpSettings(detail)).toEqual({ engine: 'claude-code', model: null, deviceId: 'dev', folder: '/code/app', mode: 'review' });
    expect(turnBody({ engine: 'codex', model: 'gpt', deviceId: 'dev', folder: null, mode: 'ask' }, 'hi')).toEqual({ kind: 'code', engine: 'codex', model: 'gpt', instructions: 'hi', deviceId: 'dev', chat: true, surface: 'code', branchMode: 'as-is', markDone: false, mode: 'ask' });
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
    expect(groups.active).toEqual([]);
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

describe('worked line', () => {
  it('says how long a turn took', () => {
    expect(durationWords(400)).toBe('1s');
    expect(durationWords(42_000)).toBe('42s');
    expect(durationWords(185_000)).toBe('3m 5s');
    expect(durationWords(180_000)).toBe('3m');
    expect(durationWords(3_840_000)).toBe('1h 4m');
  });

  it('joins the time and the tool calls', () => {
    expect(workedLine({ startedAt: '2026-12-04T09:00:00.000Z', finishedAt: '2026-12-04T09:03:05.000Z', toolCalls: 12 })).toBe('Worked for 3m 5s · 12 tool calls');
    expect(workedLine({ startedAt: '2026-12-04T09:00:00.000Z', finishedAt: '2026-12-04T09:00:09.000Z', toolCalls: 1 })).toBe('Worked for 9s · 1 tool call');
    expect(workedLine({ startedAt: null, finishedAt: null, toolCalls: 3 })).toBe('Worked · 3 tool calls');
    expect(workedLine({ startedAt: null, finishedAt: null, toolCalls: 0 })).toBeNull();
  });

  it('comes before a finished reply, which is split where messages were glued', () => {
    const turn = {
      id: 'j9',
      status: 'succeeded',
      instructions: 'Explain the repo',
      summary: 'I will read it.Here is the map.',
      progress: null,
      error: null,
      provider: 'copilot-cli',
      model: null,
      runId: 'r9',
      deviceId: 'dev',
      files: [],
      results: [],
      toolCalls: 4,
      createdAt: '2026-12-04T09:00:00.000Z',
      startedAt: '2026-12-04T09:00:00.000Z',
      finishedAt: '2026-12-04T09:01:00.000Z',
    };
    const items = chatItems({ turns: [turn], asks: [] }, null, undefined);
    expect(items.map((item) => item.type)).toEqual(['me', 'worked', 'reply']);
    expect(items[1]).toMatchObject({ text: 'Worked for 1m · 4 tool calls', runId: 'r9' });
    expect(items[2]).toMatchObject({ text: 'I will read it.\n\nHere is the map.', streaming: false });
  });
});
