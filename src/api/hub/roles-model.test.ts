import { mockRoles } from '@/mocks/roles';

import {
  findingCounts,
  matchRoles,
  planProgress,
  rankFindings,
  roleRunsOn,
  roleSkillsLine,
  sameTeam,
  setTeamRole,
  switchTeam,
  teamHasRoom,
  teamIsOn,
  teamLabel,
  teamLead,
  teamMembers,
  teamSummary,
  teamToSend,
  TEAM_OFF,
  TEAM_ROLES_MAX,
  type Role,
} from './roles-model';

const roles = mockRoles;

describe('a thread’s team', () => {
  it('is off with no role to hand work to, even with the lead’s own role chosen', () => {
    expect(teamIsOn({ on: true, roleIds: ['role-lead'] }, roles)).toBe(false);
    expect(teamIsOn({ on: true, roleIds: ['role-lead', 'role-builder'] }, roles)).toBe(true);
    expect(teamIsOn({ on: false, roleIds: ['role-builder'] }, roles)).toBe(false);
  });

  it('lists the roles the lead hands work to, in role order, without the lead’s own', () => {
    expect(teamMembers({ on: true, roleIds: ['role-reviewer', 'role-lead', 'role-builder'] }, roles).map((role) => role.name)).toEqual(['Builder', 'Reviewer']);
    expect(teamLead({ on: true, roleIds: ['role-reviewer', 'role-lead'] }, roles)?.name).toBe('Orchestrator');
  });

  it('sends only roles that still exist, and off when none is left to hand work to', () => {
    expect(teamToSend({ on: true, roleIds: ['gone', 'role-builder'] }, roles)).toEqual({ on: true, roleIds: ['role-builder'] });
    expect(teamToSend({ on: true, roleIds: ['gone', 'role-lead'] }, roles)).toEqual({ on: false, roleIds: ['role-lead'] });
    expect(teamToSend(null, roles)).toEqual(TEAM_OFF);
  });

  it('turns every role on when the switch goes on with none chosen, and keeps the choice when off', () => {
    expect(switchTeam(TEAM_OFF, true, roles).roleIds).toEqual(roles.map((role) => role.id));
    expect(switchTeam({ on: false, roleIds: ['role-builder'] }, true, roles)).toEqual({ on: true, roleIds: ['role-builder'] });
    expect(switchTeam({ on: true, roleIds: ['role-builder'] }, false, roles)).toEqual({ on: false, roleIds: ['role-builder'] });
  });

  it('picks several roles one at a time, in role order', () => {
    let team = switchTeam(TEAM_OFF, true, roles);
    team = setTeamRole(team, 'role-designer', false, roles);
    team = setTeamRole(team, 'role-docs', false, roles);
    expect(teamLabel(team, roles)).toEqual({ text: '2 roles', names: 'Builder, Reviewer' });
    team = setTeamRole(team, 'role-docs', true, roles);
    expect(team.roleIds).toEqual(['role-lead', 'role-builder', 'role-reviewer', 'role-docs']);
    expect(teamLabel(TEAM_OFF, roles)).toEqual({ text: 'Off', names: '' });
  });

  it('holds at most twelve roles', () => {
    const many: Role[] = Array.from({ length: 15 }, (_, index) => ({ ...roles[1]!, id: `r${index}`, name: `Role ${index}` }));
    let team = switchTeam(TEAM_OFF, true, many);
    expect(team.roleIds).toHaveLength(TEAM_ROLES_MAX);
    expect(teamHasRoom(team, many)).toBe(false);
    team = setTeamRole(team, 'r14', true, many);
    expect(team.roleIds).not.toContain('r14');
    team = setTeamRole(team, 'r0', false, many);
    expect(teamHasRoom(team, many)).toBe(true);
  });

  it('compares choices whatever their order', () => {
    expect(sameTeam({ on: true, roleIds: ['a', 'b'] }, { on: true, roleIds: ['b', 'a'] })).toBe(true);
    expect(sameTeam({ on: true, roleIds: ['a'] }, { on: false, roleIds: ['a'] })).toBe(false);
    expect(sameTeam(null, TEAM_OFF)).toBe(true);
  });
});

describe('a role in a line', () => {
  it('says where it runs', () => {
    expect(roleRunsOn(roles[0]!)).toBe("Leads: this thread's own agent");
    expect(roleRunsOn(roles[1]!)).toBe('Codex · gpt-5.5-codex · Medium');
    expect(roleRunsOn(roles[2]!)).toBe('Same agent as the lead');
    expect(roleRunsOn({ agent: 'claude-code', model: 'anthropic::claude-opus-5-5', effort: 'default', leads: false })).toBe('Claude Code · claude-opus-5-5');
  });

  it('names its skills', () => {
    expect(roleSkillsLine(roles[2]!)).toBe('2 skills: Code review, Security review');
    expect(roleSkillsLine(roles[4]!)).toBe('No skills');
  });

  it('is found by its name, its instructions or a skill', () => {
    expect(matchRoles(roles, 'security').map((role) => role.name)).toEqual(['Reviewer']);
    expect(matchRoles(roles, '')).toHaveLength(roles.length);
  });
});

describe('a team at work', () => {
  it('sums up its roles', () => {
    expect(teamSummary([])).toBe('No roles at work yet');
    expect(teamSummary([{ state: 'running' }, { state: 'needs_you' }, { state: 'done' }])).toBe('3 roles · 1 at work · 1 needs you');
    expect(teamSummary([{ state: 'done' }, { state: 'done' }])).toBe('2 roles · all done');
  });

  it('counts the plan and ranks findings', () => {
    expect(planProgress([{ status: 'done' }, { status: 'doing' }])).toBe('1 of 2 steps done');
    expect(rankFindings([{ severity: 'minor' }, { severity: 'critical' }, { severity: 'important' }]).map((row) => row.severity)).toEqual(['critical', 'important', 'minor']);
    expect(findingCounts([{ severity: 'critical' }, { severity: 'minor' }, { severity: 'minor' }])).toBe('1 critical, 2 minor');
    expect(findingCounts([])).toBeNull();
  });
});
