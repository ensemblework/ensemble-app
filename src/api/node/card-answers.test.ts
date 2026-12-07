import {
  answerScope,
  cardDecisionId,
  computerAnswered,
  computerAskAction,
  computerAskKind,
  computerChoices,
  computerDecision,
  computerSettled,
  computerWhere,
  runDecisionAnswered,
  runDecisionBody,
  runDecisionSettled,
  runDecisionTitle,
  runDecisionView,
  withLocalAnswer,
} from './card-answers';

const NOW = new Date('2026-12-07T10:00:00.000Z');

describe('a computer’s question, in Ensemble Node’s words and order', () => {
  test('the node’s computer tools: the lasting answer first', () => {
    const data = { type: 'computer', scope: 'folder', label: 'ensemble', options: ['Once', 'This mission', 'Always for this folder'] };
    expect(computerAskKind(data)).toBe('folder');
    expect(computerChoices(data)).toEqual([
      { option: 'Always for this folder', label: 'Allow in this folder from now on' },
      { option: 'This mission', label: 'Only this mission' },
      { option: 'Once', label: 'Just once' },
    ]);
  });

  test('a website says the address', () => {
    expect(computerChoices({ scope: 'origin', label: 'walmart.com', options: ['Once', 'Always for this site'] }).map((row) => row.label)).toEqual(['Allow this address from now on', 'Just once']);
  });

  test('a question that names no options offers Once', () => {
    expect(computerChoices({ scope: 'folder' })).toEqual([{ option: 'Once', label: 'Just once' }]);
  });

  test('the agent’s own calls keep Ensemble’s answers, in its order', () => {
    const own = { own: { kind: 'write' }, label: 'notes', options: ['allow changes and commands', 'allow changes and commands for this run'] };
    expect(computerAskKind(own)).toBe('own_folder');
    expect(computerChoices(own)).toEqual([
      { option: 'allow changes and commands', label: 'Allow' },
      { option: 'allow changes and commands for this run', label: 'Allow for this run' },
    ]);
    // Without its kind, Ensemble's exact answers still say what it is.
    expect(computerAskKind({ options: ['allow once', 'allow for this run'] })).toBe('own_call');
    // An own call of a kind the card does not make clear keeps Ensemble's words whole.
    expect(computerChoices({ own: { kind: 'mystery' }, options: ['allow this tool'] })).toEqual([{ option: 'allow this tool', label: 'allow this tool' }]);
  });

  test('an app on a screen', () => {
    const app = { scope: 'app', label: 'Bitwarden', options: ['This mission'] };
    expect(computerAskKind(app)).toBe('app');
    expect(computerAskAction(app)).toBe('use Bitwarden on your screen');
    expect(computerAskAction({ ...app, screen: 'agent' })).toBe('use Bitwarden on its own screen');
  });

  test('what it asks to do, and where', () => {
    expect(computerAskAction({ capability: 'run', scope: 'folder', label: 'live-test' })).toBe('run commands in live-test');
    expect(computerAskAction({ capability: 'browse', scope: 'origin', label: 'walmart.com' })).toBe('browse walmart.com');
    expect(computerAskAction({ own: { kind: 'tool' }, label: 'write_file from desktop-commander' })).toBe('use write_file from desktop-commander');
    expect(computerWhere({ scope: 'folder', label: 'ensemble' })).toEqual({ icon: 'folder', name: 'Folder', label: 'ensemble' });
    expect(computerWhere({ scope: 'origin', label: 'walmart.com' })?.icon).toBe('globe');
    expect(computerWhere({ scope: 'folder' })).toBeNull();
  });

  test('an answer is Ensemble’s decision: the option as the reason, or a deny', () => {
    expect(computerDecision('This mission')).toEqual({ decision: 'allow', scope: 'once', reason: 'This mission' });
    expect(computerDecision(null)).toEqual({ decision: 'deny', scope: 'once' });
    expect(computerAnswered('Once', NOW)).toEqual({ status: 'allowed', answer: 'Once', answeredAt: NOW.toISOString() });
    expect(computerAnswered(null, NOW)).toEqual({ status: 'denied', answer: 'No', answeredAt: NOW.toISOString() });
    expect(cardDecisionId({ decisionId: 'd4' })).toBe('d4');
    expect(cardDecisionId({})).toBeNull();
  });

  test('once answered, its line', () => {
    const data = { capability: 'run', scope: 'folder', label: 'ensemble' };
    expect(computerSettled({ ...data, status: 'pending' })).toBeNull();
    expect(computerSettled({ ...data, status: 'allowed', answer: 'Once' })).toEqual({ before: 'Allowed', after: 'to run commands in ensemble · Once' });
    expect(computerSettled({ ...data, status: 'denied', answer: 'No' })).toEqual({ before: "Didn't allow", after: 'to run commands in ensemble' });
    expect(computerSettled({ ...data, status: 'expired' })).toEqual({ before: 'No answer in time:', after: 'asked to run commands in ensemble' });
    expect(answerScope('allow changes and commands for this run')).toBe('For this run');
    expect(computerSettled({ own: { kind: 'write' }, label: 'notes', status: 'allowed', answer: 'allow changes and commands' })?.after).toBe('to run commands in notes · From now on');
  });
});

