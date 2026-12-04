import { agentOf, dueLabel, pageIcon, priorityLabel, pullRequestOf, shortDueLabel, statusLabel, tagTone } from './format';

test('status and priority read as on the web', () => {
  expect(statusLabel('in_progress')).toBe('In progress');
  expect(statusLabel('waiting_approval')).toBe('Waiting');
  expect(priorityLabel('p0')).toBe('High');
  expect(priorityLabel('p2')).toBe('Low');
});

test('card due dates are short', () => {
  const now = new Date(2026, 11, 4, 9);
  expect(shortDueLabel(new Date(2026, 11, 4, 18).toISOString(), now)).toBe('Today');
  expect(shortDueLabel(new Date(2026, 11, 5, 8).toISOString(), now)).toBe('Tomorrow');
  expect(shortDueLabel(new Date(2026, 11, 7, 8).toISOString(), now)).toBe('Mon');
  expect(shortDueLabel(new Date(2026, 11, 20, 8).toISOString(), now)).toBe('20 Dec');
  expect(dueLabel(new Date(2026, 11, 11, 8).toISOString())).toBe('Fri, 11 Dec');
});

test('label colours map to the three tag tones, never amber or orange', () => {
  expect(tagTone('purple')).toBe('purple');
  expect(tagTone('yellow')).toBe('green');
  expect(tagTone('orange')).toBe('green');
  expect(tagTone('gray')).toBe('blue');
});

test('agents and pull requests', () => {
  expect(agentOf('gpt-5-codex')).toEqual({ kind: 'codex', name: 'Codex' });
  expect(agentOf('claude-opus')).toEqual({ kind: 'claude-code', name: 'Claude Code' });
  expect(agentOf('mystery-model')).toBeNull();
  expect(pullRequestOf('https://github.com/ensemblework/ensemble-app/pull/271')).toBe('#271');
  expect(pullRequestOf('https://github.com/ensemblework/ensemble-app/issues/3')).toBeNull();
});

test('page icons are line icons only; an emoji from the API shows none', () => {
  expect(pageIcon({ icon: 'puzzle' })).toBe('puzzle');
  expect(pageIcon({ icon: '🧩' })).toBeNull();
  expect(pageIcon({})).toBeNull();
});
