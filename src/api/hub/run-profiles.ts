import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { mockAssignSettings, saveMockAssignSettings } from '@/mocks/assign';

import { apiFetch } from '../client';
import { config } from '../config';
import { isCodeEngine, providerLabel, type AgentChoice } from './models-view';
import { ThreadSkillsSchema, threadSkillsKey } from './thread-skills-model';

/**
 * Run profiles: up to three saved sets of Assign options, one of them the default (Quick assign), as on
 * the web (`apps/hub-web/lib/run-profiles.ts`, `RunProfile` and `MAX_RUN_PROFILES` in
 * `packages/shared-types/src/assistant.ts`). They live in the account's settings:
 * `GET /api/settings` → `settings.runProfiles`, `settings.defaultRunProfileId`; saved with
 * `PATCH /api/settings {runProfiles, defaultRunProfileId?, _base}` (the server refuses a fourth, and
 * answers 409 when the profiles changed elsewhere since they were read: `_base` is what was read).
 */

export const MAX_RUN_PROFILES = 3;
export const QUICK_PROFILE_ID = 'quick';

const RunPlaceSchema = z.object({ kind: z.enum(['checkout', 'folder']).catch('checkout'), label: z.string().default(''), path: z.string().optional() }).loose();
export type RunPlace = z.infer<typeof RunPlaceSchema>;

const PullRequestSchema = z.object({ base: z.string().default(''), merge: z.string().default('ask') }).loose();

/** Every field the phone reads or changes; anything else a profile carries (roles, cloud…) is kept as it is (`.loose()`). */
const RunProfileShape = z.object({
    id: z.string(),
    name: z.string(),
    deviceId: z.string().nullable().default(null),
    place: RunPlaceSchema.optional(),
    engine: z.string().default('ensemble'),
    model: z.string().default(''),
    effort: z.string().default('default'),
    context: z.enum(['default', 'long_context']).optional().catch(undefined),
    fast: z.boolean().optional(),
    branchMode: z.enum(['as-is', 'new']).catch('as-is').default('as-is'),
    delivery: z.enum(['local', 'commit', 'push']).catch('push').default('push'),
    askBeforePublish: z.boolean().default(false),
    mode: z.enum(['ask', 'review', 'unattended']).catch('review').default('review'),
    sandbox: z.boolean().default(false),
    useCredentials: z.boolean().default(false),
    network: z.boolean().default(true),
    markDone: z.boolean().default(true),
    maxMinutes: z.number().nullable().default(null),
    maxToolCalls: z.number().nullable().default(null),
    maxTurns: z.number().nullable().default(null),
    instructions: z.string().default(''),
    pullRequest: PullRequestSchema.nullable().default(null),
    secrets: z.array(z.string()).optional(),
    toolsOff: z.array(z.string()).optional(),
    /** Skills for Code threads that start with this profile (ensemble #672). */
    skills: ThreadSkillsSchema.nullable().optional().catch(undefined),
    team: z.object({ on: z.boolean(), roleIds: z.array(z.string()) }).loose().optional(),
    target: z.enum(['computer', 'cloud']).optional().catch(undefined),
    cloud: z.object({ environment: z.string().optional(), base: z.string().optional(), pullRequest: z.boolean().optional() }).loose().optional(),
});
export const RunProfileSchema = RunProfileShape.loose();
/** Typed without the extra keys, which parsing keeps at run time. */
export type RunProfile = z.infer<typeof RunProfileShape>;
export type RunMode = RunProfile['mode'];
export type ProfileFields = Omit<RunProfile, 'id' | 'name'>;

const TierSchema = z.object({ provider: z.string(), model: z.string().default(''), effort: z.string().default('default'), context: z.string().optional(), cloud: z.boolean().optional() }).loose();
export type ModelTier = z.infer<typeof TierSchema>;
export type Complexity = 'easy' | 'medium' | 'high' | 'max';

