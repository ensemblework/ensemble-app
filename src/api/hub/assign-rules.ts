import type { Device } from './devices';
import { engineAssign, isCodeEngine, providerLabel, type AgentChoice, type CodeEngine, type EngineModel } from './models-view';
import { agentFields, type ProfileFields, type RunMode, type RunPlace, type RunProfile } from './run-profiles';
import { keptThreadSkills, type ThreadSkills } from './thread-skills-model';

/**
 * Assign to an agent, as the web's dialog builds it (`apps/hub-web/components/agent/assign-dialog.tsx`,
 * `lib/quick-assign.ts`, `lib/cloud-runs.ts`): the form's state, a profile applied to it, the profile a
 * form saves as, what keeps it from going, and the exact body of `POST /api/agent/assign`.
 * Pure, so the request bodies are tested (`assign-rules.test.ts`).
 */

export type Place = 'fresh' | 'continue' | 'folder';
export type Delivery = 'local' | 'commit' | 'push';
export type BranchMode = 'as-is' | 'existing' | 'new';
export type PullRequestMerge = 'ask' | 'auto' | 'never';
export type Outside = 'none' | 'read' | 'read-write';
export type CloudPlace = { environment?: string; base?: string; pullRequest?: boolean };

export const MERGE_CHOICES: { id: PullRequestMerge; label: string }[] = [
  { id: 'ask', label: 'Ask me before merging' },
  { id: 'auto', label: 'Merge when checks pass' },
  { id: 'never', label: 'Leave it open' },
];

/** The three ways a run treats the person (the web's Mode tiles, word for word). */
export const MODES: { id: RunMode; title: string; text: string }[] = [
  { id: 'ask', title: 'Ask', text: 'Asks before commands and edits. Reading goes ahead.' },
  { id: 'review', title: 'Review only', text: 'Works freely in its folder. Asks you decisions, and once before working in another folder.' },
  { id: 'unattended', title: 'Run unattended', text: "Never waits for you. Works across your workspace and folders; keys, system files and Ensemble's code stay off limits." },
];

/** The API's ranges, so the form never offers a value the server refuses. */
export const LIMITS = {
  maxMinutes: { label: 'Max minutes', min: 1, max: 480 },
  maxToolCalls: { label: 'Max tool calls', min: 5, max: 500 },
  maxTurns: { label: 'Max model turns', min: 3, max: 200 },
} as const;
export type LimitKey = keyof typeof LIMITS;

export function clampLimit(key: LimitKey, value: number | null): number | undefined {
  if (value === null || !Number.isFinite(value)) return undefined;
  return Math.min(LIMITS[key].max, Math.max(LIMITS[key].min, Math.round(value)));
}

/** "Server": this Hub's own runner (only its operator has one); anything else is a paired computer's id. */
export const SERVER = 'server';

export type AssignForm = {
  taskId: string;
  profileId: string;
  /** Null: Auto, the task's complexity tier picks (Settings → Models). */
  agent: AgentChoice | null;
  runOn: string;
  /** In the agent's own cloud, started from the computer in `runOn`. */
  target: 'computer' | 'cloud';
  place: Place;
  continueFrom: string;
  /** A path: on this server, or a folder picked on the computer. */
  folder: string;
  /** A folder the computer shares for runs, by its label. */
  folderLabel: string;
  branchMode: BranchMode;
  branch: string;
  delivery: Delivery;
  pullRequest: { base: string; merge: PullRequestMerge } | null;
  prBranch: string;
  askFirst: boolean;
  sandbox: boolean;
  network: boolean;
  /** Null follows Settings; a choice here is for this run only. */
  outside: Outside | null;
  credentials: boolean;
  mode: RunMode;
  markDone: boolean;
  maxMinutes: number | null;
  maxToolCalls: number | null;
  maxTurns: number | null;
  instructions: string;
  toolsOff: string[];
  secrets: string[];
  team: RunProfile['team'];
  newSession: boolean;
  cloudPlace: CloudPlace;
  /** A cloud run's GitHub repository, or a pull request's for a run in its own checkout. */
  repo: string;
};

