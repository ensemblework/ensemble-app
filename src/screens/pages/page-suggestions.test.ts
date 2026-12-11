import type { MentionEntity } from '@/api/hub/pages-mentions';

import { dateMention, dateRows, insertRows, looksAutomated, matchQuality, mentionQuery, mentionRows, slashRows } from './page-suggestions';

const entities: MentionEntity[] = [
  { kind: 'people', id: 'p-alerts', label: 'alerts', detail: 'alerts@example.com' },
  { kind: 'people', id: 'p-mira', label: 'Mira Chen', detail: 'mira@example.com' },
  { kind: 'people', id: 'p-jo', label: 'Jonas Weber', detail: 'jonas@example.com' },
  { kind: 'page', id: 'pg-mirror', label: 'Mirror notes', detail: '' },
  { kind: 'task', id: 't-1', label: 'Ship the mirror', detail: 'in_progress' },
  { kind: 'project', id: 'pr-1', label: 'Phone app', detail: '' },
];

describe('the @ list', () => {
  it('lists the groups for a bare @, without diagrams or plots when the server lists none', () => {
    const rows = mentionRows('', entities);
    expect(rows.map((row) => row.title)).toEqual(['People', 'Projects', 'Repositories', 'Tasks / todos', 'Deliverables', 'Skills', 'Files', 'Pages', 'Meeting notes', 'Date & time']);
    expect(rows[0]!.choice).toEqual({ type: 'text', text: '@people:' });
  });

  it('scopes to one kind after its prefix', () => {
    expect(mentionQuery('people:mi')).toEqual({ kind: 'people', search: 'mi' });
    expect(mentionQuery('todo:')).toEqual({ kind: 'task', search: '' });
    expect(mentionQuery('nothing:x')).toBeNull();
    const rows = mentionRows('people:mi', entities);
    expect(rows.map((row) => row.title)).toEqual(['Mira Chen']);
    expect(rows[0]!.choice).toEqual({ type: 'mention', kind: 'people', id: 'p-mira', label: 'Mira Chen' });
  });

  it('searches every kind, best match first, people with real names before mail senders', () => {
    const rows = mentionRows('mir', entities);
    expect(rows.map((row) => row.title)).toEqual(['Mira Chen', 'Mirror notes', 'Ship the mirror']);
    expect(rows.map((row) => row.badge)).toEqual(['Person', 'Page', 'Task']);
    expect(mentionRows('people', entities)[0]!.title).toBe('People');
    expect(looksAutomated('alerts')).toBe(true);
    expect(looksAutomated('Mira Chen')).toBe(false);
  });

  it('shows a task with its status', () => {
    expect(mentionRows('task:ship', entities)[0]!.detail).toBe('In progress');
  });

  it('ranks matches as the web does', () => {
    expect(matchQuality('Mira Chen', 'mira chen')).toBe(0);
    expect(matchQuality('Mira Chen', 'mi')).toBe(1);
    expect(matchQuality('Mira Chen', 'chen')).toBe(2);
    expect(matchQuality('Mira Chen', 'hen')).toBe(3);
    expect(matchQuality('Mira Chen', 'zz')).toBeNull();
  });
});

describe('dates', () => {
  it('reads a typed date and offers the quick ones', () => {
    expect(dateMention('2026-12-24')).toEqual({ id: '2026-12-24', label: '24 Dec 2026' });
    expect(dateMention('2026-02-30')).toBeNull();
    const now = new Date(2026, 11, 5, 9, 0); // a Saturday
    const rows = dateRows('', now);
    expect(rows.map((row) => row.detail)).toEqual(['Today', 'Tomorrow', 'Next Monday', 'In a week']);
    expect(rows[2]!.choice).toEqual({ type: 'mention', kind: 'date', id: '2026-12-07', label: '7 Dec 2026' });
    expect(dateRows('2026-12-24', now)[0]!.detail).toBe('The date you typed');
    expect(dateRows('nope', now)[0]!.choice).toBeNull();
  });
});

describe('the / list', () => {
  it('matches commands and their aliases, the exact one first', () => {
    expect(slashRows('h2').map((row) => row.title)).toEqual(['Heading 2']);
    expect(slashRows('todo')[0]!.choice).toEqual({ type: 'block', block: 'taskList' });
    expect(slashRows('list').map((row) => row.title)[0]).toBe('Numbered list');
    expect(slashRows('usr/bin')).toEqual([]);
    expect(slashRows('page')[0]!.choice).toEqual({ type: 'newPage' });
    expect(slashRows('page', { pages: false })).toEqual([]);
  });

  it('offers every block in the + panel', () => {
    expect(insertRows().length).toBe(13);
  });

  it('offers Writing space only with drawings on, and Remove writing space first while the caret is in one (drawings off too)', () => {
    expect(slashRows('space')).toEqual([]);
    expect(slashRows('pencil', { spaces: true }).map((row) => [row.title, row.choice])).toEqual([['Writing space', { type: 'block', block: 'space' }]]);
    expect(insertRows({ spaces: true }).at(-1)!.title).toBe('Writing space');
    expect(insertRows({ spaces: true }).length).toBe(14);
    const inSpace = insertRows({ spaces: true, inSpace: true });
    expect([inSpace[0]!.title, inSpace[0]!.icon, inSpace[0]!.detail, inSpace[0]!.choice]).toEqual(['Remove writing space', 'collapseSpace', 'Undo brings it back, with its ink', { type: 'removeSpace' }]);
    expect(insertRows({ spaces: true, inSpace: true, spaceHasText: true })[0]!.detail).toBe('Its text stays as a line');
    // With drawings off a space already on the page can still be removed: nobody is trapped with one.
    const off = insertRows({ spaces: false, inSpace: true });
    expect([off[0]!.title, off.some((row) => row.title === 'Writing space')]).toEqual(['Remove writing space', false]);
  });
});
