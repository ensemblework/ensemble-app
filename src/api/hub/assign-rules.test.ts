import type { Device } from './devices';
import {
  SERVER,
  assignBlocker,
  assignInput,
  cleanCloudPlace,
  cloudStarters,
  formFromProfile,
  profileFieldsFromForm,
  pullRequestBlocker,
  quickAssignBody,
  quickAssignInput,
  runPlaceProblem,
  threadTurnInput,
  type AssignContext,
  type AssignForm,
} from './assign-rules';
import { profileAgent, quickProfile, RunProfileSchema, type RunProfile } from './run-profiles';

const TASK = '33333333-3333-4333-8333-333333333333';
const home: Device = { id: 'dev-home', name: 'HomeServer', online: true, lastSeenAt: null, createdAt: '2026-01-01T00:00:00.000Z', folders: ['ensemble'], capabilities: { engines: ['claude-code', 'codex', 'copilot-cli'] } };
const mac: Device = { id: 'dev-mac', name: 'MacBook', online: false, lastSeenAt: null, createdAt: '2026-01-01T00:00:00.000Z', folders: [] };
const quick = quickProfile({ defaultExecution: 'direct', sandboxNetwork: true });
const profile = (fields: Partial<RunProfile>): RunProfile => RunProfileSchema.parse({ ...quick, id: 'p1', name: 'Mine', ...fields });
const NOW = Date.UTC(2026, 11, 5);

function context(fields: Partial<AssignContext> = {}): AssignContext {
  return { devices: [home, mac], device: home, serverRunner: false, codeEngine: 'copilot-cli', cloudAgent: null, starter: null, runSandboxed: false, ...fields };
}

describe('Assign: one tap on a profile', () => {
  it('sends a coding agent with its model, thinking and context, as the web', () => {
    const copilot = profile({ deviceId: 'dev-home', engine: 'copilot-cli', model: 'gpt-6.1-sol', effort: 'xhigh', context: 'long_context' });
    expect(quickAssignInput(TASK, copilot, NOW)).toEqual({
      taskId: TASK,
      engine: 'copilot-cli',
      model: 'gpt-6.1-sol',
      reasoningEffort: 'xhigh',
      contextTier: 'long_context',
      instructions: '',
      markDone: true,
      network: true,
      deviceId: 'dev-home',
      branchMode: 'as-is',
      delivery: 'push',
      askBeforePublish: false,
      mode: 'review',
      sandbox: false,
      useCredentials: false,
    });
  });

  it("sends Ensemble's own agent with a provider::model as provider and model", () => {
    const body = quickAssignInput(TASK, profile({ model: 'ensemble::gemini-3.5-flash', effort: 'low' }), NOW);
    expect(body).toMatchObject({ engine: 'ensemble', provider: 'ensemble', model: 'gemini-3.5-flash', reasoningEffort: 'low' });
  });

  it('names a new branch and makes a pull request commit with the internet on', () => {
    const body = quickAssignInput(TASK, profile({ branchMode: 'new', network: false, pullRequest: { base: 'main', merge: 'auto' } }), NOW);
    expect(body.branch).toBe(`ensemble/task-33333333-${NOW.toString(36)}`);
    expect(body).toMatchObject({ pullRequest: { base: 'main', merge: 'auto' }, delivery: 'commit', network: true });
  });

  it('goes to an online computer when the profile names none, without the git sign-in', () => {
    const body = quickAssignBody(TASK, quick, [mac, home], false, NOW);
    expect(body).toMatchObject({ deviceId: 'dev-home', useCredentials: false });
  });

  it("keeps a profile's saved folder on its own computer and says why it cannot go", () => {
    const folder = profile({ deviceId: 'dev-home', place: { kind: 'folder', label: 'ensemble', path: '/home/a/ensemble' } });
    expect(quickAssignBody(TASK, folder, [home], false, NOW)).toMatchObject({ deviceId: 'dev-home', place: { kind: 'folder', label: 'ensemble' } });
    expect(() => quickAssignBody(TASK, { ...folder, deviceId: 'gone' }, [home], false, NOW)).toThrow("This profile's computer is no longer paired. Choose another computer.");
    expect(runPlaceProblem(folder.place, 'dev-home', { ...home, online: false })).toBe('HomeServer is offline. Open Ensemble there before assigning.');
    expect(runPlaceProblem(folder.place, 'dev-home', { ...home, folders: [] })).toBe('HomeServer no longer shares “ensemble”. Choose the folder again.');
  });

  it('refuses a coding agent with no computer paired', () => {
    expect(() => quickAssignBody(TASK, profile({ engine: 'codex' }), [], false, NOW)).toThrow(/Pair a computer/);
  });
});