/** The form with a profile applied (`applyProfile` on the web). */
export function formFromProfile(profile: RunProfile, taskId: string, agent: AgentChoice | null): AssignForm {
  const folder = profile.place?.kind === 'folder' ? profile.place : null;
  return {
    taskId,
    profileId: profile.id,
    agent,
    // A saved folder keeps its computer even when that one is gone, so the blocker says so.
    runOn: profile.deviceId ?? SERVER,
    target: profile.target === 'cloud' && isCloudAgent(profile.engine) ? 'cloud' : 'computer',
    place: folder ? 'folder' : 'fresh',
    continueFrom: '',
    folder: folder?.path ?? '',
    folderLabel: folder?.label ?? '',
    branchMode: profile.branchMode,
    branch: '',
    delivery: profile.delivery,
    pullRequest: profile.pullRequest ? { base: profile.pullRequest.base, merge: (['ask', 'auto', 'never'].includes(profile.pullRequest.merge) ? profile.pullRequest.merge : 'ask') as PullRequestMerge } : null,
    prBranch: '',
    askFirst: profile.askBeforePublish,
    sandbox: profile.sandbox,
    network: profile.network,
    outside: null,
    credentials: profile.useCredentials,
    mode: profile.mode,
    markDone: profile.markDone,
    maxMinutes: profile.maxMinutes,
    maxToolCalls: profile.maxToolCalls,
    maxTurns: profile.maxTurns,
    instructions: profile.instructions,
    toolsOff: profile.toolsOff ?? [],
    secrets: profile.secrets ?? [],
    team: profile.team,
    newSession: false,
    cloudPlace: profile.cloud ? { environment: profile.cloud.environment, base: profile.cloud.base, pullRequest: profile.cloud.pullRequest } : {},
    repo: '',
  };
}

const folderName = (path: string) => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;

/** What the form saves as a profile (`fields` on the web). `starterId`: a cloud run's computer. */
export function profileFieldsFromForm(form: AssignForm, input: { device: Pick<Device, 'id'> | null; base?: RunProfile | null; cloudAgent: CloudAgent | null }): ProfileFields {
  const prOn = form.pullRequest !== null;
  const place: RunPlace | undefined =
    form.place === 'folder'
      ? { kind: 'folder', label: input.device || form.runOn !== SERVER ? form.folderLabel || (form.folder ? folderName(form.folder) : '') : folderName(form.folder), ...(form.folder ? { path: form.folder } : {}) }
      : form.place === 'continue'
        ? input.base?.place
        : { kind: 'checkout', label: '' };
  const cloud = form.target === 'cloud' && input.cloudAgent;
  return {
    // Kept for older clients (and anything else the profile carried).
    ...(input.base ? withoutIdentity(input.base) : {}),
    deviceId: form.runOn === SERVER ? null : form.runOn,
    place: cloud ? (form.folderLabel ? { kind: 'folder', label: form.folderLabel } : { kind: 'checkout', label: '' }) : place,
    ...agentFields(form.agent),
    branchMode: form.branchMode === 'new' ? 'new' : 'as-is',
    delivery: prOn ? 'commit' : form.delivery,
    askBeforePublish: form.askFirst,
    mode: form.mode,
    sandbox: form.sandbox,
    useCredentials: form.credentials,
    network: prOn ? true : form.network,
    markDone: form.markDone,
    // Saved in the API's ranges: one out of range would make it refuse the whole save.
    maxMinutes: clampLimit('maxMinutes', form.maxMinutes) ?? null,
    maxToolCalls: clampLimit('maxToolCalls', form.maxToolCalls) ?? null,
    maxTurns: clampLimit('maxTurns', form.maxTurns) ?? null,
    instructions: form.instructions,
    pullRequest: form.pullRequest ? { base: form.pullRequest.base.trim(), merge: form.pullRequest.merge } : null,
    secrets: form.secrets.length ? form.secrets : undefined,
    toolsOff: form.toolsOff.length ? form.toolsOff : undefined,
    team: form.team,
    target: cloud ? 'cloud' : undefined,
    cloud: cloud ? cleanCloudPlace(input.cloudAgent!, form.cloudPlace) : undefined,
  };
}

