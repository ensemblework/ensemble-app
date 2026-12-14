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

type ModelRow = ModelOption & { vendor?: unknown; role?: unknown; relativeCost?: unknown };
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

export type ModelSection = { key: string; title: string; sub?: string; options: ModelOption[] };

/**
 * The options in the web's sections (`modelSections` in apps/node-web/lib/models.ts):
 * "Included with Ensemble" (Everyday, then Step-up), "Your API keys" (one per
 * vendor), then "Your AI plans on {computer}". Any other group comes last under its own name.
 */
export function modelSections(models: NodeModels | undefined): ModelSection[] {
  const options = (models?.options ?? []) as ModelRow[];
  const sections: ModelSection[] = [];
  const included = options.filter((row) => row.group === 'included');
  const everyday = included.filter((row) => row.role !== 'step-up');
  const stepUp = included.filter((row) => row.role === 'step-up');
  if (everyday.length) sections.push({ key: 'included-everyday', title: 'Included with Ensemble', sub: 'Everyday', options: everyday });
  if (stepUp.length) sections.push({ key: 'included-step-up', title: 'Included with Ensemble', sub: 'Step-up: harder work, more credits', options: stepUp });
  const keys = new Map<string, ModelOption[]>();
  for (const row of options.filter((option) => option.group === 'keys')) {
    const vendor = text(row.vendor) ?? row.provider;
    keys.set(vendor, [...(keys.get(vendor) ?? []), row]);
  }
  for (const [vendor, rows] of keys) sections.push({ key: `keys-${vendor}`, title: 'Your API keys', sub: vendor, options: rows });
  const plans = new Map<string, ModelOption[]>();
  for (const row of options.filter((option) => option.group === 'plans')) {
    const computer = row.computer ?? 'your computer';
    plans.set(computer, [...(plans.get(computer) ?? []), row]);
  }
  for (const [computer, rows] of plans) sections.push({ key: `plans-${computer}`, title: `Your AI plans on ${computer}`, options: rows });
  const known = new Set(['included', 'keys', 'plans']);
  for (const group of new Set(options.map((row) => row.group).filter((group) => !known.has(group)))) {
    sections.push({ key: `other-${group}`, title: group, options: options.filter((row) => row.group === group) });
  }
  return sections;
}

/** A menu row's name: plans say which computer they are on. */
export function optionLabel(option: ModelOption): string {
  const name = shortModelLabel(option.label);
  return option.computer ? `${name} on ${option.computer}` : name;
}

/** The hub's own models (`INCLUDED_PROVIDER`, "ensemble"; the mocks say "included"): no provider is the same. */
export function isIncludedProvider(provider: string | null | undefined): boolean {
  return !provider || provider === 'ensemble' || provider === 'included';
}

/** The model a pick really is: the default's option when none is set. */
export function pickedOption(models: NodeModels | undefined, pick: ModelPick): ModelOption | undefined {
  if (!pick.model) return defaultOption(models);
  return models?.options.find((row) => row.model === pick.model && (pick.provider === null || row.provider === pick.provider));
}

/** Where a model runs, in the web's words (`modelSummary`): "Included", "Your key", or the plan's vendor ("Copilot"). */
export function modelSource(option: Pick<ModelOption, 'group' | 'provider'> & { vendor?: unknown }): string {
  if (option.group === 'included') return 'Included';
  if (option.group === 'keys') return 'Your key';
  return text(option.vendor) ?? option.provider;
}

/** The node profile's Model value, the same on the web: "GPT-6 Luna · Included", "GPT-6.1 · Copilot". */
export function modelRowValue(models: NodeModels | undefined, pick: ModelPick): string {
  const option = pickedOption(models, pick);
  if (option) return `${modelValue(models, pick)} · ${modelSource(option)}`;
  // A model the list does not have: its id, then where it runs as the node says.
  const name = pick.model ?? 'Default';
  return `${name} · ${isIncludedProvider(pick.provider) ? 'Included' : pick.provider}`;
}

/**
 * The line under a model in the picker, in the web's words: "Everyday · 1× credits",
 * "Your openai key", "Claude Code on MacBook Pro".
 */
export function modelDetail(option: ModelRow): string {
  const vendor = text(option.vendor);
  if (option.group === 'keys') return `Your ${vendor ?? option.provider} key`;
  if (option.group === 'plans') return `${vendor ?? option.provider}${option.computer ? ` on ${option.computer}` : ''}`;
  const parts = [option.role === 'step-up' ? 'Step-up' : 'Everyday'];
  if (typeof option.relativeCost === 'number' && option.relativeCost > 0) parts.push(`${option.relativeCost}× credits`);
  return parts.join(' · ');
}
