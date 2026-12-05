import { mockAssignSettings } from '@/mocks/assign';
import { mockSubscriptions } from '@/mocks/assign';

import { parseAgents, type SubscriptionComputer } from './models';
import { agentOptions, choiceLabel, contextSizes, engineAssign, fitChoice, modelOf, modelSubtitle, sourceNote, tuningLabel } from './models-view';
import {
  MAX_RUN_PROFILES,
  agentFields,
  canAddProfile,
  defaultProfile,
  differs,
  profileAgent,
  profilesPatchBody,
  quickProfile,
  readAssignSettings,
  removeProfilePatch,
  saveProfilePatch,
  upsertProfile,
} from './run-profiles';

const computer: SubscriptionComputer = { ...mockSubscriptions.computers[0]!, platform: 'linux', local: false, agents: parseAgents(mockSubscriptions.computers[0]!.agents) };

describe('run profiles', () => {
  const settings = readAssignSettings(mockAssignSettings());
  const quick = quickProfile(settings.orchestration);

  it('reads the profiles, the default and the tiers', () => {
    expect(settings.runProfiles.map((row) => row.name)).toEqual(['EnsembleWork', 'Claude, asks first']);
    expect(defaultProfile(settings.runProfiles, settings.defaultRunProfileId, quick).name).toBe('EnsembleWork');
    expect(defaultProfile([], null, quick).name).toBe('Quick');
    expect(settings.tiers.medium).toMatchObject({ provider: 'claude-code', model: 'claude-sonnet-5-5' });
  });

  it('keeps at most three, counting the ones the phone cannot read', () => {
    const three = [1, 2, 3].map((n) => ({ ...quick, id: `p${n}`, name: `P${n}` }));
    expect(MAX_RUN_PROFILES).toBe(3);
    expect(canAddProfile(three)).toBe(false);
    expect(() => upsertProfile(three, { ...quick, id: 'p4', name: 'P4' })).toThrow('Keep at most 3 run profiles');
    expect(() => upsertProfile(three.slice(0, 2), { ...quick, id: 'p4', name: 'P4' }, 1)).toThrow();
    expect(upsertProfile(three, { ...quick, id: 'p2', name: 'Renamed' })[1]!.name).toBe('Renamed');
  });

  it('makes the first saved profile the default and moves the default off a deleted one', () => {
    const empty = { ...settings, runProfiles: [], unreadable: [] };
    expect(saveProfilePatch(empty, { ...quick, id: 'p-new', name: '  Mine  ' })).toEqual({ runProfiles: [{ ...quick, id: 'p-new', name: 'Mine' }], defaultRunProfileId: 'p-new' });
    expect(removeProfilePatch(settings, 'p-ensemblework')).toEqual({ runProfiles: [settings.runProfiles[1]], defaultRunProfileId: 'p-claude-review' });
    expect(removeProfilePatch(settings, 'p-claude-review').defaultRunProfileId).toBeUndefined();
  });

  it('saves with what it read as _base, and keeps profiles it cannot read', () => {
    const body = profilesPatchBody({ ...settings, unreadable: [{ id: 'odd' }] }, { runProfiles: settings.runProfiles.slice(0, 1) });
    expect(body._base).toEqual({ runProfiles: settings.rawProfiles });
    expect((body.runProfiles as unknown[]).length).toBe(2);
    expect(profilesPatchBody(settings, { defaultRunProfileId: 'p-claude-review' })).toEqual({ defaultRunProfileId: 'p-claude-review', _base: { defaultRunProfileId: 'p-ensemblework' } });
  });

  it('turns a profile into a picker choice and back', () => {
    const copilot = settings.runProfiles[0]!;
    const choice = profileAgent(copilot);
    expect(choice).toEqual({ provider: 'copilot-cli', model: 'gpt-6.1-sol', effort: 'xhigh', context: 'long_context' });
    expect(agentFields(choice)).toMatchObject({ engine: 'copilot-cli', model: 'gpt-6.1-sol', effort: 'xhigh', context: 'long_context' });
    expect(agentFields({ provider: 'ensemble', model: 'gemini-3.5-flash', effort: 'default' })).toMatchObject({ engine: 'ensemble', model: 'ensemble::gemini-3.5-flash' });
    expect(profileAgent(quick)).toBeNull();
  });

  it('notices a change from the profile it started from', () => {
    const copilot = settings.runProfiles[0]!;
    expect(differs(copilot, { ...copilot })).toBe(false);
    expect(differs(copilot, { ...copilot, context: undefined })).toBe(true);
    expect(differs(copilot, { ...copilot, mode: 'ask' })).toBe(true);
  });
});