function withoutIdentity(profile: RunProfile): Omit<RunProfile, 'id' | 'name'> {
  const { id: _id, name: _name, ...rest } = profile;
  return rest;
}

// ---------- The agent's own cloud (docs/43) ----------

export const CLOUD_AGENTS = ['codex', 'copilot-cli', 'cursor-agent', 'claude-code'] as const;
export type CloudAgent = (typeof CLOUD_AGENTS)[number];

export function isCloudAgent(value: string | null | undefined): value is CloudAgent {
  return (CLOUD_AGENTS as readonly string[]).includes(value ?? '');
}

/** What each vendor calls its cloud, and what it needs to know about where to work. */
export const CLOUD_OFFERS: Record<CloudAgent, { name: string; where: 'environment' | 'repository' | 'folder'; needs: string }> = {
  codex: { name: 'Codex cloud', where: 'environment', needs: 'Codex signed in with ChatGPT, and a Codex cloud environment for the repository' },
  'copilot-cli': { name: 'Copilot cloud', where: 'repository', needs: 'A GitHub sign-in Ensemble can use: your GitHub connection, gh auth login, or a GitHub token on the computer' },
  'cursor-agent': { name: 'Cursor cloud', where: 'repository', needs: 'A Cursor API key in Settings, Models, and Cursor connected to GitHub' },
  'claude-code': { name: 'Claude Code cloud', where: 'folder', needs: 'Claude Code signed in with a claude.ai plan, and a folder whose branch is on GitHub' },
};

export type CloudState = { id: CloudAgent; ready: boolean; problem?: string | null; environments?: { id: string; label: string | null }[] };
export type CloudStarter = { id: string; name: string; online: boolean; folders: string[]; state: CloudState | null };

function capabilitiesOf(device: Pick<Device, 'capabilities'>): Record<string, unknown> {
  const caps = device.capabilities;
  return caps && typeof caps === 'object' && !Array.isArray(caps) ? (caps as Record<string, unknown>) : {};
}

/** Whether the computer's Ensemble starts cloud runs at all (`capabilities.cloudRuns` 1 or more). */
export function startsCloudRuns(device: Pick<Device, 'capabilities'>): boolean {
  const level = capabilitiesOf(device).cloudRuns;
  return typeof level === 'number' && level >= 1;
}

function cloudStates(device: Pick<Device, 'capabilities'>): CloudState[] {
  if (!startsCloudRuns(device)) return [];
  const rows = capabilitiesOf(device).cloudAgents;
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    const value = row as Partial<CloudState> | null;
    return value && isCloudAgent(value.id) && typeof value.ready === 'boolean' ? [{ id: value.id, ready: value.ready, problem: value.problem ?? null, environments: Array.isArray(value.environments) ? value.environments : [] }] : [];
  });
}

/** The computers that start `agent`'s cloud runs: the ones that can now first, then online ones (`cloudStarters`). */
export function cloudStarters(agent: CloudAgent, devices: readonly Device[]): CloudStarter[] {
  return devices
    .filter(startsCloudRuns)
    .map((device) => ({ id: device.id, name: device.name, online: device.online, folders: device.folders ?? [], state: cloudStates(device).find((row) => row.id === agent) ?? null }))
    .sort((a, b) => Number(b.state?.ready !== false) - Number(a.state?.ready !== false) || Number(b.online) - Number(a.online));
}

/** The cloud to switch to when the chosen agent has none: one a computer can start now, else Codex. */
export function suggestedCloudAgent(devices: readonly Device[]): CloudAgent {
  return CLOUD_AGENTS.find((agent) => cloudStarters(agent, devices).some((row) => row.state?.ready)) ?? 'codex';
}

