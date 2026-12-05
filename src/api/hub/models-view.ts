import type { ModelCatalog, ModelContext, SubscriptionAgent, SubscriptionComputer } from './models';
import { parseAgents } from './models';

/**
 * Pure helpers for choosing who does the work, as the web's agent picker, thinking picker and Assign
 * build them (`apps/hub-web/components/agent/agent-picker.tsx`, `lib/engine-models.ts`,
 * `packages/shared-types/src/model-efforts.ts`). Shared by Assign, New thread, run profiles and the
 * small model chips the Agents thread can show.
 */

export const EFFORT_LEVELS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'] as const;
export type EffortLevel = (typeof EFFORT_LEVELS)[number];

export const EFFORT_LABEL: Record<EffortLevel, string> = {
  none: 'Off',
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
  max: 'Max',
  ultra: 'Ultra',
};

/** Lowest first, known names only, no repeats. */
export function orderLevels(values: readonly string[]): EffortLevel[] {
  const wanted = new Set(values.map((value) => value.trim().toLowerCase()));
  return EFFORT_LEVELS.filter((level) => wanted.has(level));
}

export function effortName(level: string): string {
  return EFFORT_LABEL[level as EffortLevel] ?? level;
}

/** The coding agents a paired computer runs with the person's own sign-in (`CODE_ENGINES`). */
export const CODE_ENGINES = ['claude-code', 'codex', 'cursor-agent', 'copilot-cli', 'grok-cli', 'opencode', 'gemini-cli', 'antigravity', 'mistral-vibe', 'qwen-code', 'kimi-code'] as const;
export type CodeEngine = (typeof CODE_ENGINES)[number];

export const ENGINE_LABELS: Record<CodeEngine, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  'cursor-agent': 'Cursor',
  'copilot-cli': 'Copilot',
  'grok-cli': 'Grok Build',
  opencode: 'OpenCode',
  'gemini-cli': 'Gemini CLI',
  antigravity: 'Antigravity',
  'mistral-vibe': 'Mistral Vibe',
  'qwen-code': 'Qwen Code',
  'kimi-code': 'Kimi Code',
};

/** The agents driven through ACP: they have no OS sandbox Ensemble can turn on (Gemini CLI and Qwen Code only on a Mac). */
const ACP_ENGINES: readonly string[] = ['grok-cli', 'opencode', 'gemini-cli', 'antigravity', 'mistral-vibe', 'qwen-code', 'kimi-code'];

export function isCodeEngine(value: string | null | undefined): value is CodeEngine {
  return (CODE_ENGINES as readonly string[]).includes(value ?? '');
}

/** Ensemble's own included models (billed in Ensemble credits). */
export const INCLUDED_PROVIDER = 'ensemble';
export const INCLUDED_LABEL = 'Included with Ensemble';

export const KEY_PROVIDER_LABEL: Record<string, string> = {
  google: 'Gemini',
  openai: 'OpenAI',
  anthropic: 'Claude API',
  mistral: 'Mistral',
  kimi: 'Kimi',
  qwen: 'Qwen',
  openrouter: 'OpenRouter',
  copilot: 'Copilot API',
  ollama: 'Ollama',
};

/** "Claude Code", "Included with Ensemble", "OpenAI": who a choice's provider is. */
export function providerLabel(provider: string): string {
  if (isCodeEngine(provider)) return ENGINE_LABELS[provider];
  if (provider === INCLUDED_PROVIDER) return INCLUDED_LABEL;
  return KEY_PROVIDER_LABEL[provider] ?? provider;
}

/** Whether the agent runs in its own OS sandbox on that platform (`engineHasSandbox`). */
export function engineSandboxes(engine: CodeEngine, platform: string | null | undefined): boolean {
  if (engine === 'gemini-cli' || engine === 'qwen-code') return /^(mac|darwin)/i.test(platform ?? '');
  return !ACP_ENGINES.includes(engine);
}

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/** Whether Ensemble on the computer runs the engine. A computer without the `engines` list predates Copilot and the ACP agents. */
export function computerRuns(engine: CodeEngine, capabilities: unknown): boolean {
  const listed = record(capabilities)?.engines;
  return Array.isArray(listed) ? listed.includes(engine) : engine !== 'copilot-cli' && !ACP_ENGINES.includes(engine);
}

// ---------- Context windows ----------

function tokenSize(tokens: number): string {
  return tokens >= 1_000_000 ? `${Number((tokens / 1_000_000).toFixed(1))}M` : `${Math.round(tokens / 1000)}K`;
}

