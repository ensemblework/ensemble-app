import { z } from 'zod';

/**
 * Which skills a Code thread's turns are pointed to beyond the ones its words name (ensemble #672; the web's
 * `@ensemble/shared-types` thread-skills.ts and `hub-web/lib/thread-skills.ts`). Kept on each turn's job, so the
 * next turn and a reopened thread take the latest, as the tools left off are; a new thread takes its run profile's.
 *
 *   off      skills the turn never lists: Ensemble's own by name (`ensemble`, `diagrams`…), the owner's by id.
 *            A skill the thread @mentions, one linked on its task, a role's and the added ones still come.
 *   add      the owner's skills listed on every turn without an @mention, by id.
 *   suggest  false: no suggestions for the message's words.
 */
export const THREAD_SKILLS_OFF_MAX = 60;
export const THREAD_SKILLS_ADD_MAX = 12;

const Key = z.string().trim().min(1).max(100);

export const ThreadSkillsSchema = z.object({
  off: z.array(Key).max(THREAD_SKILLS_OFF_MAX).optional(),
  add: z.array(Key).max(THREAD_SKILLS_ADD_MAX).optional(),
  suggest: z.boolean().optional(),
});
export type ThreadSkills = z.infer<typeof ThreadSkillsSchema>;

/** The choice without repeats or empty parts; null when it changes nothing (every skill as Ensemble picks them). */
export function keptThreadSkills(value: ThreadSkills | null | undefined): ThreadSkills | null {
  if (!value) return null;
  const off = [...new Set((value.off ?? []).map((key) => key.trim()).filter(Boolean))].slice(0, THREAD_SKILLS_OFF_MAX);
  const add = [...new Set((value.add ?? []).map((key) => key.trim()).filter(Boolean))].slice(0, THREAD_SKILLS_ADD_MAX);
  const out: ThreadSkills = { ...(off.length ? { off } : {}), ...(add.length ? { add } : {}), ...(value.suggest === false ? { suggest: false } : {}) };
  return Object.keys(out).length ? out : null;
}

/** A stored choice, read leniently: anything malformed is no choice. */
export function readThreadSkills(value: unknown): ThreadSkills | null {
  const parsed = ThreadSkillsSchema.safeParse(value);
  return parsed.success ? keptThreadSkills(parsed.data) : null;
}

/** How many changes the choice makes: skills off, skills added, and suggestions off. */
export function threadSkillsCount(choice: ThreadSkills | null | undefined): number {
  return (choice?.off?.length ?? 0) + (choice?.add?.length ?? 0) + (choice?.suggest === false ? 1 : 0);
}

/** Whether a skill is on: not in the off list (Ensemble's by name, the owner's by id). */
export function skillIsOn(choice: ThreadSkills | null, key: string): boolean {
  return !choice?.off?.includes(key);
}

/** Whether one of the owner's skills is added to every turn. */
export function skillIsAdded(choice: ThreadSkills | null, id: string): boolean {
  return Boolean(choice?.add?.includes(id));
}

/** Switches a skill on or off; switching one of the owner's off also takes it off the added list. */
export function setSkillOn(choice: ThreadSkills | null, key: string, on: boolean): ThreadSkills | null {
  const off = (choice?.off ?? []).filter((entry) => entry !== key);
  const add = on ? choice?.add : (choice?.add ?? []).filter((entry) => entry !== key);
  return keptThreadSkills({ ...choice, off: on ? off : [...off, key], add });
}

/** Adds one of the owner's skills to every turn, or takes it off the list; adding switches it back on. */
export function setSkillAdded(choice: ThreadSkills | null, id: string, added: boolean): ThreadSkills | null {
  const add = (choice?.add ?? []).filter((entry) => entry !== id);
  const off = added ? (choice?.off ?? []).filter((entry) => entry !== id) : choice?.off;
  return keptThreadSkills({ ...choice, add: added ? [...add, id] : add, off });
}

export function setSuggest(choice: ThreadSkills | null, on: boolean): ThreadSkills | null {
  return keptThreadSkills({ ...choice, suggest: on ? undefined : false });
}

/** How one of the owner's skills goes with the thread: the web's When it fits, Every turn and Never. */
export type OwnerSkillMode = 'suggest' | 'always' | 'never';
export const OWNER_SKILL_MODES: readonly { id: OwnerSkillMode; label: string }[] = [
  { id: 'suggest', label: 'When it fits' },
  { id: 'always', label: 'Every turn' },
  { id: 'never', label: 'Never' },
];

export function ownerSkillMode(choice: ThreadSkills | null, id: string): OwnerSkillMode {
  return skillIsAdded(choice, id) ? 'always' : skillIsOn(choice, id) ? 'suggest' : 'never';
}

export function setOwnerSkillMode(choice: ThreadSkills | null, id: string, mode: OwnerSkillMode): ThreadSkills | null {
  if (mode === 'always') return setSkillAdded(choice, id, true);
  if (mode === 'never') return setSkillOn(choice, id, false);
  return setSkillOn(setSkillAdded(choice, id, false), id, true);
}

/** The chip's words: what the choice changes, in short. */
export function skillsLabel(choice: ThreadSkills | null): string {
  if (!threadSkillsCount(choice)) return 'As Ensemble picks them';
  const parts: string[] = [];
  if (choice?.add?.length) parts.push(`${choice.add.length} added`);
  if (choice?.off?.length) parts.push(`${choice.off.length} off`);
  if (choice?.suggest === false) parts.push('no suggestions');
  return parts.join(', ');
}

/** A choice as one comparable value, for a run profile's "changed" check; none when it changes nothing. */
export function threadSkillsKey(choice: ThreadSkills | null | undefined): string | null {
  const kept = keptThreadSkills(choice ?? null);
  return kept ? JSON.stringify([[...(kept.off ?? [])].sort(), [...(kept.add ?? [])].sort(), kept.suggest ?? true]) : null;
}