/** The choices a cloud run sends: trimmed, without empty ones or those this agent does not take. */
export function cleanCloudPlace(agent: CloudAgent, place: CloudPlace): CloudPlace {
  const environment = agent === 'codex' ? place.environment?.trim() : '';
  const base = place.base?.trim();
  return { ...(environment ? { environment } : {}), ...(base ? { base } : {}), ...(agent === 'cursor-agent' ? { pullRequest: place.pullRequest !== false } : {}) };
}

// ---------- What keeps Assign from going ----------

export type BlockerField = 'task' | 'run-on' | 'place' | 'branch' | 'agent' | 'pull-request';

/** A branch name git accepts (`BRANCH_NAME` in shared-types). */
export const BRANCH_NAME = /^(?!-)(?!.*\.\.)(?!.*\/\/)(?!.*\/$)[A-Za-z0-9._/-]{1,200}$/;

/** Where to pair a computer from on the phone. */
const PAIR_HINT = 'Pair one first, from the account sheet: Pair a computer.';

/** Whether a paired computer's Ensemble opens pull requests into any branch (`capabilities.pullRequests` 2 or more). */
export function computerOpensPullRequests(capabilities: unknown): boolean {
  if (!capabilities || typeof capabilities !== 'object' || Array.isArray(capabilities)) return false;
  const version = (capabilities as { pullRequests?: unknown }).pullRequests;
  return typeof version === 'number' && version >= 2;
}

/** Why the server would refuse the run's pull request, in words, or null (`pullRequestNotices` + `pullRequestProblem` on the web). */
export function pullRequestBlocker(form: Pick<AssignForm, 'pullRequest' | 'place' | 'repo' | 'prBranch'>, device: Pick<Device, 'name' | 'capabilities'> | null): Blocker | null {
  if (!form.pullRequest) return null;
  const name = device?.name ?? 'your computer';
  if (device && !computerOpensPullRequests(device.capabilities)) return { text: `Ensemble on ${name} is too old to open pull requests. Update it there (ensemble update), then assign.`, field: 'pull-request' };
  if (form.place === 'fresh' && !form.repo.trim()) {
    return { text: device ? `A pull request needs a repository. Give its GitHub address, or pick a folder ${name} shares.` : 'A pull request needs a repository. Give its GitHub address.', field: 'place' };
  }
  const base = form.pullRequest.base.trim();
  if (base && !BRANCH_NAME.test(base)) return { text: `“${base.slice(0, 80)}” is not a branch name git accepts.`, field: 'pull-request' };
  const head = form.prBranch.trim();
  if (head && !BRANCH_NAME.test(head)) return { text: `“${head.slice(0, 80)}” is not a branch name git accepts.`, field: 'branch' };
  if (head && base && head === base) return { text: `A pull request cannot come from ${base} into itself. Name another branch for the run.`, field: 'branch' };
  return null;
}
export type Blocker = { text: string; field: BlockerField };

export type AssignContext = {
  /** Paired computers. */
  devices: readonly Device[];
  /** The chosen computer, or null for this server (or Ensemble alone). */
  device: Device | null;
  /** This Hub runs code itself (its operator only). */
  serverRunner: boolean;
  /** The coding agent doing the work (the choice, or the tier's), or null for Ensemble's own agent. */
  codeEngine: CodeEngine | null;
  /** The cloud picked under Runs on, and the computer that starts it. */
  cloudAgent: CloudAgent | null;
  starter: CloudStarter | null;
  /** The model as the computer listed it: only what it offers is sent. */
  view?: EngineModel;
  /** The profile's saved folder, unchanged: sent as its place, which a computer that is away refuses. */
  savedFolder?: RunPlace;
  /** The run is sandboxed (the switch is on and the computer and agent have one). */
  runSandboxed: boolean;
  /** A folder checked on this server: `ok` once it resolves. */
  folderCheck?: { ok: boolean; text: string } | null;
  /** The tier runs its tasks in its agent's cloud (Settings → Models): Auto on a computer says so. */
  tierCloud?: boolean;
  /** Settings and computers are still loading, or failed. */
  loading?: string | null;
};

export function assignKind(form: Pick<AssignForm, 'runOn'>, context: Pick<AssignContext, 'device' | 'codeEngine' | 'serverRunner' | 'savedFolder'>): 'research' | 'code' {
  return context.savedFolder || context.codeEngine || context.device || context.serverRunner ? 'code' : 'research';
}