/** "922K": a window's size alone, as the agent's app names it; "Long context" for one that gives no size. */
export function contextChoice(context: ModelContext): string {
  return context.tokens ? tokenSize(context.tokens) : context.label.replace(/\s*\([^)]*\)\s*$/, '') || (context.id === 'long_context' ? 'Long context' : 'Standard');
}

/** "200K or 922K context", or "136K context" for one size. */
export function contextSizes(contexts: readonly ModelContext[] | undefined): string {
  if (!contexts?.length) return '';
  const sizes = contexts.map((row) => (row.tokens ? tokenSize(row.tokens) : row.label));
  return `${sizes.length > 1 ? `${sizes.slice(0, -1).join(', ')} or ${sizes[sizes.length - 1]}` : sizes[0]} context`;
}

// ---------- Picker rows ----------

/** One choice of who does the work. `model` empty: the agent's own default. */
export type AgentChoice = { provider: string; model: string; effort: string; context?: 'long_context'; fast?: boolean };

export type AgentSource = 'included' | 'plans' | 'keys';

export type PickerModel = {
  id: string;
  label: string;
  /** What a request costs on the plan, as the agent reports it ("medium cost", "1× premium requests"). */
  cost: string | null;
  /** Every context size the model has, in words ("200K or 1M context"); empty when unknown. */
  sizes: string;
  /** Thinking levels it takes, lowest first. */
  levels: EffortLevel[];
  /** The level it uses when none is chosen. */
  defaultEffort: EffortLevel | null;
  /** Context windows to choose from (more than one), else empty. */
  contexts: ModelContext[];
  fast: boolean;
  /** Why the key cannot use it, when it cannot. */
  unavailable: string | null;
  isDefault: boolean;
  badge: string | null;
};

export type PickerAgent = {
  id: string;
  label: string;
  source: AgentSource;
  /** Signed in and found, or a key that works. */
  ready: boolean;
  /** One short line: "Max · you@example.com", "not signed in", "monthly credits"… */
  note: string;
  models: PickerModel[];
};

/** "max" → "Max", "pro_plus" → "Pro plus". */
function planName(plan: string): string {
  const words = plan.replace(/[_-]+/g, ' ').trim();
  return words ? words[0]!.toUpperCase() + words.slice(1) : plan;
}

/** "gemini-3.5-flash" → "Gemini 3.5 Flash", as Ensemble names its included models. */
export function includedModelName(id: string): string {
  return id
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => (/^gpt$/i.test(part) ? 'GPT' : /^\d/.test(part) ? part : part[0]!.toUpperCase() + part.slice(1)))
    .join(' ');
}

function planModels(agent: SubscriptionAgent): PickerModel[] {
  return agent.models
    .filter((model) => model.id !== 'default')
    .map((model) => ({
      id: model.id,
      label: model.label,
      cost: model.cost ?? null,
      sizes: contextSizes(model.contexts),
      levels: orderLevels(model.efforts ?? agent.efforts ?? []),
      defaultEffort: model.defaultEffort ? (orderLevels([model.defaultEffort])[0] ?? null) : null,
      contexts: model.contexts && model.contexts.length > 1 ? model.contexts : [],
      fast: Boolean(model.fast),
      unavailable: null,
      isDefault: Boolean(model.isDefault),
      badge: null,
    }));
}

/**
 * Every agent the picker offers (`agentOptions` on the web). `computer`: the computer whose AI plans are
 * listed (the one the run goes to); `capabilities` stand in for one `/api/subscriptions` does not list yet.
 * `keys: false` and no catalog: coding agents only (New thread).
 */