const SettingsSchema = z
  .object({
    settings: z
      .object({
        runProfiles: z.array(z.unknown()).catch([]),
        defaultRunProfileId: z.string().nullable().catch(null),
        orchestration: z
          .object({ defaultExecution: z.string().optional(), sandboxNetwork: z.boolean().optional(), outsideAccess: z.string().optional(), maxConcurrentJobs: z.number().optional() })
          .loose()
          .catch({}),
        models: z.record(z.string(), z.unknown()).catch({}),
      })
      .loose(),
  })
  .loose();

export type Orchestration = { defaultExecution?: string; sandboxNetwork?: boolean; outsideAccess?: string };

export type AssignSettings = {
  /** The saved profiles the phone can read (one it cannot is left out of the list, but kept when saving). */
  runProfiles: RunProfile[];
  /** The profiles exactly as the server sent them, sent as `_base`. */
  rawProfiles: unknown[];
  /** Saved profiles the phone cannot read (a newer kind): kept as they are on every save. */
  unreadable: unknown[];
  defaultRunProfileId: string | null;
  orchestration: Orchestration;
  /** Settings → Models: the agent, model and thinking for each task complexity ("Auto"). */
  tiers: Partial<Record<Complexity, ModelTier>>;
};

export function readAssignSettings(body: unknown): AssignSettings {
  const { settings } = SettingsSchema.parse(body);
  const runProfiles: RunProfile[] = [];
  const unreadable: unknown[] = [];
  for (const row of settings.runProfiles) {
    const parsed = RunProfileSchema.safeParse(row);
    if (parsed.success) runProfiles.push(parsed.data);
    else unreadable.push(row);
  }
  const tiers: AssignSettings['tiers'] = {};
  for (const key of ['easy', 'medium', 'high', 'max'] as const) {
    const tier = TierSchema.safeParse(settings.models[key]);
    if (tier.success) tiers[key] = tier.data;
  }
  return { runProfiles, rawProfiles: settings.runProfiles, unreadable, defaultRunProfileId: settings.defaultRunProfileId, orchestration: settings.orchestration, tiers };
}

/** Under the Settings key, so any settings change refreshes it too. */
export const runProfileKeys = { settings: ['settings', 'assign'] as const };

export function useAssignSettings(enabled = true) {
  return useQuery({
    queryKey: runProfileKeys.settings,
    enabled,
    queryFn: async ({ signal }): Promise<AssignSettings> => readAssignSettings(config.useMocks ? mockAssignSettings() : await apiFetch('/api/settings', { signal })),
  });
}

export type ProfilesPatch = { runProfiles?: RunProfile[]; defaultRunProfileId?: string | null };

/** The body of the settings save: the change, and what it was based on (`_base`, so a change made elsewhere meanwhile is a 409, not lost). */
export function profilesPatchBody(current: Pick<AssignSettings, 'rawProfiles' | 'unreadable' | 'defaultRunProfileId'>, patch: ProfilesPatch): Record<string, unknown> {
  const base: Record<string, unknown> = {};
  const body: Record<string, unknown> = {};
  if (patch.runProfiles) {
    base.runProfiles = current.rawProfiles;
    body.runProfiles = [...patch.runProfiles, ...current.unreadable];
  }
  if (patch.defaultRunProfileId !== undefined) {
    base.defaultRunProfileId = current.defaultRunProfileId;
    body.defaultRunProfileId = patch.defaultRunProfileId;
  }
  return { ...body, _base: base };
}

/** Save the profiles (add, change, rename, delete) or the default. */
export function useSaveProfiles() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (patch: ProfilesPatch): Promise<AssignSettings> => {
      const current = client.getQueryData<AssignSettings>(runProfileKeys.settings);
      if (!current) throw new Error('Run profiles are still loading.');
      if (config.useMocks) return readAssignSettings(saveMockAssignSettings(patch));
      return readAssignSettings(await apiFetch('/api/settings', { method: 'PATCH', body: profilesPatchBody(current, patch) }));
    },
    onSuccess: (next) => client.setQueryData(runProfileKeys.settings, next),
    // A 409 means they changed on the web meanwhile: read them again so the next try starts from those.
    onError: () => void client.invalidateQueries({ queryKey: runProfileKeys.settings }),
  });
}

