/**
 * Mock data for Assign, run profiles, the model picker and folder browsing (`EXPO_PUBLIC_USE_MOCKS=1`).
 * Shapes follow `apps/hub-api/src` (`/api/subscriptions`, `/api/models`, `/api/settings`,
 * `/api/agent/earlier-runs`, `/api/tools`, the Code relay's `/api/code/browse`).
 * The computer is `dev-home` ("Akash's-HomeServer") from `src/mocks/agents.ts`.
 */

const copilotModels = [
  {
    id: 'gpt-6.1-sol',
    label: 'GPT-6.1 Sol',
    isDefault: true,
    efforts: ['low', 'medium', 'high', 'xhigh'],
    defaultEffort: 'medium',
    contexts: [
      { id: 'default', label: 'Standard (200K)', tokens: 200_000 },
      { id: 'long_context', label: 'Long context (922K)', tokens: 922_000 },
    ],
    cost: 'medium cost',
  },
  { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', efforts: ['low', 'medium', 'high'], defaultEffort: 'medium', contexts: [{ id: 'default', label: 'Standard (400K)', tokens: 400_000 }], cost: 'low cost' },
  { id: 'mai-code-2', label: 'MAI Code 2', efforts: ['low', 'medium', 'high'], contexts: [{ id: 'default', label: 'Standard (256K)', tokens: 256_000 }], cost: '1× premium requests' },
  {
    id: 'claude-opus-5.5',
    label: 'Claude Opus 5.5',
    efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
    contexts: [
      { id: 'default', label: 'Standard (200K)', tokens: 200_000 },
      { id: 'long_context', label: 'Long context (1M)', tokens: 1_000_000 },
    ],
    cost: '3× premium requests',
  },
];

const claudeModels = [
  { id: 'default', label: "Your plan's default", isDefault: true },
  { id: 'claude-opus-5-5', label: 'Opus 5.5', aliases: ['opus'], efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium', contexts: [{ id: 'default', label: '1M', tokens: 1_000_000 }], fast: 'on' },
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5', aliases: ['sonnet'], efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'high', contexts: [{ id: 'default', label: '1M', tokens: 1_000_000 }] },
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5', aliases: ['haiku'], efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium', contexts: [{ id: 'default', label: '1M', tokens: 1_000_000 }] },
  { id: 'claude-fable-5-1', label: 'Claude Fable 5.1', aliases: ['fable'], efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium', contexts: [{ id: 'default', label: '1M', tokens: 1_000_000 }] },
];

const codexModels = [
  { id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol', isDefault: true, efforts: ['minimal', 'low', 'medium', 'high', 'xhigh'], defaultEffort: 'medium', contexts: [{ id: 'default', label: '400K', tokens: 400_000 }], cost: 'high cost', fast: 'priority' },
  { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', efforts: ['low', 'medium', 'high'], defaultEffort: 'medium', contexts: [{ id: 'default', label: '400K', tokens: 400_000 }], cost: 'medium cost' },
  { id: 'gpt-6-luna', label: 'GPT-6 Luna', efforts: ['low', 'medium', 'high'], contexts: [{ id: 'default', label: '272K', tokens: 272_000 }], cost: 'low cost' },
];

export const mockSubscriptions = {
  computers: [
    {
      id: 'dev-home',
      name: "Akash's-HomeServer",
      platform: 'linux',
      local: false,
      online: true,
      agents: [
        { id: 'copilot-cli', via: 'cli', signedIn: true, plan: 'business', account: 'akash', models: copilotModels, checkedAt: '2026-12-05T09:00:00.000Z' },
        { id: 'claude-code', via: 'cli', signedIn: true, plan: 'max', models: claudeModels, typedModels: true, checkedAt: '2026-12-05T09:00:00.000Z' },
        { id: 'codex', via: 'cli', signedIn: true, plan: 'pro', models: codexModels, checkedAt: '2026-12-05T09:00:00.000Z' },
        { id: 'cursor-agent', via: 'cli', signedIn: true, models: [{ id: 'auto', label: 'Auto', isDefault: true }], checkedAt: '2026-12-05T09:00:00.000Z' },
      ],
    },
    { id: 'dev-mac', name: "Akash's MacBook", platform: 'darwin', local: false, online: false, agents: [] },
  ],
  preferred: null,
};

export const mockModelCatalog = {
  providers: [
    { provider: 'ensemble', available: true, models: ['gemini-3.5-flash', 'gpt-6-mini'], cheapest: 'gemini-3.5-flash', source: 'included', chat: true, meta: { 'gpt-6-mini': { efforts: ['low', 'medium', 'high'] } } },
    { provider: 'openai', available: false, models: [], source: 'none', chat: true },
  ],
};

type MockProfile = Record<string, unknown> & { id: string };

let profiles: MockProfile[] = [
  {
    id: 'p-ensemblework',
    name: 'EnsembleWork',
    kind: 'code',
    deviceId: 'dev-home',
    engine: 'copilot-cli',
    model: 'gpt-6.1-sol',
    effort: 'xhigh',
    context: 'long_context',
    branchMode: 'as-is',
    delivery: 'push',
    askBeforePublish: false,
    mode: 'review',
    sandbox: false,
    useCredentials: false,
    network: true,
    markDone: true,
    maxMinutes: null,
    maxToolCalls: null,
    maxTurns: null,
    instructions: '',
    pullRequest: null,
  },
  {
    id: 'p-claude-review',
    name: 'Claude, asks first',
    kind: 'code',
    deviceId: 'dev-home',
    place: { kind: 'folder', label: 'ensemble', path: '~/code/ensemble' },
    engine: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    branchMode: 'as-is',
    delivery: 'commit',
    askBeforePublish: true,
    mode: 'ask',
    sandbox: false,
    useCredentials: false,
    network: true,
    markDone: true,
    maxMinutes: null,
    maxToolCalls: null,
    maxTurns: null,
    instructions: '',
    pullRequest: null,
  },
];
let defaultRunProfileId: string | null = 'p-ensemblework';

/** The settings as `GET /api/settings` answers, with the profiles saved so far in this session. */
export function mockAssignSettings() {
  return {
    settings: {
      runProfiles: profiles,
      defaultRunProfileId,
      orchestration: { defaultExecution: 'direct', sandboxNetwork: true, outsideAccess: 'read' },
      models: {
        easy: { provider: 'ensemble', model: 'gemini-3.5-flash', effort: 'default' },
        medium: { provider: 'claude-code', model: 'claude-sonnet-5-5', effort: 'high' },
        high: { provider: 'claude-code', model: 'claude-opus-5-5', effort: 'high' },
        max: { provider: 'claude-code', model: 'claude-opus-5-5', effort: 'max' },
      },
    },
  };
}

export function saveMockAssignSettings(patch: { runProfiles?: unknown[]; defaultRunProfileId?: string | null }) {
  if (patch.runProfiles) profiles = patch.runProfiles as MockProfile[];
  if (patch.defaultRunProfileId !== undefined) defaultRunProfileId = patch.defaultRunProfileId;
  return mockAssignSettings();
}

export function mockAssignTask(taskId: string) {
  return { id: taskId, title: taskId === 't-board-columns' ? 'Board columns swipe' : 'Fix the flaky sync test', complexity: 'medium', projectId: null };
}

export function mockEarlierRuns(taskId: string) {
  return [
    { jobId: 'j-board', taskId, title: 'Board columns swipe', status: 'succeeded', folder: '~/code/ensemble-app', branch: 'feat/board-columns', createdAt: '2026-12-04T10:00:00.000Z' },
    { jobId: 'j-sync', taskId: 't-sync', title: 'Retry calendar sync', status: 'failed', folder: '~/code/ensemble', branch: 'fix/sync-retry', createdAt: '2026-12-03T10:00:00.000Z' },
  ];
}

export const mockToolCatalog = {
  apps: [
    { key: 'google', name: 'Google Workspace', source: 'connector', tools: [{ name: 'gmail_search', title: 'Search mail' }, { name: 'gmail_send', title: 'Send mail' }] },
    { key: 'github', name: 'GitHub', source: 'connector', tools: [{ name: 'issues', title: 'Issues' }] },
    { key: 'linear', name: 'Linear', source: 'connector', tools: [{ name: 'issues', title: 'Issues' }] },
  ],
};

const HOME = '/home/akash';
const tree: Record<string, { name: string; repo?: boolean; trusted?: boolean }[]> = {
  [HOME]: [{ name: 'code' }, { name: 'Desktop' }, { name: 'Documents' }, { name: 'notes', repo: true }],
  [`${HOME}/code`]: [
    { name: 'ensemble', repo: true, trusted: true },
    { name: 'ensemble-app', repo: true, trusted: true },
    { name: 'node-brain-lab', repo: true },
    { name: 'scratch' },
  ],
  [`${HOME}/code/scratch`]: [{ name: 'tries', repo: false }],
};

/** `GET /api/code/browse?path=` on the mock computer. */
export function mockBrowse(path: string | null) {
  const at = path ?? `${HOME}/code`;
  const entries = (tree[at] ?? []).map((row) => ({ name: row.name, path: `${at}/${row.name}`, repo: Boolean(row.repo), trusted: Boolean(row.trusted) }));
  const parts = at.split('/').filter(Boolean);
  return {
    places: [
      { kind: 'home', name: 'Home', path: HOME },
      { kind: 'projects', name: 'code', path: `${HOME}/code` },
      { kind: 'desktop', name: 'Desktop', path: `${HOME}/Desktop` },
      { kind: 'workspace', name: 'Ensemble workspace', path: `${HOME}/.ensemble/workspace` },
    ],
    folder: {
      path: at,
      name: parts.at(-1) ?? at,
      parent: at === HOME ? null : `/${parts.slice(0, -1).join('/')}`,
      entries,
      more: 0,
      repo: at.endsWith('ensemble') || at.endsWith('ensemble-app'),
      trusted: at.startsWith(`${HOME}/code/ensemble`),
      why: at === HOME ? 'Your home folder is too broad. Choose a folder in it.' : null,
    },
  };
}
