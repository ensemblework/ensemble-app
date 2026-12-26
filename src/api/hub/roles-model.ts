/**
 * Agent roles and the team a Code thread works with, as the web's Agents tab reads them
 * (ensemblework/ensemble `apps/hub-web/lib/roles.ts`). A role is made and edited on the web or the
 * desktop app (Skills, Roles); the phone only lists them and picks which ones a thread works with.
 *
 * A team (`TeamChoice`) is the roles a thread's lead hands steps to: on or off, and which roles. The
 * lead's own role (the Orchestrator template's, `leads`) can be in a team, but is never one of the
 * roles the lead hands work to. Pure functions, so they are tested without the app.
 */

/** At most this many roles in one team (`TEAM_ROLES_MAX` in `@ensemble/shared-types`). */
export const TEAM_ROLES_MAX = 12;

export type TeamChoice = { on: boolean; roleIds: string[] };

export type RoleSkill = { id: string; name: string; kind?: string; enabled?: boolean };

export type Role = {
  id: string;
  name: string;
  summary: string;
  instructions: string;
  skills: RoleSkill[];
  /** The agent the role runs on (an engine id such as `codex`); null: the same as the lead's. */
  agent: string | null;
  model: string | null;
  effort: string | null;
  /** `always`: the lead hands it every step it fits; `prefer`: when it fits best. */
  mode: 'always' | 'prefer';
  /** False: the role reads and reports, and changes no files. */
  canEdit: boolean;
  /** The lead's own role. */
  leads: boolean;
  /** Threads it worked in during the last seven days (the space owner only). */
  threadsThisWeek?: number;
};

export const TEAM_OFF: TeamChoice = { on: false, roleIds: [] };

/** The roles a choice names that still exist, in the person's role order. */
export function chosenRoles(choice: TeamChoice | null | undefined, roles: readonly Role[]): Role[] {
  if (!choice) return [];
  const ids = new Set(choice.roleIds);
  return roles.filter((role) => ids.has(role.id));
}

/** The roles the lead hands work to: chosen, on, and not the lead's own. */
export function teamMembers(choice: TeamChoice | null | undefined, roles: readonly Role[]): Role[] {
  if (!choice?.on) return [];
  return chosenRoles(choice, roles).filter((role) => !role.leads);
}

/** A team works only with at least one role to hand work to; with none it is off. */
export function teamIsOn(choice: TeamChoice | null | undefined, roles: readonly Role[]): boolean {
  return teamMembers(choice, roles).length > 0;
}

/** The lead's own role in a team that is on, or null. */
export function teamLead(choice: TeamChoice | null | undefined, roles: readonly Role[]): Role | null {
  if (!teamIsOn(choice, roles)) return null;
  return chosenRoles(choice, roles).find((role) => role.leads) ?? null;
}

/** The choice as it goes on a turn: roles that still exist, and off when none is left to hand work to. */
export function teamToSend(choice: TeamChoice | null | undefined, roles: readonly Role[]): TeamChoice {
  const roleIds = chosenRoles(choice, roles)
    .map((role) => role.id)
    .slice(0, TEAM_ROLES_MAX);
  return { on: Boolean(choice?.on) && teamIsOn({ on: true, roleIds }, roles), roleIds };
}

/**
 * The "Work as a team" switch. Turning it on with no role to hand work to chosen turns roles on, up to
 * the team's limit, the lead's own role included.
 */
export function switchTeam(choice: TeamChoice | null | undefined, on: boolean, roles: readonly Role[]): TeamChoice {
  const kept = chosenRoles(choice, roles).map((role) => role.id);
  if (!on) return { on: false, roleIds: kept };
  const hasMember = kept.some((id) => !roles.find((role) => role.id === id)?.leads);
  return { on: true, roleIds: hasMember ? kept : roles.slice(0, TEAM_ROLES_MAX).map((role) => role.id) };
}

/** Whether one more role can join (the team holds at most `TEAM_ROLES_MAX`). */
export function teamHasRoom(choice: TeamChoice | null | undefined, roles: readonly Role[]): boolean {
  return chosenRoles(choice, roles).length < TEAM_ROLES_MAX;
}

/** One role on or off, the rest as they are, in role order. A role past the limit is not added. */
export function setTeamRole(choice: TeamChoice | null | undefined, id: string, on: boolean, roles: readonly Role[]): TeamChoice {
  const ids = new Set(chosenRoles(choice, roles).map((role) => role.id));
  if (on && (ids.has(id) || ids.size < TEAM_ROLES_MAX)) ids.add(id);
  if (!on) ids.delete(id);
  return { on: Boolean(choice?.on), roleIds: roles.filter((role) => ids.has(role.id)).map((role) => role.id) };
}

/** "Off", or "4 roles" and their names. */
export function teamLabel(choice: TeamChoice | null | undefined, roles: readonly Role[]): { text: string; names: string } {
  const members = teamMembers(choice, roles);
  if (!members.length) return { text: 'Off', names: '' };
  return { text: `${members.length} ${members.length === 1 ? 'role' : 'roles'}`, names: members.map((role) => role.name).join(', ') };
}

