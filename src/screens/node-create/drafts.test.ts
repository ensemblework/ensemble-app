import type { CrewTemplate, NodeTemplate } from '@/api/node/nodes';

import { addRow, crewDraft, handleProblems, leadNodeId, nameProblems, pickLead, renameRow } from './crew-draft';
import { pickTemplate, renameDraft, startDraft } from './node-draft';

const template = (id: string, name: string, slug: string, role: string): NodeTemplate => ({
  id,
  name,
  slug,
  role,
  summary: '',
  avatar: { shape: 'compass', color: '#D7B56F', eyes: 'line' },
  charter: `${name} charter`,
});

const templates = [template('manager', 'Manager', 'manager', 'manager'), template('developer', 'Software developer', 'developer', 'developer'), template('tester', 'Tester', 'tester', 'tester')];
const softwareTeam: CrewTemplate = { id: 'software-team', title: 'Software team', nodes: ['manager', 'developer', 'tester'], lead: 'manager' };

describe('create node draft', () => {
  const existing = { names: ['Manager'], handles: ['manager'] };

  test('from a template: unique name, handle, role, look (shown as the picker shows it) and instructions', () => {
    const draft = startDraft(templates[0]!, existing);
    expect(draft).toMatchObject({ templateId: 'manager', name: 'Manager 2', slug: 'manager-2', role: 'manager', charter: 'Manager charter' });
    expect(draft.look).toEqual({ shape: 'compass', color: '#D7B56F', eyes: 'sleepy' });
  });

  test('from scratch: empty fields', () => {
    expect(startDraft(null, existing)).toMatchObject({ templateId: null, name: '', slug: '', role: '', charter: '' });
  });

  test('the handle follows the name until it is edited', () => {
    const draft = renameDraft(startDraft(null, existing), 'Scout', null, existing.handles);
    expect(draft.slug).toBe('scout');
    const edited = { ...draft, slug: 'eyes', edited: [...draft.edited, 'slug' as const] };
    expect(renameDraft(edited, 'Scout Two', null, existing.handles).slug).toBe('eyes');
  });

  test('picking another template keeps what was changed', () => {
    const first = renameDraft(startDraft(templates[1]!, existing), 'Builder', templates[1]!, existing.handles);
    const next = pickTemplate(first, templates[2]!, existing);
    expect(next).toMatchObject({ templateId: 'tester', name: 'Builder', slug: 'builder', role: 'tester', charter: 'Tester charter' });
  });
});

describe('create crew draft', () => {
  const existing = { names: ['Manager', 'SWE-1'], handles: ['manager', 'swe-1'] };

  test("a suggestion's rows never clash with my nodes, and its lead is marked", () => {
    const { rows, lead } = crewDraft(softwareTeam, templates, existing);
    expect(rows.map((row) => row.name)).toEqual(['Manager 2', 'Software developer', 'Tester']);
    expect(rows.map((row) => row.slug)).toEqual(['manager-2', 'developer', 'tester']);
    expect(lead).toBe(`new:${rows[0]!.key}`);
  });

  test('added rows are unique among themselves too', () => {
    const one = addRow([], undefined, existing);
    const two = addRow(one, undefined, existing);
    expect(two.map((row) => row.name)).toEqual(['New node', 'New node 2']);
    expect(new Set(two.map((row) => row.slug)).size).toBe(2);
  });

  test('renaming a row moves its handle unless it was edited', () => {
    const rows = addRow([], templates[2], existing);
    const renamed = renameRow(rows, rows[0]!.key, 'QA', existing.handles, templates);
    expect(renamed[0]!.slug).toBe('qa');
    const kept = renameRow([{ ...rows[0]!, slugEdited: true }], rows[0]!.key, 'QA', existing.handles, templates);
    expect(kept[0]!.slug).toBe('tester');
  });

  test('problems: no name, a taken name, two rows alike', () => {
    const rows = addRow(addRow([], undefined, existing), undefined, existing);
    const [a, b] = rows;
    const broken = [
      { ...a!, name: '' },
      { ...b!, name: 'swe-1', slug: 'swe-1' },
    ];
    expect(nameProblems(broken, existing.names)).toEqual({ [a!.key]: 'Give it a name.', [b!.key]: 'You already have a node called “swe-1”.' });
    expect(handleProblems(broken, existing.handles)[b!.key]).toMatch(/already @swe-1/);
    const twins = [
      { ...a!, name: 'Scout', slug: 'scout' },
      { ...b!, name: 'scout', slug: 'scout' },
    ];
    expect(Object.values(nameProblems(twins, existing.names))).toEqual(['Two new nodes are called “Scout”.', 'Two new nodes are called “scout”.']);
    expect(Object.values(handleProblems(twins, existing.handles))).toEqual(['Two new nodes are @scout.', 'Two new nodes are @scout.']);
  });

  test('rows already made are not checked again', () => {
    const [row] = addRow([], undefined, existing);
    expect(nameProblems([{ ...row!, name: 'Manager', createdId: 'n9' }], existing.names)).toEqual({});
  });

  test('the lead falls back when the picked one leaves', () => {
    const rows = addRow([], undefined, existing);
    expect(pickLead('node:n1', rows, ['n1'])).toBe('node:n1');
    expect(pickLead('node:n1', rows, [])).toBe(`new:${rows[0]!.key}`);
    expect(pickLead(null, [], ['n2'])).toBe('node:n2');
    expect(pickLead(null, [], [])).toBeNull();
  });

  test("the lead's node id once the new rows exist", () => {
    expect(leadNodeId('new:draft-1', new Map([['draft-1', 'n10']]))).toBe('n10');
    expect(leadNodeId('node:n3', new Map())).toBe('n3');
    expect(leadNodeId(null, new Map())).toBeUndefined();
  });
});
