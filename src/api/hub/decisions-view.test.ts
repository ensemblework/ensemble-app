import type { Decision } from './decisions';
import { cardIdOf, decisionView, folderName, inputFields, timeLeft, toolVerb } from './decisions-view';

function decision(partial: Partial<Decision> = {}): Decision {
  return {
    id: 'd1',
    source: 'claude',
    event: 'permission',
    toolName: 'Bash',
    title: 'Bash: pnpm test',
    detail: { command: 'pnpm test' },
    sessionId: 's1',
    cwd: '/home/me/code/ensemble',
    canAnswer: true,
    status: 'pending',
    requestedAt: '2026-12-04T18:00:00.000Z',
    expiresAt: '2026-12-05T17:00:00.000Z',
    origin: null,
    ...partial,
  };
}

test('tools read as plain verbs', () => {
  expect(toolVerb('Bash')).toBe('run a command');
  expect(toolVerb('git push')).toBe('push its changes');
  expect(toolVerb('program:brew')).toBe('run brew');
  expect(toolVerb('mcp__github__create_pull_request')).toBe('create pull request in GitHub');
  expect(toolVerb('WebFetch')).toBe('open a web page');
  expect(toolVerb('SomeTool')).toBe('use some tool');
  expect(toolVerb(null)).toBe('use a tool');
});

test('an editor request names the agent and its folder, and allows its session only when it says which', () => {
  const view = decisionView(decision());
  expect(view.kind).toBe('approval');
  expect(view.agent).toBe('claude-code');
  expect(view.agentName).toBe('Claude Code');
  expect(view.metaParts).toEqual(['Claude Code', 'ensemble']);
  expect(view.ask).toBe('Wants to run a command');
  expect(view.command).toBe('pnpm test');
  expect(view.sessionAllow).toBe(true);
  expect(view.allowScope).toBe('once');
  expect(decisionView(decision({ sessionId: null })).sessionAllow).toBe(false);
});

test("a run's request uses its thread as the title and links to it", () => {
  const view = decisionView(
    decision({ source: 'ensemble', origin: { agent: 'Codex', folder: 'web', computer: 'Home', task: { id: 't1', title: 'Fix the build' } } }),
  );
  expect(view.headline).toBe('Fix the build');
  expect(view.agent).toBe('codex');
  expect(view.metaParts).toEqual(['Codex', 'web']);
  expect(view.threadId).toBe('t1');
  const role = decisionView(decision({ source: 'ensemble', origin: { agent: 'Codex', task: { id: 'role', title: 'Reviewer' }, lead: { id: 'lead', title: 'Ship 1.4' } } }));
  expect(role.threadId).toBe('lead');
  expect(view.computer).toBe('Home');
});

test('a push is allowed once only, and a folder outside the run for the run', () => {
  const push = decisionView(decision({ source: 'ensemble', toolName: 'git push' }));
  expect(push.sessionAllow).toBe(false);
  expect(push.allowScope).toBe('once');
  const outside = decisionView(decision({ source: 'ensemble', toolName: 'outside' }));
  expect(outside.sessionAllow).toBe(false);
  expect(outside.allowScope).toBe('session');
  expect(outside.allowLabel).toBe('Allow for this run');
  expect(push.allowLabel).toBe('Allow');
});

test("a paired computer's request is once only, confirmed by Allow, or approved on the computer", () => {
  const device = decisionView(decision({ source: 'ensemble', detail: { deviceId: 'dev1', deviceName: 'Mac mini', confirm: true, command: 'rm -rf build' } }));
  expect(device.sessionAllow).toBe(false);
  expect(device.confirm).toBe(true);
  expect(device.onComputer).toBeNull();
  const risky = decisionView(decision({ source: 'ensemble', detail: { deviceId: 'dev1', deviceName: 'Mac mini', tier: 'high_risk' } }));
  expect(risky.onComputer).toBe('Approve this on Mac mini.');
});

test('a question offers its options and a typed reply unless it says not to', () => {
  const question = decisionView(decision({ event: 'question', title: 'Which branch?', detail: { options: ['main', 'release/1.4', 3] } }));
  expect(question.kind).toBe('reply');
  expect(question.ask).toBe('Which branch?');
  expect(question.options).toEqual(['main', 'release/1.4']);
  expect(question.typed).toBe(true);
  expect(question.yesNo).toBe(false);
  expect(question.command).toBeNull();
  expect(decisionView(decision({ event: 'question', detail: { options: ['a'], allowCustom: false } })).typed).toBe(false);
  // A computer's question takes a typed reply only when it allows one.
  expect(decisionView(decision({ source: 'ensemble', event: 'question', detail: { deviceId: 'd', options: ['a'] } })).typed).toBe(false);
  expect(decisionView(decision({ source: 'ensemble', event: 'question', detail: { deviceId: 'd', options: ['a'], allowCustom: true } })).typed).toBe(true);
  // Nothing to pick and nothing to type: Yes or No.
  expect(decisionView(decision({ source: 'ensemble', event: 'question', detail: { deviceId: 'd' } })).yesNo).toBe(true);
});