export function agentOptions(input: { catalog?: ModelCatalog | null; computer?: SubscriptionComputer | null; capabilities?: unknown; plans?: boolean; keys?: boolean }): PickerAgent[] {
  const agents: PickerAgent[] = [];
  const included = input.catalog?.providers.find((row) => row.provider === INCLUDED_PROVIDER && row.available && row.models.length);
  if (included) {
    agents.push({
      id: INCLUDED_PROVIDER,
      label: INCLUDED_LABEL,
      source: 'included',
      ready: true,
      note: 'monthly credits',
      models: included.models.map((id) => {
        const levels = orderLevels(included.meta?.[id]?.efforts ?? []);
        return { id, label: includedModelName(id), cost: null, sizes: '', levels, defaultEffort: null, contexts: [], fast: false, unavailable: null, isDefault: id === included.cheapest, badge: id === included.cheapest ? 'cheapest' : null };
      }),
    });
  }
  if (input.plans !== false) {
    const reported = parseAgents(record(input.capabilities)?.agents);
    const where = input.computer?.name ?? null;
    for (const id of CODE_ENGINES) {
      const found = input.computer?.agents.find((row) => row.id === id) ?? reported.find((row) => row.id === id) ?? null;
      // Claude Code runs without a model list (its own default); the others need the computer to report them.
      if (!found && id !== 'claude-code') {
        agents.push({ id, label: ENGINE_LABELS[id], source: 'plans', ready: false, note: where ? `not found on ${where}` : 'not found yet', models: [] });
        continue;
      }
      const ready = Boolean(found && found.signedIn !== false && !found.problem);
      const note = !found ? (where ? `not found on ${where}` : 'not found yet') : found.problem ? 'needs a look' : found.signedIn === false ? 'not signed in' : [found.plan ? planName(found.plan) : null, found.account].filter(Boolean).join(' · ');
      agents.push({ id, label: ENGINE_LABELS[id], source: 'plans', ready, note, models: found ? planModels(found) : [] });
    }
  }
  if (input.keys !== false) {
    for (const row of input.catalog?.providers ?? []) {
      if (row.provider === INCLUDED_PROVIDER || isCodeEngine(row.provider) || row.chat === false || row.provider === 'cursor' || row.provider === 'mock') continue;
      const models = [...row.models].sort((a, b) => (a === row.cheapest ? -1 : b === row.cheapest ? 1 : 0)).slice(0, 80);
      agents.push({
        id: row.provider,
        label: KEY_PROVIDER_LABEL[row.provider] ?? row.provider,
        source: 'keys',
        ready: row.available,
        note: row.available ? (row.provider === 'ollama' ? `${row.models.length} models here` : row.source === 'account' ? "your account's key" : row.source === 'env' || row.source === 'cli' ? 'server key' : 'your key') : row.provider === 'ollama' ? 'not running' : 'no key',
        models: models.map((id) => {
          const note = row.notes?.[id];
          return { id, label: id, cost: null, sizes: '', levels: orderLevels(row.meta?.[id]?.efforts ?? []), defaultEffort: null, contexts: [], fast: false, unavailable: note?.available === false ? note.reason || 'This key cannot use it.' : null, isDefault: false, badge: id === row.cheapest ? 'cheapest' : null };
        }),
      });
    }
  }
  return agents;
}

/** The model a choice names, as the picker lists it; the agent's default when the choice names none. */
export function modelOf(agents: readonly PickerAgent[], choice: Pick<AgentChoice, 'provider' | 'model'> | null): PickerModel | null {
  if (!choice) return null;
  const agent = agents.find((row) => row.id === choice.provider);
  if (!agent) return null;
  const id = choice.model.trim();
  if (!id || id === 'default') return agent.models.find((row) => row.isDefault) ?? null;
  return agent.models.find((row) => row.id === id) ?? null;
}

/** A thinking level, context window or fast mode the model does not take goes back to its default. */
export function fitChoice(choice: AgentChoice, model: PickerModel | null): AgentChoice {
  const effort = choice.effort !== 'default' && model && (model.levels as string[]).includes(choice.effort) ? choice.effort : 'default';
  const context = choice.context === 'long_context' && model?.contexts.some((row) => row.id === 'long_context') ? 'long_context' : undefined;
  return { provider: choice.provider, model: choice.model, effort, ...(context ? { context } : {}), ...(choice.fast && model?.fast ? { fast: true } : {}) };
}

/** "Claude Code · Opus 5.5", or "Included · Gemini 3.5 Flash". */
export function choiceLabel(agents: readonly PickerAgent[], choice: Pick<AgentChoice, 'provider' | 'model'>): string {
  const model = modelOf(agents, choice);
  const name = choice.provider === INCLUDED_PROVIDER ? 'Included' : (agents.find((row) => row.id === choice.provider)?.label ?? providerLabel(choice.provider));
  const modelName = model?.label ?? (choice.model && choice.model !== 'default' ? (choice.provider === INCLUDED_PROVIDER ? includedModelName(choice.model) : choice.model) : 'its default model');
  return `${name} · ${modelName}`;
}

/** The model's name alone, for a title: "Opus 5.5", or "Claude Code default". */
export function modelTitle(agents: readonly PickerAgent[], choice: Pick<AgentChoice, 'provider' | 'model'>): string {
  const model = modelOf(agents, choice);
  if (model) return model.label;
  if (choice.model && choice.model !== 'default') return choice.provider === INCLUDED_PROVIDER ? includedModelName(choice.model) : choice.model;
  return `${providerLabel(choice.provider)} default`;
}