/** The first thing that keeps Assign from going ahead, in words, and the field to fix. Null when it can go. */
export function assignBlocker(form: AssignForm, context: AssignContext): Blocker | null {
  if (context.loading) return { text: context.loading, field: 'run-on' };
  if (!form.taskId) return { text: 'Choose a task first.', field: 'task' };
  const device = context.device;
  const name = device?.name ?? 'your computer';
  if (form.target === 'cloud' && context.codeEngine && isCloudAgent(context.codeEngine)) {
    const offer = CLOUD_OFFERS[context.codeEngine];
    const starter = context.starter;
    if (!starter) return context.devices.length ? { text: `Update Ensemble on your computers to start ${offer.name}: run ensemble update there.`, field: 'run-on' } : { text: `${offer.name} starts from one of your computers. ${PAIR_HINT}`, field: 'run-on' };
    if (starter.state && !starter.state.ready) return { text: `${starter.name} cannot start ${offer.name} yet: ${(starter.state.problem ?? offer.needs).replace(/\.$/, '')}.`, field: 'run-on' };
    if (offer.where === 'folder' && !form.folderLabel) return { text: `${offer.name} starts from a folder on ${starter.name} whose branch is on GitHub. Choose it.`, field: 'place' };
    if (form.repo.trim() && !/^([\w.-]+\/[\w.-]+|https:\/\/github\.com\/[\w.-]+\/[\w.-]+(\.git)?\/?)$/.test(form.repo.trim())) return { text: 'Give the repository as owner/repo or its GitHub link.', field: 'place' };
    return null;
  }
  const savedPlace = Boolean(context.savedFolder);
  if (savedPlace && form.runOn !== SERVER && !device) return { text: "This profile's computer is no longer paired. Choose another computer.", field: 'run-on' };
  if (savedPlace && device && !device.online) return { text: `${name} is offline. Open Ensemble there before assigning.`, field: 'run-on' };
  if (savedPlace && device && form.folderLabel && !(device.folders ?? []).includes(form.folderLabel)) return { text: `${name} no longer shares “${form.folderLabel}”. Choose the folder again.`, field: 'place' };
  if (context.codeEngine && !device) {
    const agent = providerLabel(context.codeEngine);
    return context.devices.length
      ? { text: `${agent} runs on one of your computers. Choose it under Runs on.`, field: 'run-on' }
      : { text: `${agent} runs on one of your computers with your own sign-in. ${PAIR_HINT}`, field: 'run-on' };
  }
  if (assignKind(form, context) !== 'code') return null;
  if (!context.serverRunner && !device) {
    return context.devices.length ? { text: 'Choose the computer it runs on.', field: 'run-on' } : { text: `Code runs on one of your computers. ${PAIR_HINT}`, field: 'run-on' };
  }
  if (form.place === 'continue' && !form.continueFrom) return { text: 'Choose the earlier task to continue.', field: 'place' };
  if (form.place === 'folder' && device && !form.folderLabel) {
    return (device.folders ?? []).length ? { text: `Choose a folder ${name} has shared.`, field: 'place' } : { text: `${name} has not shared a folder yet. Choose a folder to share.`, field: 'place' };
  }
  if (form.place === 'folder' && !device && !context.folderCheck?.ok) {
    return { text: context.folderCheck && !context.folderCheck.ok ? context.folderCheck.text : form.folder.trim() ? 'Checking the folder…' : 'Choose the folder it works in.', field: 'place' };
  }
  const pr = pullRequestBlocker(form, device);
  if (pr) return pr;
  if (!form.pullRequest && form.branchMode !== 'as-is' && !form.branch.trim()) return { text: form.branchMode === 'new' ? 'Name the new branch.' : 'Name the branch to use.', field: 'branch' };
  return null;
}

// ---------- The request ----------