describe('Assign: the custom form', () => {
  const start = (fields: Partial<RunProfile> = {}): AssignForm => {
    const row = profile({ deviceId: 'dev-home', engine: 'copilot-cli', model: 'gpt-6.1-sol', effort: 'xhigh', context: 'long_context', ...fields });
    return formFromProfile(row, TASK, profileAgent(row));
  };
  const view = { efforts: ['low', 'medium', 'high', 'xhigh'] as const, defaultEffort: 'medium' as const, contexts: [{ id: 'default' as const, label: '200K', tokens: 200_000 }, { id: 'long_context' as const, label: '922K', tokens: 922_000 }], fast: false };

  it("sends what the web's dialog sends for a run on a computer", () => {
    const body = assignInput(start(), context({ view: { ...view, efforts: [...view.efforts] } }));
    expect(body).toEqual({
      taskId: TASK,
      kind: 'code',
      instructions: '',
      engine: 'copilot-cli',
      model: 'gpt-6.1-sol',
      reasoningEffort: 'xhigh',
      contextTier: 'long_context',
      markDone: true,
      network: true,
      mode: 'review',
      sandbox: false,
      delivery: 'push',
      askBeforePublish: false,
      branchMode: 'as-is',
      useCredentials: false,
      deviceId: 'dev-home',
    });
  });

  it('leaves out a thinking level the model does not take, and sends Standard when it has two windows', () => {
    const form = { ...start(), agent: { provider: 'copilot-cli', model: 'gpt-6.1-sol', effort: 'max' } };
    const body = assignInput(form, context({ view: { ...view, efforts: [...view.efforts] } }));
    expect(body.reasoningEffort).toBeUndefined();
    expect(body.contextTier).toBe('default');
  });

  it('continues an earlier run, works in a shared folder, and never asks in an unattended run', () => {
    expect(assignInput({ ...start(), place: 'continue', continueFrom: 'job-9' }, context())).toMatchObject({ continueFromJobId: 'job-9' });
    expect(assignInput({ ...start(), place: 'folder', folderLabel: 'ensemble' }, context())).toMatchObject({ folderLabel: 'ensemble' });
    expect(assignInput({ ...start(), mode: 'unattended', askFirst: true }, context())).toMatchObject({ mode: 'unattended', askBeforePublish: false });
  });

  it("sends a profile's saved folder as its place, unchanged", () => {
    const saved = { kind: 'folder' as const, label: 'ensemble', path: '/home/a/ensemble' };
    const body = assignInput({ ...start({ place: saved }) }, context({ savedFolder: saved }));
    expect(body.place).toEqual(saved);
    expect(body.folderLabel).toBeUndefined();
  });

  it('makes a pull request commit, names its branch, and clamps the limits', () => {
    const body = assignInput({ ...start(), pullRequest: { base: 'main', merge: 'ask' }, prBranch: 'fix/x', repo: 'owner/repo', maxMinutes: 900, maxToolCalls: 2, maxTurns: null }, context());
    expect(body).toMatchObject({ delivery: 'commit', branchMode: 'new', branch: 'fix/x', pullRequest: { base: 'main', merge: 'ask' }, network: true, repoUrl: 'owner/repo', maxMinutes: 480, maxToolCalls: 5 });
    expect(body.maxTurns).toBeUndefined();
  });

  it('sends Auto with no agent, and keeps it on the computer when the tier runs in a cloud', () => {
    const body = assignInput({ ...start(), agent: null }, context({ codeEngine: null, tierCloud: true }));
    expect(body).toMatchObject({ engine: 'ensemble', target: 'computer', deviceId: 'dev-home' });
    expect(body.model).toBeUndefined();
  });

  it("sends a cloud run as the web: the agent, the starter, the cloud's place", () => {
    const codexHome: Device = { ...home, capabilities: { cloudRuns: 1, cloudAgents: [{ id: 'codex', ready: true, checkedAt: '' }] } };
    const starter = cloudStarters('codex', [codexHome])[0]!;
    const form: AssignForm = { ...start({ engine: 'codex', model: '', effort: 'default', context: undefined }), target: 'cloud', cloudPlace: { environment: ' web ', base: '', pullRequest: false }, repo: 'owner/repo' };
    expect(assignInput(form, context({ codeEngine: 'codex', cloudAgent: 'codex', starter }))).toEqual({
      taskId: TASK,
      kind: 'code',
      instructions: '',
      engine: 'codex',
      markDone: true,
      deviceId: 'dev-home',
      target: 'cloud',
      cloud: { environment: 'web' },
      repoUrl: 'owner/repo',
    });
    expect(cleanCloudPlace('cursor-agent', { environment: 'x' })).toEqual({ pullRequest: true });
  });

  it('says what keeps it from going', () => {
    expect(assignBlocker(start(), context({ loading: 'Loading run profiles and computers…' }))?.text).toBe('Loading run profiles and computers…');
    expect(assignBlocker(start(), context({ device: null }))?.field).toBe('run-on');
    expect(assignBlocker({ ...start(), place: 'continue' }, context())?.text).toBe('Choose the earlier task to continue.');
    expect(assignBlocker({ ...start(), place: 'folder' }, context())?.text).toBe('Choose a folder HomeServer has shared.');
    expect(assignBlocker({ ...start(), branchMode: 'new' }, context())?.text).toBe('Name the new branch.');
    expect(assignBlocker({ ...start(), target: 'cloud' }, context({ codeEngine: 'codex' }))?.field).toBe('run-on');
    expect(assignBlocker(start(), context())).toBeNull();
  });

  it("checks a pull request as the web: the computer, a repository, branch names", () => {
    const pr = { ...start(), pullRequest: { base: 'main', merge: 'ask' as const } };
    expect(pullRequestBlocker(pr, home)?.text).toMatch(/too old to open pull requests/);
    const newer = { ...home, capabilities: { pullRequests: 2 } };
    expect(pullRequestBlocker(pr, newer)?.text).toBe('A pull request needs a repository. Give its GitHub address, or pick a folder HomeServer shares.');
    expect(pullRequestBlocker({ ...pr, repo: 'owner/repo', prBranch: 'main' }, newer)?.text).toBe('A pull request cannot come from main into itself. Name another branch for the run.');
    expect(pullRequestBlocker({ ...pr, repo: 'owner/repo', prBranch: 'bad..name' }, newer)?.field).toBe('branch');
    expect(pullRequestBlocker({ ...pr, repo: 'owner/repo' }, newer)).toBeNull();
  });

  it("sends the profile's team only where one can work: a coding agent on a computer, in a chosen folder", () => {
    const team = { on: true, roleIds: ['r1'] };
    expect(assignInput({ ...start({ team }) }, context()).team).toBeUndefined();
    expect(assignInput({ ...start({ team }), place: 'folder', folderLabel: 'ensemble', folder: '/home/a/ensemble' }, context())).toMatchObject({ team, folder: '/home/a/ensemble', folderLabel: 'ensemble' });
  });

  it('saves the form as a profile with the agent, place and git choices', () => {
    expect(profileFieldsFromForm({ ...start(), maxMinutes: 999, maxToolCalls: 1 }, { device: home, base: null, cloudAgent: null })).toMatchObject({ maxMinutes: 480, maxToolCalls: 5, maxTurns: null });
    const fields = profileFieldsFromForm({ ...start(), place: 'folder', folderLabel: 'ensemble', delivery: 'local', mode: 'ask' }, { device: home, base: null, cloudAgent: null });
    expect(fields).toMatchObject({ deviceId: 'dev-home', place: { kind: 'folder', label: 'ensemble' }, engine: 'copilot-cli', model: 'gpt-6.1-sol', effort: 'xhigh', context: 'long_context', delivery: 'local', mode: 'ask' });
    expect(profileFieldsFromForm({ ...start(), runOn: SERVER }, { device: null, base: null, cloudAgent: null }).deviceId).toBeNull();
  });
});

