/**
 * Chat models for the model field and the profile's Model row
 * (`GET /api/node/models`, or the bootstrap's included models while that loads).
 */
import type { ModelOption, NodeModels } from '@/api/node/nodes';

export type ModelPick = { provider: string | null; model: string | null };

/** "GPT-6 Luna (2026-09-22)" reads as "GPT-6 Luna" on a phone row. */
export function shortModelLabel(label: string): string {
  return label.replace(/\s*\(\d{4}-\d{2}-\d{2}\)\s*$/, '').trim() || label;
}

/** The model a node uses when it has none set. */
export function defaultOption(models: NodeModels | undefined): ModelOption | undefined {
  const options = models?.options ?? [];
  return options.find((row) => row.default) ?? options.find((row) => row.model === models?.default);
}

/** The field's text: "Default (GPT-5 mini)" when nothing is picked, else the picked model's name. */
export function modelFieldLabel(models: NodeModels | undefined, pick: ModelPick): string {
  if (!pick.model) {
    const fallback = defaultOption(models);
    return fallback ? `Default (${shortModelLabel(fallback.label)})` : 'Default';
  }
  const option = models?.options.find((row) => row.model === pick.model && (pick.provider === null || row.provider === pick.provider));
  return option ? shortModelLabel(option.label) : pick.model;
}

/** The profile's Model value: the model it really uses (the default's name when none is set). */
export function modelValue(models: NodeModels | undefined, pick: ModelPick): string {
  if (!pick.model) {
    const fallback = defaultOption(models);
    return fallback ? shortModelLabel(fallback.label) : 'Default';
  }
  return modelFieldLabel(models, pick);
}

const GROUP_TITLES: Record<string, string> = { included: 'Included', keys: 'Your API keys', plans: 'AI plans on your computers' };
const GROUP_ORDER = ['included', 'keys', 'plans'];

/** The options in groups, in the server's order inside each group. */
export function modelGroups(models: NodeModels | undefined): { key: string; title: string; options: ModelOption[] }[] {
  const options = models?.options ?? [];
  const keys = [...GROUP_ORDER, ...new Set(options.map((row) => row.group).filter((group) => !GROUP_ORDER.includes(group)))];
  return keys
    .map((key) => ({ key, title: GROUP_TITLES[key] ?? key, options: options.filter((row) => row.group === key) }))
    .filter((group) => group.options.length > 0);
}

/** A menu row's name: plans say which computer they are on. */
export function optionLabel(option: ModelOption): string {
  const name = shortModelLabel(option.label);
  return option.computer ? `${name} on ${option.computer}` : name;
}

/** The model a pick really is: the default's option when none is set. */
export function pickedOption(models: NodeModels | undefined, pick: ModelPick): ModelOption | undefined {
  if (!pick.model) return defaultOption(models);
  return models?.options.find((row) => row.model === pick.model && (pick.provider === null || row.provider === pick.provider));
}

/** Plans name the agent they run in, by its engine id. */
const ENGINE_NAMES: Record<string, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  'cursor-agent': 'Cursor',
  cursor: 'Cursor',
  'copilot-cli': 'Copilot',
  copilot: 'Copilot',
  'gemini-cli': 'Gemini CLI',
  'grok-cli': 'Grok Build',
  opencode: 'OpenCode',
};

/** Where a model runs, in two words: "Included", "Your key", or the plan's agent ("Copilot"). */
export function modelSource(option: Pick<ModelOption, 'group' | 'provider'> & { vendor?: unknown }): string {
  if (option.group === 'included') return 'Included';
  if (option.group === 'keys') return 'Your key';
  if (typeof option.vendor === 'string' && option.vendor.trim()) return option.vendor.trim();
  return ENGINE_NAMES[option.provider] ?? option.provider;
}

/** The node profile's Model value, the same on the web: "GPT-6 Luna · Included", "GPT-6.1 · Copilot". */
export function modelRowValue(models: NodeModels | undefined, pick: ModelPick): string {
  const option = pickedOption(models, pick);
  const name = modelValue(models, pick);
  return option ? `${name} · ${modelSource(option)}` : name;
}

/**
 * The line under a model in the picker, in the web's words: "Everyday · 1× credits",
 * "Your openai key", "Claude Code on MacBook Pro".
 */
export function modelDetail(option: ModelOption & { vendor?: unknown; role?: unknown; relativeCost?: unknown }): string {
  const vendor = typeof option.vendor === 'string' && option.vendor ? option.vendor : null;
  if (option.group === 'keys') return `Your ${vendor ?? option.provider} key`;
  if (option.group === 'plans') return `${vendor ?? ENGINE_NAMES[option.provider] ?? option.provider}${option.computer ? ` on ${option.computer}` : ''}`;
  const parts = [option.role === 'step-up' ? 'Step-up' : 'Everyday'];
  if (typeof option.relativeCost === 'number' && option.relativeCost > 0) parts.push(`${option.relativeCost}× credits`);
  return parts.join(' · ');
}