/** The body of `POST /api/agent/assign` from the custom form, as the web's Assign sends it. */
export function assignInput(form: AssignForm, context: AssignContext): Record<string, unknown> {
  const device = context.device;
  const named = form.agent;
  const engineRun = named && isCodeEngine(named.provider);
  if (form.target === 'cloud' && context.cloudAgent) {
    const agent = context.cloudAgent;
    return {
      taskId: form.taskId,
      kind: 'code',
      instructions: form.instructions,
      ...(engineRun ? engineAssign(agent, { model: named.model, effort: named.effort, context: named.context, fast: named.fast }, context.view) : { engine: agent }),
      markDone: agent === 'claude-code' ? false : form.markDone,
      deviceId: form.runOn,
      target: 'cloud',
      cloud: cleanCloudPlace(agent, form.cloudPlace),
      ...(form.repo.trim() && CLOUD_OFFERS[agent].where !== 'folder' ? { repoUrl: form.repo.trim() } : {}),
      ...(form.folderLabel ? { folderLabel: form.folderLabel } : {}),
    };
  }
  const kind = assignKind(form, context);
  const prOn = kind === 'code' && form.pullRequest !== null;
  const input: Record<string, unknown> = {
    taskId: form.taskId,
    kind,
    instructions: form.instructions,
    ...(named
      ? engineRun
        ? engineAssign(named.provider as CodeEngine, { model: named.model, effort: named.effort, context: named.context, fast: named.fast }, context.view)
        : { engine: 'ensemble', provider: named.provider, model: named.model, ...(named.effort !== 'default' ? { reasoningEffort: named.effort } : {}) }
      : { engine: 'ensemble' }),
    // On the computer, as chosen here: the server would otherwise follow a tier set to run in its agent's cloud.
    ...(!named && context.tierCloud ? { target: 'computer' } : {}),
    markDone: form.markDone,
    ...(clampLimit('maxMinutes', form.maxMinutes) ? { maxMinutes: clampLimit('maxMinutes', form.maxMinutes) } : {}),
    ...(clampLimit('maxToolCalls', form.maxToolCalls) ? { maxToolCalls: clampLimit('maxToolCalls', form.maxToolCalls) } : {}),
    ...(clampLimit('maxTurns', form.maxTurns) ? { maxTurns: clampLimit('maxTurns', form.maxTurns) } : {}),
    network: form.network,
    ...(form.toolsOff.length ? { toolsOff: form.toolsOff } : {}),
  };
  if (kind === 'code') {
    const pr = form.pullRequest;
    Object.assign(input, {
      mode: form.mode,
      // A computer or agent without a sandbox would refuse a sandboxed run; it runs directly, with Ensemble judging each call.
      sandbox: context.runSandboxed,
      delivery: prOn ? 'commit' : form.delivery,
      askBeforePublish: form.mode === 'unattended' ? false : form.askFirst,
      // A pull request's branch is new, made from its base; empty: Ensemble names it.
      branchMode: prOn ? (form.prBranch.trim() ? 'new' : 'as-is') : form.branchMode,
      ...(prOn ? (form.prBranch.trim() ? { branch: form.prBranch.trim() } : {}) : form.branchMode === 'as-is' ? {} : { branch: form.branch.trim() }),
      ...(prOn && pr ? { pullRequest: { base: pr.base.trim(), merge: pr.merge }, network: true } : {}),
      ...(prOn && form.place === 'fresh' && form.repo.trim() ? { repoUrl: form.repo.trim() } : {}),
      ...(form.place === 'continue' ? { continueFromJobId: form.continueFrom } : {}),
      ...(form.place === 'fresh' && form.newSession ? { newSession: true } : {}),
      ...(form.outside ? { outsideAccess: form.outside } : {}),
      // The profile's team goes where one can work: a coding agent on a computer, in a folder chosen under Where it works.
      ...(teamWorks(form, context) ? { team: form.team, ...(form.folder ? { folder: form.folder } : {}) } : {}),
    });
    if (device) {
      // Only the profile's saved folder, unchanged, goes as its place; a folder picked here is a one-off choice.
      Object.assign(input, {
        useCredentials: false,
        ...(form.place === 'folder' ? (context.savedFolder ? { place: context.savedFolder } : form.folderLabel ? { folderLabel: form.folderLabel } : {}) : {}),
        ...(form.secrets.length ? { secrets: form.secrets } : {}),
      });
    } else {
      Object.assign(input, { useCredentials: form.credentials, ...(form.place === 'folder' ? { folder: form.folder } : {}) });
    }
  }
  if (device) input.deviceId = device.id;
  return input;
}

