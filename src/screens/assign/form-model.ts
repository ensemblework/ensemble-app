import { useEffect, useState } from 'react';

import { resolveServerFolder, useEarlierRuns } from '@/api/hub/assign';
import {
  SERVER,
  assignBlocker,
  assignInput,
  assignKind,
  cloudStarters,
  formFromProfile,
  isCloudAgent,
  profileFieldsFromForm,
  suggestedCloudAgent,
  type AssignContext,
  type AssignForm,
} from '@/api/hub/assign-rules';
import type { Device } from '@/api/hub/devices';
import { computerRuns, engineSandboxes, isCodeEngine, modelOf, pickerEngineModel, providerLabel, type AgentChoice, type CodeEngine } from '@/api/hub/models-view';
import { differs, profileAgent, type RunProfile } from '@/api/hub/run-profiles';

import { agentsFor, autoText, planComputer, type AssignData } from './data';

/** What a computer reported about its own sandbox (never a path). */
type SandboxInfo = { mechanism?: string; osSandbox?: boolean; setupNeeded?: boolean };

const SANDBOX_NAME: Record<string, string> = {
  seatbelt: 'macOS sandbox',
  bubblewrap: 'Linux sandbox (bubblewrap)',
  landlock: 'Linux sandbox (Landlock)',
  windows: 'Windows sandbox',
};