test('someone else answers a request the person cannot', () => {
  expect(decisionView(decision({ canAnswer: false })).observeOnly).toBe(true);
});

test('a request without a command shows its input as labelled lines', () => {
  expect(inputFields({ file_path: '/a/b.ts', replace_all: true, empty: '' })).toEqual([
    { label: 'File', value: '/a/b.ts' },
    { label: 'Replace all', value: 'Yes' },
  ]);
  expect(decisionView(decision({ toolName: 'Edit', detail: { input: { file_path: '/a/b.ts' } } })).fields).toEqual([{ label: 'File', value: '/a/b.ts' }]);
});

test('folder names and time left', () => {
  expect(folderName('/home/me/code/ensemble/')).toBe('ensemble');
  expect(folderName(null)).toBeNull();
  const now = new Date('2026-12-04T18:00:00.000Z');
  expect(timeLeft('2026-12-05T17:00:00.000Z', now)).toBe('23 h');
  expect(timeLeft('2026-12-04T18:40:00.000Z', now)).toBe('40 min');
  expect(timeLeft('2026-12-08T18:00:00.000Z', now)).toBe('4 d');
  expect(timeLeft('2026-12-04T17:00:00.000Z', now)).toBeNull();
});

describe('what a node asks', () => {
  const node = { slug: 'notes-app', name: 'notes-app', roomId: 'room-9', room: 'notes-app', url: 'https://node.example.com/r/room-9#m-card-7' };

  test('a computer question is a permission with its options, the node named, its chat opened in the app', () => {
    const view = decisionView(
      decision({
        source: 'ensemble',
        event: 'question',
        toolName: 'Computer tools',
        title: '@notes-app wants to use hub_github_repo from ensemble-hub_github_repo on Akash’s-HomeServer',
        detail: {
          options: ['Once', 'This mission', 'Always for this folder'],
          allowCustom: false,
          command: 'use: hub_github_repo',
          nodeTool: { capability: 'run', label: 'ensemble', scope: 'folder', deviceName: 'Akash’s-HomeServer' },
        },
        cwd: 'ensemble',
        sessionId: null,
        origin: { agent: null, folder: null, computer: 'Akash’s-HomeServer', node },
      }),
    );
    expect(view.kind).toBe('approval');
    expect(view.headline).toBe('notes-app');
    expect(view.ask).toBe('@notes-app wants to use hub_github_repo from ensemble-hub_github_repo on Akash’s-HomeServer');
    expect(view.metaParts).toEqual(['Akash’s-HomeServer']);
    expect(view.computerAsk).toEqual({
      choices: [
        { option: 'Always for this folder', label: 'Allow in this folder from now on' },
        { option: 'This mission', label: 'Only this mission' },
        { option: 'Once', label: 'Just once' },
      ],
      call: 'use: hub_github_repo',
    });
    expect(view.node).toEqual({ slug: 'notes-app', name: 'notes-app', roomId: 'room-9', room: 'notes-app', cardId: 'card-7' });
    // Not a reply: no options to pick as words, no typed answer, no "for this session".
    expect([view.options, view.typed, view.yesNo, view.sessionAllow, view.threadId]).toEqual([[], false, false, false, null]);
  });

  test('a run a node started names the node and opens its chat; other requests have no node', () => {
    const view = decisionView(decision({ source: 'ensemble', origin: { agent: 'GitHub Copilot', folder: 'ensemble', computer: 'Studio', node } }));
    expect(view.node?.cardId).toBe('card-7');
    expect(view.computerAsk).toBeNull();
    expect(view.agentName).toBe('GitHub Copilot');
    expect(decisionView(decision()).node).toBeNull();
  });

  test('the card a request opens', () => {
    expect(cardIdOf('https://node.example.com/r/room-9#m-card-7')).toBe('card-7');
    expect(cardIdOf('https://node.example.com/r/room-9')).toBeNull();
    expect(cardIdOf(null)).toBeNull();
  });
});