/** A team can lead this run (`assignTeamBlock` on the web, in short): its own coding agent on a computer, not in a cloud, in a chosen folder. */
export function teamWorks(form: Pick<AssignForm, 'team' | 'place' | 'pullRequest' | 'folder'>, context: Pick<AssignContext, 'device' | 'codeEngine'>): boolean {
  return Boolean(form.team?.on && form.team.roleIds.length && context.device && context.codeEngine && form.place === 'folder' && form.folder.trim() && !form.pullRequest);
}

// ---------- One tap on a profile (Quick assign) ----------

/** Why a saved place cannot run (`runPlaceProblem`). */
export function runPlaceProblem(place: RunPlace | undefined, deviceId: string | null, computer: Pick<Device, 'name' | 'online' | 'folders'> | null): string | null {
  if (deviceId && !computer) return "This profile's computer is no longer paired. Choose another computer.";
  if (place?.kind !== 'folder') return null;
  if (!deviceId) return place.path ? null : 'Choose the folder again on the computer where this profile runs.';
  if (!computer!.online) return `${computer!.name} is offline. Open Ensemble there before assigning.`;
  if (!(computer!.folders ?? []).includes(place.label)) return `${computer!.name} no longer shares “${place.label}”. Choose the folder again.`;
  return null;
}

/** The body for a profile as it is (`quickAssignInput` on the web). */
export function quickAssignInput(taskId: string, profile: RunProfile, now: number = Date.now()): Record<string, unknown> {
  const engine = profile.engine;
  const model = profile.model.trim();
  const [provider, modelId] = model.includes('::') ? model.split('::', 2) : [undefined, model];
  return {
    taskId,
    ...(engine === 'ensemble' || !isCodeEngine(engine)
      ? { engine: 'ensemble', ...(model ? { ...(provider ? { provider } : {}), model: modelId } : {}), ...(model && profile.effort !== 'default' ? { reasoningEffort: profile.effort } : {}) }
      : engineAssign(engine, { model, effort: profile.effort, context: profile.context, fast: profile.fast })),
    instructions: profile.instructions,
    markDone: profile.markDone,
    network: profile.network,
    ...(profile.deviceId ? { deviceId: profile.deviceId } : {}),
    ...(profile.place ? { place: profile.place } : {}),
    ...(profile.maxMinutes ? { maxMinutes: profile.maxMinutes } : {}),
    ...(profile.maxToolCalls ? { maxToolCalls: profile.maxToolCalls } : {}),
    ...(profile.maxTurns ? { maxTurns: profile.maxTurns } : {}),
    branchMode: profile.branchMode,
    ...(profile.branchMode === 'new' ? { branch: `ensemble/task-${taskId.slice(0, 8)}-${now.toString(36)}` } : {}),
    delivery: profile.delivery,
    askBeforePublish: profile.askBeforePublish,
    mode: profile.mode,
    sandbox: profile.sandbox,
    useCredentials: profile.useCredentials,
    ...(profile.secrets?.length ? { secrets: profile.secrets } : {}),
    ...(profile.toolsOff?.length ? { toolsOff: profile.toolsOff } : {}),
    ...(profile.team?.on && profile.team.roleIds.length && profileLeadsTeam(profile) ? { team: profile.team } : {}),
    ...(profile.pullRequest ? { pullRequest: { base: profile.pullRequest.base, merge: profile.pullRequest.merge }, delivery: 'commit', network: true } : {}),
  };
}