function caps(device: Device | null): Record<string, unknown> {
  const value = device?.capabilities;
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** The commands that sign each agent in on the computer, for the "not signed in" note. */
const SIGN_IN: Partial<Record<CodeEngine, string>> = {
  'claude-code': 'claude auth login',
  codex: 'codex login',
  'cursor-agent': 'cursor-agent login',
  'copilot-cli': 'copilot login',
  'grok-cli': 'grok login',
  opencode: 'opencode auth login',
  'kimi-code': 'kimi login',
};

/**
 * The custom Assign form (step 2): its state, started from a profile, and everything the web's dialog
 * derives from it (where it runs, the agent's cloud, the sandbox, what keeps it from going, the request).
 */
export function useCustomForm(data: AssignData, start: { profile: RunProfile; taskId: string }) {
  const [state, setForm] = useState<AssignForm>(() => formFromProfile(start.profile, start.taskId, profileAgent(start.profile)));
  const patch = (next: Partial<AssignForm>) => setForm((current) => ({ ...current, ...next }));
  // Runs on chosen here: until then, where the run goes follows the profile, the agent and the tier.
  const [runOnPicked, setRunOnPicked] = useState(false);
  const [folderCheck, setFolderCheck] = useState<{ ok: boolean; text: string } | null>(null);

  const devices = data.runners.data?.devices ?? [];
  const serverRunner = data.runners.data?.serverRunner === true;
  const settings = data.settings.data;
  const catalog = data.catalog.data;
  const computers = data.subscriptions.data;

  // Auto's agent (the task's tier), named against the plans of the computer the form names so far.
  const namedDevice = devices.find((row) => row.id === state.runOn) ?? null;
  const tierAgents = agentsFor({ catalog, computers }, namedDevice);
  const auto = autoText(settings, data.complexity, tierAgents);
  const tier = settings?.tiers[data.complexity];
  const effective: AgentChoice | null = state.agent ?? auto.choice;
  const codeEngine: CodeEngine | null = effective && isCodeEngine(effective.provider) ? effective.provider : null;
  const cloudEngine = codeEngine && isCloudAgent(codeEngine) ? codeEngine : null;
  const starters = cloudEngine ? cloudStarters(cloudEngine, devices) : [];
  const tierCloud = !state.agent && Boolean(tier?.cloud) && Boolean(cloudEngine) && starters.length > 0;
  // Auto with a tier that runs in its agent's cloud: the cloud, until Runs on is chosen here. Another agent without one: its computer.
  const target: AssignForm['target'] = cloudEngine && (state.target === 'cloud' || (tierCloud && !runOnPicked)) ? 'cloud' : 'computer';
  const cloudPick = target === 'cloud' ? cloudEngine : null;
  const cloudAgent = cloudPick && starters.length ? cloudPick : null;

  // A coding agent runs on a computer: the one that has it signed in, else an online one, else the first.
  const computerFor = (engine: CodeEngine | null): string | null => {
    const rows = devices.filter((row) => !engine || computerRuns(engine, row.capabilities));
    const signedIn = engine ? computers?.find((row) => row.online && row.agents.some((agent) => agent.id === engine && agent.signedIn !== false) && rows.some((d) => d.id === row.id)) : undefined;
    return signedIn?.id ?? rows.find((row) => row.online)?.id ?? rows[0]?.id ?? devices.find((row) => row.online)?.id ?? devices[0]?.id ?? null;
  };
  const serverAllowed = serverRunner || !codeEngine;
  const savedProfile = settings?.runProfiles.find((row) => row.id === state.profileId);
  const savedFolder = savedProfile?.place?.kind === 'folder' ? savedProfile.place : undefined;
  const usesSavedFolder = Boolean(
    savedFolder && state.place === 'folder' && state.runOn === (savedProfile?.deviceId ?? SERVER) && (savedProfile?.deviceId ? state.folderLabel === savedFolder.label : state.folder === (savedFolder.path ?? '')),
  );

  // Where it runs (the web's effects, derived): the starter that can start a cloud run; this server when it runs code,
  // else a paired computer, Ensemble alone (research and writing) when chosen or when there is none.
  const starterNamed = cloudAgent ? (starters.find((row) => row.id === state.runOn) ?? null) : null;
  const starter = cloudAgent ? (starterNamed ?? starters.find((row) => row.state?.ready !== false && row.online) ?? starters[0] ?? null) : null;
  let runOn = state.runOn;
  if (starter) runOn = starter.id;
  else if (data.runners.data && !usesSavedFolder) {
    if (runOn === SERVER && (!serverAllowed || (!runOnPicked && !serverRunner && devices.length))) runOn = computerFor(codeEngine) ?? SERVER;
    else if (runOn !== SERVER && !devices.some((row) => row.id === runOn)) runOn = serverRunner ? SERVER : (computerFor(codeEngine) ?? SERVER);
  }
  const device = devices.find((row) => row.id === runOn) ?? null;

  const kind = assignKind({ runOn }, { device, codeEngine, serverRunner, savedFolder: usesSavedFolder ? savedFolder : undefined });
  const codeRun = kind === 'code';
  const earlier = useEarlierRuns(device?.id ?? null, state.taskId, codeRun && state.place === 'continue' && (device !== null || serverRunner));
  // With none chosen, this task's own latest run is, as carrying it on is the usual reason to continue.
  const continueFrom =
    state.place === 'continue' && earlier.data && !(state.continueFrom && earlier.data.some((row) => row.jobId === state.continueFrom))
      ? ((state.taskId ? earlier.data.find((row) => row.taskId === state.taskId) : undefined)?.jobId ?? '')
      : state.continueFrom;

  const form: AssignForm = { ...state, runOn, target, continueFrom };

  // A path typed for this server is checked once typing pauses.
  useEffect(() => {
    if (form.place !== 'folder' || device || !form.folder.trim() || folderCheck) return;
    let live = true;
    const path = form.folder;
    const timer = setTimeout(() => {
      void resolveServerFolder(path).then((result) => {
        if (!live) return;
        setFolderCheck({ ok: result.ok, text: result.text });
        if (result.ok && result.path !== path) setForm((current) => ({ ...current, folder: result.path }));
      });
    }, 500);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [form.place, form.folder, device, folderCheck]);

  const agents = agentsFor({ catalog, computers }, device);
  const chosenModel = modelOf(agents, effective);
  const reportedAgent = codeEngine ? (planComputer(computers, device)?.agents.find((row) => row.id === codeEngine) ?? null) : null;
  const where = device?.name ?? 'this server';

  const sandboxInfo = (caps(device).sandboxInfo ?? null) as SandboxInfo | null;
  const acceptsWeb = caps(device).acceptWebApprovals !== false;
  const engineUnsandboxed = Boolean(codeEngine && !engineSandboxes(codeEngine, device?.platform ?? null));
  const runSandboxed = form.sandbox && !engineUnsandboxed && (device ? sandboxInfo?.osSandbox !== false : true);
  const sandboxNote = device
    ? sandboxInfo?.osSandbox === false
      ? sandboxInfo.setupNeeded
        ? `Not set up on ${device.name}: run \`ensemble sandbox setup\` there once.`
        : `None on ${device.name}: runs directly.`
      : sandboxInfo?.mechanism
        ? (SANDBOX_NAME[sandboxInfo.mechanism] ?? sandboxInfo.mechanism)
        : null
    : null;
  const sandboxSwitch = device ? sandboxInfo?.osSandbox !== false && acceptsWeb : true;

  const view = pickerEngineModel(chosenModel);
  const context: AssignContext = {
    devices,
    device,
    serverRunner,
    codeEngine,
    cloudAgent,
    starter,
    view,
    savedFolder: usesSavedFolder ? savedFolder : undefined,
    runSandboxed,
    folderCheck,
    tierCloud,
    loading: data.failed ? data.failed.message : data.loading,
  };
  const blocker = assignBlocker(form, context);
  const activeProfile = data.profiles.find((row) => row.id === form.profileId) ?? null;
  // Auto's tier running in its cloud is the tier's choice, not the profile's: only a cloud picked here is saved.
  const fields = profileFieldsFromForm({ ...form, target: state.target === 'cloud' ? target : 'computer' }, { device, base: savedProfile ?? null, cloudAgent: state.target === 'cloud' ? cloudPick : null });
  const modified = activeProfile ? differs(activeProfile, fields) : false;

  /** Agent-side notes under the Agent field: too old to run it, not signed in, or something to look at. */
  const agentNote: string | null =
    codeEngine && device && !computerRuns(codeEngine, device.capabilities)
      ? `Ensemble on ${where} is too old to run ${providerLabel(codeEngine)}. Update it there (ensemble update), then assign.`
      : codeEngine && reportedAgent?.signedIn === false
        ? `${providerLabel(codeEngine)} is not signed in on ${where}${SIGN_IN[codeEngine] ? `: run ${SIGN_IN[codeEngine]} there` : ''}.`
        : codeEngine && reportedAgent?.problem
          ? reportedAgent.problem
          : engineUnsandboxed && codeEngine && form.sandbox
            ? `${providerLabel(codeEngine)} has no OS sandbox Ensemble can turn on there, so it runs directly. Ensemble still judges every command, edit and fetch it makes.`
            : null;

  const pickAgent = (next: AgentChoice | null) => {
    const engine = next ? (isCodeEngine(next.provider) ? next.provider : null) : auto.choice && isCodeEngine(auto.choice.provider) ? auto.choice.provider : null;
    // Keep where it runs as shown now; a coding agent moves off this server to a computer that has it, and an agent with no cloud back to its computer.
    patch({
      agent: next,
      runOn: engine && form.runOn === SERVER && !serverRunner ? (computerFor(engine) ?? SERVER) : form.runOn,
      ...(engine && isCloudAgent(engine) ? {} : { target: 'computer' as const }),
    });
  };
  const pickRunOn = (id: string) => {
    setRunOnPicked(true);
    setFolderCheck(null);
    if (id === 'agent-cloud') {
      // Another agent has no cloud: switch to one that does, on its default model.
      const next = cloudEngine ?? suggestedCloudAgent(devices);
      const from = cloudStarters(next, devices);
      const pick = from.find((row) => row.state?.ready !== false && row.online) ?? from[0];
      patch({ target: 'cloud', ...(cloudEngine ? {} : { agent: { provider: next, model: '', effort: 'default' } }), ...(pick ? { runOn: pick.id } : {}), folderLabel: '', folder: '' });
      return;
    }
    patch({ target: 'computer', runOn: id, folderLabel: '', folder: '' });
  };
  const applyProfile = (profile: RunProfile) => {
    setForm(formFromProfile(profile, state.taskId, profileAgent(profile)));
    setRunOnPicked(false);
    setFolderCheck(null);
  };

  return {
    form,
    patch,
    setFolderCheck,
    devices,
    serverRunner,
    device,
    agents,
    auto,
    effective,
    chosenModel,
    codeEngine,
    cloudEngine,
    cloudPick,
    cloudAgent,
    starters,
    starter,
    usesSavedFolder,
    kind,
    codeRun,
    earlier,
    folderCheck,
    acceptsWeb,
    runSandboxed,
    sandboxNote,
    sandboxSwitch,
    blocker,
    activeProfile,
    fields,
    modified,
    agentNote,
    pickAgent,
    pickRunOn,
    applyProfile,
    request: () => assignInput(form, context),
  };
}

export type CustomForm = ReturnType<typeof useCustomForm>;