// ---------- Rules (as the web's lib/run-profiles.ts) ----------

/** The built-in profile while none is saved: its own checkout, git without limits, Review only. */
export function quickProfile(orchestration?: Orchestration | null): RunProfile {
  return RunProfileSchema.parse({ id: QUICK_PROFILE_ID, name: 'Quick', kind: 'code', sandbox: orchestration?.defaultExecution === 'sandbox', network: orchestration?.sandboxNetwork ?? true });
}

/** The saved profiles, or the built-in Quick one when there are none. */
export function profileChoices(saved: readonly RunProfile[], quick: RunProfile): RunProfile[] {
  return saved.length ? [...saved] : [quick];
}

/** The default: the one marked default, else the first saved, else Quick. */
export function defaultProfile(saved: readonly RunProfile[], defaultId: string | null | undefined, quick: RunProfile): RunProfile {
  const list = profileChoices(saved, quick);
  return list.find((row) => row.id === defaultId) ?? list[0]!;
}

/** `saved`: every saved profile, the ones the phone cannot read included. */
export function canAddProfile(saved: readonly unknown[]): boolean {
  return saved.length < MAX_RUN_PROFILES;
}

export function newProfileId(): string {
  return `p-${Math.random().toString(36).slice(2, 10)}`;
}

/** Adds or replaces one profile. A new one past the limit is refused, as the API would. */
export function upsertProfile(saved: readonly RunProfile[], profile: RunProfile, unreadable = 0): RunProfile[] {
  const list = [...saved];
  const index = list.findIndex((row) => row.id === profile.id);
  if (index >= 0) {
    list[index] = profile;
    return list;
  }
  if (list.length + unreadable >= MAX_RUN_PROFILES) throw new Error(`Keep at most ${MAX_RUN_PROFILES} run profiles. Change or delete one instead.`);
  return [...list, profile];
}

export function removeProfile(saved: readonly RunProfile[], id: string): RunProfile[] {
  return saved.filter((row) => row.id !== id);
}

/** The settings after deleting a profile: the default moves to the first one left when it was the one deleted. */
export function removeProfilePatch(settings: Pick<AssignSettings, 'runProfiles' | 'defaultRunProfileId'>, id: string): ProfilesPatch {
  const list = removeProfile(settings.runProfiles, id);
  return { runProfiles: list, ...(settings.defaultRunProfileId === id ? { defaultRunProfileId: list[0]?.id ?? null } : {}) };
}

/** A new or changed profile saved: the first one saved becomes the default, as on the web. */
export function saveProfilePatch(settings: Pick<AssignSettings, 'runProfiles' | 'unreadable'>, profile: RunProfile): ProfilesPatch {
  const list = upsertProfile(settings.runProfiles, { ...profile, name: profile.name.trim().slice(0, 40) }, settings.unreadable.length);
  return { runProfiles: list, ...(settings.runProfiles.length === 0 ? { defaultRunProfileId: profile.id } : {}) };
}

/** A profile's agent and model as a picker choice; null follows the task's complexity tier ("Auto"). */
export function profileAgent(profile: Pick<RunProfile, 'engine' | 'model' | 'effort' | 'context' | 'fast'>): AgentChoice | null {
  if (isCodeEngine(profile.engine)) {
    return { provider: profile.engine, model: profile.model, effort: profile.effort, ...(profile.context === 'long_context' ? { context: 'long_context' as const } : {}), ...(profile.fast ? { fast: true } : {}) };
  }
  const [provider, model] = profile.model.includes('::') ? (profile.model.split('::', 2) as [string, string]) : ['', ''];
  return provider && model ? { provider, model, effort: profile.effort } : null;
}