describe('a run’s question', () => {
  test('a question with options, the recommended one, and a typed answer when it takes one', () => {
    expect(runDecisionView({ event: 'question', options: ['main', 'release/1.4', 'main'], recommended: 'main' })).toEqual({ kind: 'question', options: ['main', 'release/1.4'], recommended: 'main', custom: false, confirm: false });
    expect(runDecisionView({ event: 'question', options: [] })).toMatchObject({ kind: 'question', custom: true });
    expect(runDecisionView({ event: 'question', options: ['a'], allowCustom: true, recommended: 'b' })).toMatchObject({ custom: true, recommended: null });
  });

  test('a typed answer only where the server takes one', () => {
    // Options and no allowCustom: only the options.
    expect(runDecisionView({ event: 'question', options: ['a', 'b'] })).toMatchObject({ custom: false });
    // A paired computer's question with no options takes no typed words (Continue or Skip).
    expect(runDecisionView({ event: 'question', options: [], computer: 'Studio' })).toMatchObject({ custom: false });
    expect(runDecisionView({ event: 'question', options: [], computer: 'Studio', allowCustom: true })).toMatchObject({ custom: true });
  });

  test('a permission: Allow once, confirmed first when the card says so', () => {
    expect(runDecisionView({ event: 'permission', command: 'npm test' })).toEqual({ kind: 'permission', confirm: false });
    expect(runDecisionView({ event: 'permission', confirm: true })).toEqual({ kind: 'permission', confirm: true });
  });

  test('one only its computer approves', () => {
    expect(runDecisionView({ event: 'permission', computerOnly: true, computer: 'Studio' })).toEqual({ kind: 'on-computer', computer: 'Studio' });
  });

  test('what an answer sends', () => {
    expect(runDecisionBody({ allow: true })).toEqual({ decision: 'allow', scope: 'once' });
    expect(runDecisionBody({ allow: true, answer: ' SQLite ' })).toEqual({ decision: 'allow', scope: 'once', reason: 'SQLite' });
    expect(runDecisionBody({ allow: true, confirmed: true })).toEqual({ decision: 'allow', scope: 'once', confirmed: true });
    expect(runDecisionBody({ allow: false })).toEqual({ decision: 'deny', scope: 'once' });
    expect(runDecisionAnswered({ decision: 'allow', reason: 'SQLite' }, NOW)).toEqual({ status: 'answered', answer: 'SQLite', answeredAt: NOW.toISOString(), decision: 'allow', answeredBy: 'owner' });
  });

  test('its heading and its line once answered', () => {
    const run = { agent: 'GitHub Copilot', event: 'permission', command: 'python3 search.py' };
    expect(runDecisionTitle(run, 'swe-2')).toBe('GitHub Copilot wants to run a command');
    expect(runDecisionTitle({ event: 'question' }, 'swe-2')).toBe("@swe-2's run asks you");
    expect(runDecisionSettled({ ...run, status: 'pending' }, 'swe-2')).toBeNull();
    expect(runDecisionSettled({ ...run, status: 'answered', decision: 'allow' }, 'swe-2')).toBe('Allowed GitHub Copilot to run python3 search.py · Once');
    expect(runDecisionSettled({ ...run, status: 'answered', decision: 'deny' }, 'swe-2')).toBe("Didn't allow GitHub Copilot to run python3 search.py");
    expect(runDecisionSettled({ event: 'question', title: 'Which database?', status: 'answered', decision: 'allow', answer: 'SQLite' }, null)).toBe('Answered: “SQLite”');
    expect(runDecisionSettled({ event: 'question', title: 'Which database?', status: 'answered', decision: 'deny' }, null)).toBe('Skipped, the agent chose: Which database?');
    expect(runDecisionSettled({ ...run, status: 'answered', decision: 'allow', answeredBy: 'node' }, 'swe-2')).toBe('@swe-2 allowed GitHub Copilot to run python3 search.py · Once');
    expect(runDecisionSettled({ ...run, status: 'closed' }, null)).toBe('The run ended before an answer: GitHub Copilot asked to run python3 search.py');
  });
});

test('an answer given here shows until the card itself says otherwise', () => {
  const local = computerAnswered('Once', NOW);
  expect(withLocalAnswer({ status: 'pending', decisionId: 'd4' }, local)).toEqual({ status: 'allowed', decisionId: 'd4', answer: 'Once', answeredAt: NOW.toISOString() });
  // The server's own update wins.
  const server = { status: 'denied', answer: 'No' };
  expect(withLocalAnswer(server, local)).toBe(server);
  const pending = { status: 'pending' };
  expect(withLocalAnswer(pending, null)).toBe(pending);
});