/** "Extra high · 922K · Fast", or "" when the model has no thinking or context setting. */
export function tuningLabel(choice: Pick<AgentChoice, 'effort' | 'context' | 'fast'>, model: PickerModel | null): string {
  const effort =
    choice.effort !== 'default' ? effortName(choice.effort) : model?.defaultEffort ? `${EFFORT_LABEL[model.defaultEffort]} (auto)` : model?.levels.length ? 'Auto' : '';
  const long = model?.contexts.find((row) => row.id === 'long_context');
  const standard = model?.contexts.find((row) => row.id === 'default');
  const context = model?.contexts.length ? (choice.context === 'long_context' ? (long ? contextChoice(long) : 'Long context') : standard ? contextChoice(standard) : '') : '';
  return [effort, context, choice.fast ? 'Fast' : ''].filter(Boolean).join(' · ');
}

/** "Low to Max thinking", "High thinking", or "" for a model without a thinking setting. */
export function effortRange(levels: readonly EffortLevel[]): string {
  if (!levels.length) return '';
  return levels.length === 1 ? `${EFFORT_LABEL[levels[0]!]} thinking` : `${EFFORT_LABEL[levels[0]!]} to ${EFFORT_LABEL[levels[levels.length - 1]!]} thinking`;
}

/** A model row's subtitle: the agent's full name, then context size, thinking and cost ("Claude Code · 1M context · Low to Max thinking · medium cost"). */
export function modelSubtitle(agent: Pick<PickerAgent, 'label'>, model: PickerModel): string {
  return [agent.label, model.sizes, effortRange(model.levels), model.cost, model.fast ? 'fast mode' : null].filter(Boolean).join(' · ');
}

/** Where the choice is paid from, and its cost ("your plan · medium cost"), as the web's Agent field shows. */
export function sourceNote(agent: Pick<PickerAgent, 'source'> | null | undefined, model: PickerModel | null): string {
  if (!agent) return '';
  const source = agent.source === 'plans' ? 'your plan' : agent.source === 'included' ? 'credits' : 'API key';
  return [source, model?.cost].filter(Boolean).join(' · ');
}

// ---------- What Assign sends for a coding agent ----------

export type EngineModel = {
  /** Thinking levels the model takes, lowest first. */
  efforts: EffortLevel[];
  defaultEffort: EffortLevel | null;
  /** Context windows to choose from; empty when the model has one size. */
  contexts: ModelContext[];
  fast: boolean;
};

/** The model as the computer listed it (`engineModel`): `chosen` empty for the agent's default. Null when it did not list it. */
export function engineModel(agent: SubscriptionAgent | null, chosen: string): EngineModel | undefined {
  const models = agent?.models ?? [];
  const id = chosen.trim();
  const model = (id ? models.find((row) => row.id === id || row.aliases?.includes(id)) : models.find((row) => row.isDefault)) ?? null;
  if (!model) return undefined;
  return {
    efforts: orderLevels(model.efforts ?? agent?.efforts ?? []),
    defaultEffort: model.defaultEffort ? (orderLevels([model.defaultEffort])[0] ?? null) : null,
    contexts: model.contexts && model.contexts.length > 1 ? model.contexts : [],
    fast: Boolean(model.fast),
  };
}

/** The picker's model as `engineAssign` reads it. */
export function pickerEngineModel(model: PickerModel | null): EngineModel | undefined {
  return model ? { efforts: model.levels, defaultEffort: model.defaultEffort, contexts: model.contexts, fast: model.fast } : undefined;
}

/** The agents whose models have more than one context window to choose from. */
const WINDOWED: readonly string[] = ['claude-code', 'copilot-cli'];

export type EngineFields = { engine: CodeEngine; model?: string; reasoningEffort?: string; contextTier?: 'default' | 'long_context'; fast?: true };

/**
 * What Assign sends for a coding agent (`engineAssign` on the web): the model, its thinking level and
 * context window. With `view` (the model as the computer listed it) only what that model offers is sent;
 * without it (a saved profile), the saved choice goes and the computer checks it.
 */
export function engineAssign(engine: CodeEngine, choice: { model: string; effort: string; context?: 'default' | 'long_context' | null; fast?: boolean }, view?: EngineModel): EngineFields {
  const model = choice.model.trim();
  const effort = choice.effort !== 'default' && (!view || (view.efforts as string[]).includes(choice.effort)) ? choice.effort : null;
  const context = view ? (view.contexts.length ? (view.contexts.some((row) => row.id === choice.context) ? choice.context! : 'default') : null) : WINDOWED.includes(engine) ? (choice.context ?? null) : null;
  const fast = choice.fast === true && (!view || view.fast);
  return { engine, ...(model ? { model } : {}), ...(effort ? { reasoningEffort: effort } : {}), ...(context ? { contextTier: context } : {}), ...(fast ? { fast: true as const } : {}) };
}