/** The profile fields for a picker choice. */
export function agentFields(choice: AgentChoice | null): Pick<ProfileFields, 'engine' | 'model' | 'effort' | 'context' | 'fast'> {
  if (!choice) return { engine: 'ensemble', model: '', effort: 'default', context: undefined, fast: undefined };
  if (isCodeEngine(choice.provider)) {
    return { engine: choice.provider, model: choice.model, effort: choice.effort, context: choice.context === 'long_context' ? 'long_context' : undefined, fast: choice.fast ? true : undefined };
  }
  return { engine: 'ensemble', model: `${choice.provider}::${choice.model}`, effort: choice.effort, context: undefined, fast: undefined };
}

const KEYS: (keyof ProfileFields)[] = [
  'deviceId',
  'place',
  'engine',
  'model',
  'effort',
  'context',
  'fast',
  'branchMode',
  'delivery',
  'askBeforePublish',
  'mode',
  'sandbox',
  'useCredentials',
  'network',
  'markDone',
  'maxMinutes',
  'maxToolCalls',
  'maxTurns',
  'instructions',
  'pullRequest',
  'toolsOff',
  'skills',
  'team',
  'target',
  'cloud',
];

function comparable(row: Partial<ProfileFields>, key: keyof ProfileFields): unknown {
  if (key === 'place') return row.place?.kind === 'folder' ? JSON.stringify([row.place.label, row.place.path ?? null]) : null;
  if (key === 'context') return row.context === 'long_context' ? 'long_context' : null;
  if (key === 'fast') return row.fast === true || null;
  if (key === 'pullRequest') return row.pullRequest ? `${row.pullRequest.base}:${row.pullRequest.merge}` : null;
  if (key === 'toolsOff') return [...(row.toolsOff ?? [])].sort().join('\n') || null;
  if (key === 'skills') return threadSkillsKey(row.skills);
  if (key === 'target') return row.target === 'cloud' ? 'cloud' : null;
  if (key === 'team') return row.team?.on && row.team.roleIds.length ? [...row.team.roleIds].sort().join('\n') : null;
  if (key === 'cloud') return row.target === 'cloud' ? JSON.stringify([row.cloud?.environment?.trim() || null, row.cloud?.base?.trim() || null, row.cloud?.pullRequest ?? null]) : null;
  return row[key] ?? null;
}

/** True when the form no longer matches the profile it started from (`differs` on the web). */
export function differs(profile: RunProfile, fields: Partial<ProfileFields>): boolean {
  const anyStarter = profile.target === 'cloud' && !profile.deviceId;
  return KEYS.some((key) => !(anyStarter && key === 'deviceId') && comparable(profile, key) !== comparable(fields, key));
}

export const MODE_TITLE: Record<RunMode, string> = { ask: 'Ask', review: 'Review only', unattended: 'Run unattended' };

/** Where a profile runs, in words: "Akash's-HomeServer · Its own checkout · Review only". */
export function profilePlaceLine(profile: RunProfile, computerName: string | null): string {
  const where = profile.target === 'cloud' && isCodeEngine(profile.engine) ? 'In its cloud' : profile.place?.kind === 'folder' ? `“${profile.place.label || profile.place.path || 'a folder'}”` : 'Its own checkout';
  const git = profile.pullRequest ? 'pull request' : profile.delivery === 'local' ? 'git: local only' : profile.delivery === 'commit' ? 'git: no push' : null;
  return [computerName, where, MODE_TITLE[profile.mode], git].filter(Boolean).join(' · ');
}

/** Who does the work for a profile, before the picker's model names are known: "Copilot · gpt-6.1-sol", or "Auto". */
export function profileAgentLine(profile: RunProfile): string {
  const choice = profileAgent(profile);
  if (!choice) return 'Auto: matches the task';
  return `${providerLabel(choice.provider)} · ${choice.model || 'its default model'}`;
}