/** Whether two choices say the same: on or off, and the same roles in any order. */
export function sameTeam(a: TeamChoice | null | undefined, b: TeamChoice | null | undefined): boolean {
  const left = a ?? TEAM_OFF;
  const right = b ?? TEAM_OFF;
  if (left.on !== right.on || left.roleIds.length !== right.roleIds.length) return false;
  const ids = new Set(left.roleIds);
  return right.roleIds.every((id) => ids.has(id));
}

const ENGINE_NAMES: Record<string, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  'cursor-agent': 'Cursor',
  'copilot-cli': 'Copilot',
  'grok-cli': 'Grok',
  opencode: 'OpenCode',
  'gemini-cli': 'Gemini',
  antigravity: 'Antigravity',
  'mistral-vibe': 'Mistral Vibe',
  'qwen-code': 'Qwen Code',
  'kimi-code': 'Kimi Code',
};

/** The part of a model id people read: `provider::claude-opus-5-5` → `claude-opus-5-5`. */
function modelName(model: string): string {
  return model.split('::').pop() || model;
}

/**
 * Where a role runs, in one line: "Leads: this thread's own agent" for the lead's role, "Same agent as
 * the lead" with none set, else the agent, its model and its thinking ("Codex · gpt-5.5 · High").
 */
export function roleRunsOn(role: Pick<Role, 'agent' | 'model' | 'effort' | 'leads'>): string {
  if (role.leads) return "Leads: this thread's own agent";
  if (!role.agent) return 'Same agent as the lead';
  const agent = ENGINE_NAMES[role.agent] ?? role.agent;
  const effort = role.effort && role.effort !== 'default' ? `${role.effort.charAt(0).toUpperCase()}${role.effort.slice(1)}` : null;
  return [agent, role.model ? modelName(role.model) : null, effort].filter(Boolean).join(' · ');
}

/** "3 skills: Review, Tests, Docs", or "No skills". */
export function roleSkillsLine(role: Pick<Role, 'skills'>): string {
  const skills = role.skills.filter((skill) => skill.enabled !== false);
  if (!skills.length) return 'No skills';
  return `${skills.length} ${skills.length === 1 ? 'skill' : 'skills'}: ${skills.map((skill) => skill.name).join(', ')}`;
}

/** Roles whose name, one line, instructions or skill names have every search word. */
export function matchRoles(roles: readonly Role[], search: string): Role[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...roles];
  return roles.filter((role) => {
    const text = [role.name, role.summary, role.instructions, ...role.skills.map((skill) => skill.name)].join('\n').toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

// ---------- A thread's team at work (`GET /api/agent/threads/:id` children, plan, reports) ----------

export type ChildState = 'queued' | 'running' | 'needs_you' | 'done' | 'failed' | 'stopped';

/** Whether a role's thread is still at work. */
export function childAtWork(state: string): boolean {
  return state === 'queued' || state === 'running' || state === 'needs_you';
}

/** A role thread's state in words. */
export function childStateWords(state: string): string {
  switch (state) {
    case 'queued':
      return 'Queued';
    case 'running':
      return 'Working';
    case 'needs_you':
      return 'Needs you';
    case 'done':
      return 'Done';
    case 'failed':
      return 'Failed';
    case 'stopped':
      return 'Stopped';
    default:
      return state;
  }
}

/** The team strip's line: "3 roles · 2 at work · 1 needs you", or "3 roles · all done". */
export function teamSummary(children: readonly { state: string }[]): string {
  if (!children.length) return 'No roles at work yet';
  const working = children.filter((child) => child.state === 'queued' || child.state === 'running').length;
  const needs = children.filter((child) => child.state === 'needs_you').length;
  const failed = children.filter((child) => child.state === 'failed').length;
  const parts = [`${children.length} ${children.length === 1 ? 'role' : 'roles'}`];
  if (working) parts.push(`${working} at work`);
  if (needs) parts.push(`${needs} ${needs === 1 ? 'needs' : 'need'} you`);
  if (failed) parts.push(`${failed} failed`);
  if (!working && !needs && !failed) parts.push('all done');
  return parts.join(' · ');
}

/** The plan's progress: "2 of 5 steps done". */
export function planProgress(plan: readonly { status: string }[]): string {
  const done = plan.filter((step) => step.status === 'done').length;
  return `${done} of ${plan.length} ${plan.length === 1 ? 'step' : 'steps'} done`;
}

/** The round the team is in: the highest round any role reached. */
export function teamRound(children: readonly { round: number }[]): number {
  return children.reduce((max, child) => Math.max(max, child.round), 0);
}

export type Severity = 'critical' | 'important' | 'minor';

const SEVERITY_ORDER: Record<string, number> = { critical: 0, important: 1, minor: 2 };

/** Findings, most serious first. */
export function rankFindings<T extends { severity: string }>(findings: readonly T[]): T[] {
  return [...findings].sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 3) - (SEVERITY_ORDER[b.severity] ?? 3));
}

/** "2 critical, 1 important", or null with none. */
export function findingCounts(findings: readonly { severity: string }[]): string | null {
  const counts = ['critical', 'important', 'minor'].map((severity) => [severity, findings.filter((row) => row.severity === severity).length] as const).filter(([, count]) => count > 0);
  if (!counts.length) return null;
  return counts.map(([severity, count]) => `${count} ${severity}`).join(', ');
}