/** A profile can lead a team only with its own coding agent on a computer, or Ensemble's agent on the tier (`profileLeadsTeam`). */
function profileLeadsTeam(profile: RunProfile): boolean {
  return (profile.engine === 'ensemble' && !profile.model.trim()) || (isCodeEngine(profile.engine) && profile.target !== 'cloud');
}

/**
 * Where a profile tap goes (`quickAssignTask` on the web): the profile's computer; else, unless it works in a
 * saved folder here or this server runs Ensemble's agent, an online paired computer (then the first).
 * Throws the reason in words when it cannot go.
 */
export function quickAssignBody(taskId: string, profile: RunProfile, devices: readonly Device[], serverRunner: boolean, now: number = Date.now()): Record<string, unknown> {
  const input = quickAssignInput(taskId, profile, now);
  const problem = runPlaceProblem(profile.place, profile.deviceId, devices.find((device) => device.id === profile.deviceId) ?? null);
  if (problem) throw new Error(problem);
  if (!input.deviceId && profile.place?.kind !== 'folder' && (!serverRunner || input.engine !== 'ensemble')) {
    const device = devices.find((row) => row.online) ?? devices[0];
    if (device) {
      input.deviceId = device.id;
      input.useCredentials = false;
    } else if (input.engine !== 'ensemble') {
      throw new Error('Pair a computer to run your own coding agent: from the account sheet, Pair a computer.');
    }
  }
  return input;
}

// ---------- A New thread's first message (the web's Code tab composer) ----------

export type ThreadTurn = {
  choice: AgentChoice;
  view?: EngineModel;
  deviceId: string;
  folder: string | null;
  mode: RunMode;
  /** The run profile the thread starts from: its sandbox, internet, git, limits, secrets, apps and instructions. */
  profile: RunProfile;
  /** The roles the thread works with as a team (the Team row); left out: none. */
  team?: { on: boolean; roleIds: readonly string[] } | null;
  /** The thread's skills choice (the Skills row); left out: the profile's. */
  skills?: ThreadSkills | null;
};

/** The body of `POST /api/agent/assign` for a thread's first message (`taskId` added once the thread exists). */
export function threadTurnInput(turn: ThreadTurn, instructions: string): Record<string, unknown> {
  const { profile } = turn;
  const engine = turn.choice.provider as CodeEngine;
  return {
    kind: 'code',
    ...engineAssign(engine, { model: turn.choice.model, effort: turn.choice.effort, context: turn.choice.context, fast: turn.choice.fast }, turn.view),
    instructions,
    ...(turn.folder ? { folder: turn.folder } : {}),
    deviceId: turn.deviceId,
    useCredentials: false,
    chat: true,
    surface: 'code',
    branchMode: 'as-is',
    markDone: false,
    mode: turn.mode,
    sandbox: profile.sandbox,
    network: profile.network,
    delivery: profile.delivery,
    askBeforePublish: profile.askBeforePublish,
    ...(profile.maxMinutes ? { maxMinutes: profile.maxMinutes } : {}),
    ...(profile.maxToolCalls ? { maxToolCalls: profile.maxToolCalls } : {}),
    ...(profile.maxTurns ? { maxTurns: profile.maxTurns } : {}),
    ...(profile.secrets?.length ? { secrets: profile.secrets } : {}),
    ...(profile.toolsOff?.length ? { toolsOff: profile.toolsOff } : {}),
    ...(profile.instructions.trim() ? { profileInstructions: profile.instructions.trim() } : {}),
    // A new thread starts with its profile's skills unless the Skills row chose otherwise (the web's composer).
    ...(threadSkillsFor(turn) ? { threadSkills: threadSkillsFor(turn) } : {}),
    // Every turn says its team, off included, so the thread reads it back as it was.
    ...(turn.team ? { team: { on: turn.team.on, roleIds: [...turn.team.roleIds] } } : {}),
  };
}

/** A new thread's skills: the Skills row's choice, else its profile's; null when it changes nothing. */
export function threadSkillsFor(turn: Pick<ThreadTurn, 'skills' | 'profile'>): ThreadSkills | null {
  return keptThreadSkills(turn.skills !== undefined ? turn.skills : (turn.profile.skills ?? null));
}
