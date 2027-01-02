/**
 * A node's role: one of the owner's Roles in Ensemble (Skills › Roles), the one set nodes, crews and Ensemble's teams
 * share (the web's `apps/node-web/lib/roles.ts`). A name that is not one of them yet becomes a new role there when
 * the node is saved.
 */
import type { NodeRole } from './bootstrap';

/** The role of mine with this name, in any case. */
export function roleNamed(roles: readonly NodeRole[] | undefined, name: string): NodeRole | null {
  const wanted = name.trim().toLowerCase();
  return wanted ? ((roles ?? []).find((role) => role.name.trim().toLowerCase() === wanted) ?? null) : null;
}

/** What the role field says under it: which role it is, or that a new one is made. */
export function roleHint(roles: readonly NodeRole[] | undefined, name: string): string {
  if (!roles) return 'One or two words: what it is in your team.';
  if (!name.trim()) return 'Pick one of your roles in Ensemble, or name a new one.';
  const role = roleNamed(roles, name);
  if (!role) return 'A new role: it joins your roles in Ensemble (Skills › Roles) when you save.';
  return role.summary.trim() ? `One of your roles in Ensemble: ${role.summary.trim()}` : 'One of your roles in Ensemble.';
}

/** The roles to offer under the field, as the web's list does while typing: those whose name holds the words, the one already chosen left out. */
export function roleSuggestions(roles: readonly NodeRole[] | undefined, typed: string, limit = 6): NodeRole[] {
  const words = typed.trim().toLowerCase();
  const chosen = roleNamed(roles, typed);
  return (roles ?? []).filter((role) => role !== chosen && (!words || role.name.toLowerCase().includes(words))).slice(0, limit);
}
