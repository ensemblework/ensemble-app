import { handleForName, handleFrom, handleInput, handleProblem, nameProblem, refusedField, titleTaken, uniqueHandle, uniqueName } from './nodes-handle';

describe('handle from name', () => {
  test('lowercase letters, digits and dashes', () => {
    expect(handleFrom('Scout')).toBe('scout');
    expect(handleFrom('Software developer')).toBe('software-developer');
    expect(handleFrom('  Flight booking!! ')).toBe('flight-booking');
    expect(handleFrom('Café Crème')).toBe('cafe-creme');
    expect(handleFrom('***')).toBe('');
  });

  test('at most 24 characters, no trailing dash', () => {
    const handle = handleFrom('A very long node name that goes on and on');
    expect(handle.length).toBeLessThanOrEqual(24);
    expect(handle.endsWith('-')).toBe(false);
  });

  test('numbered when taken, and never a handle that mentions everyone', () => {
    expect(uniqueHandle('scout', new Set(['scout']))).toBe('scout-2');
    expect(uniqueHandle('scout', new Set(['scout', 'scout-2']))).toBe('scout-3');
    expect(uniqueHandle('Everyone', new Set())).toBe('everyone-2');
    expect(uniqueHandle('', new Set())).toBe('node');
  });

  test("a template's handle while the name is the template's", () => {
    const template = { name: 'Software developer', slug: 'developer' };
    expect(handleForName('Software developer', template, new Set())).toBe('developer');
    expect(handleForName('Builder', template, new Set())).toBe('builder');
    expect(handleForName('  ', template, new Set())).toBe('');
  });

  test('typed handles drop the @ and become lowercase', () => {
    expect(handleInput('@Scout Two')).toBe('scout-two');
  });
});

describe('checks before saving', () => {
  test('handle problems', () => {
    expect(handleProblem('', new Set())).toBe('Give it a handle.');
    expect(handleProblem('-scout', new Set())).toMatch(/lowercase letters/);
    expect(handleProblem('Scout', new Set())).toMatch(/lowercase letters/);
    expect(handleProblem('everyone', new Set())).toMatch(/mentions every node/);
    expect(handleProblem('scout', new Set(['scout']))).toMatch(/already @scout/);
    expect(handleProblem('scout-2', new Set(['scout']))).toBeNull();
  });

  test('name problems ignore case', () => {
    expect(nameProblem(' ', [])).toBe('Give it a name.');
    expect(nameProblem('researcher', ['Researcher'])).toMatch(/already have a node called/);
    expect(nameProblem('Scout', ['Researcher'])).toBeNull();
  });

  test('unique names and titles', () => {
    expect(uniqueName('Manager', new Set(['manager']))).toBe('Manager 2');
    expect(titleTaken('ensemblework', ['EnsembleWork'])).toBe(true);
  });

  test("the server's refusal goes under the right field", () => {
    expect(refusedField(409, 'You already have a node called “Scout”. Pick another name.')).toBe('name');
    expect(refusedField(409, 'Another of your nodes is already @scout. Pick another handle.')).toBe('slug');
    expect(refusedField(400, '@all mentions every node. Pick another handle.')).toBe('slug');
    expect(refusedField(500, 'node called')).toBeNull();
    expect(refusedField(409, 'You have 24 nodes, the most one account can have.')).toBeNull();
  });
});