describe('the model picker', () => {
  const agents = agentOptions({ computer, keys: false });

  it('lists each agent once with its models, signed-in ones ready', () => {
    const copilot = agents.find((row) => row.id === 'copilot-cli')!;
    expect(copilot).toMatchObject({ label: 'Copilot', ready: true, note: 'Business · akash' });
    expect(copilot.models.map((row) => row.label)).toEqual(['GPT-6.1 Sol', 'GPT-6.1 Terra', 'MAI Code 2', 'Claude Opus 5.5']);
    // Claude Code's "default" row is the agent's own default, not a model.
    expect(agents.find((row) => row.id === 'claude-code')!.models.some((row) => row.id === 'default')).toBe(false);
    expect(agents.find((row) => row.id === 'gemini-cli')).toMatchObject({ ready: false, note: "not found on Akash's-HomeServer" });
  });

  it('titles a row by the model and puts the agent, context, thinking and cost under it', () => {
    const copilot = agents.find((row) => row.id === 'copilot-cli')!;
    const sol = copilot.models[0]!;
    expect(modelSubtitle(copilot, sol)).toBe('Copilot · 200K or 922K context · Low to Extra high thinking · medium cost');
    expect(sourceNote(copilot, sol)).toBe('your plan · medium cost');
    expect(choiceLabel(agents, { provider: 'copilot-cli', model: 'gpt-6.1-sol' })).toBe('Copilot · GPT-6.1 Sol');
  });

  it('shows thinking and context as Ensemble does ("Extra high · 922K")', () => {
    const choice = { provider: 'copilot-cli', model: 'gpt-6.1-sol', effort: 'xhigh', context: 'long_context' as const };
    const sol = modelOf(agents, choice);
    expect(tuningLabel(choice, sol)).toBe('Extra high · 922K');
    expect(tuningLabel({ effort: 'default' }, sol)).toBe('Medium (auto) · 200K');
    expect(contextSizes([{ id: 'default', label: '1M', tokens: 1_000_000 }])).toBe('1M context');
  });

  it("takes a level or window back to the default when the model does not take it", () => {
    const opus = { provider: 'claude-code', model: 'claude-opus-5-5', effort: 'xhigh', context: 'long_context' as const, fast: true };
    expect(fitChoice(opus, modelOf(agents, opus))).toEqual({ provider: 'claude-code', model: 'claude-opus-5-5', effort: 'xhigh', fast: true });
    expect(fitChoice({ ...opus, model: 'claude-sonnet-5-5' }, modelOf(agents, { ...opus, model: 'claude-sonnet-5-5' }))).toEqual({ provider: 'claude-code', model: 'claude-sonnet-5-5', effort: 'xhigh' });
  });

  it('sends a saved choice as it is when the model is not known', () => {
    expect(engineAssign('copilot-cli', { model: 'x', effort: 'high', context: 'long_context' })).toEqual({ engine: 'copilot-cli', model: 'x', reasoningEffort: 'high', contextTier: 'long_context' });
    expect(engineAssign('codex', { model: '', effort: 'default', context: 'long_context' })).toEqual({ engine: 'codex' });
  });
});