describe('New thread: the first message', () => {
  it('carries the team picked for the thread', () => {
    const body = threadTurnInput({ choice: { provider: 'codex', model: '', effort: 'default' }, deviceId: 'dev-home', folder: null, mode: 'review', profile: profile({}), team: { on: true, roleIds: ['role-lead', 'role-builder'] } }, 'Build it');
    expect(body).toMatchObject({ team: { on: true, roleIds: ['role-lead', 'role-builder'] } });
    expect(threadTurnInput({ choice: { provider: 'codex', model: '', effort: 'default' }, deviceId: 'dev-home', folder: null, mode: 'review', profile: profile({}) }, 'x')).not.toHaveProperty('team');
    // A new thread takes its profile's skills, unless the Skills row chose otherwise.
    const withSkills = profile({ skills: { off: ['ensemble'] } });
    expect(threadTurnInput({ choice: { provider: 'codex', model: '', effort: 'default' }, deviceId: 'dev-home', folder: null, mode: 'review', profile: withSkills }, 'x')).toMatchObject({ threadSkills: { off: ['ensemble'] } });
    expect(threadTurnInput({ choice: { provider: 'codex', model: '', effort: 'default' }, deviceId: 'dev-home', folder: null, mode: 'review', profile: withSkills, skills: null }, 'x')).not.toHaveProperty('threadSkills');
    expect(threadTurnInput({ choice: { provider: 'codex', model: '', effort: 'default' }, deviceId: 'dev-home', folder: null, mode: 'review', profile: profile({}), skills: { suggest: false } }, 'x')).toMatchObject({ threadSkills: { suggest: false } });
  });

  it("sends the web Code tab's turn with the run profile's settings", () => {
    const row = profile({ sandbox: true, network: false, delivery: 'commit', maxMinutes: 30, instructions: ' Keep it short. ', toolsOff: ['google'] });
    const body = threadTurnInput({ choice: { provider: 'claude-code', model: 'claude-opus-5-5', effort: 'high', fast: true }, view: { efforts: ['low', 'medium', 'high'], defaultEffort: 'medium', contexts: [], fast: true }, deviceId: 'dev-home', folder: '/home/a/ensemble', mode: 'ask', profile: row }, 'Fix it');
    expect(body).toEqual({
      kind: 'code',
      engine: 'claude-code',
      model: 'claude-opus-5-5',
      reasoningEffort: 'high',
      fast: true,
      instructions: 'Fix it',
      folder: '/home/a/ensemble',
      deviceId: 'dev-home',
      useCredentials: false,
      chat: true,
      surface: 'code',
      branchMode: 'as-is',
      markDone: false,
      mode: 'ask',
      sandbox: true,
      network: false,
      delivery: 'commit',
      askBeforePublish: false,
      maxMinutes: 30,
      toolsOff: ['google'],
      profileInstructions: 'Keep it short.',
    });
  });
});
