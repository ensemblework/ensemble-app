import type { NodeRole } from './bootstrap';
import { roleHint, roleNamed, roleSuggestions } from './roles';

const roles: NodeRole[] = [
  { id: 'r1', name: 'Researcher', summary: 'Finds and checks sources.' },
  { id: 'r2', name: 'Reviewer', summary: '' },
  { id: 'r3', name: 'Orchestrator', summary: 'Leads a team.', leads: true },
];

describe('node roles', () => {
  it('finds a role by name in any case', () => {
    expect(roleNamed(roles, ' researcher ')?.id).toBe('r1');
    expect(roleNamed(roles, 'writer')).toBeNull();
    expect(roleNamed(undefined, 'researcher')).toBeNull();
  });

  it('says which role it is, or that a new one is made', () => {
    expect(roleHint(roles, 'Researcher')).toBe('One of your roles in Ensemble: Finds and checks sources.');
    expect(roleHint(roles, 'reviewer')).toBe('One of your roles in Ensemble.');
    expect(roleHint(roles, 'Writer')).toMatch(/^A new role/);
    expect(roleHint(roles, '')).toMatch(/^Pick one of your roles/);
    expect(roleHint(undefined, 'x')).toBe('One or two words: what it is in your team.');
  });

  it('offers the roles whose names hold the words, not the one chosen', () => {
    expect(roleSuggestions(roles, 're').map((role) => role.id)).toEqual(['r1', 'r2']);
    expect(roleSuggestions(roles, 'Researcher').map((role) => role.id)).toEqual([]);
    expect(roleSuggestions(roles, 'rev').map((role) => role.id)).toEqual(['r2']);
    expect(roleSuggestions(roles, '', 2)).toHaveLength(2);
  });
});
