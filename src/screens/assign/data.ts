import { useMemo } from 'react';

import { useAssignTask, useRunners } from '@/api/hub/assign';
import { useModelCatalog, useSubscriptions, type ModelCatalog, type SubscriptionComputer } from '@/api/hub/models';
import { agentOptions, choiceLabel, modelOf, tuningLabel, type AgentChoice, type PickerAgent } from '@/api/hub/models-view';
import { defaultProfile, profileAgent, profileChoices, quickProfile, useAssignSettings, type AssignSettings, type Complexity, type RunProfile } from '@/api/hub/run-profiles';
import type { Device } from '@/api/hub/devices';

export const TIER_LABEL: Record<Complexity, string> = { easy: 'Low', medium: 'Medium', high: 'High', max: 'Max' };

/** Everything Assign reads, loaded together: settings (profiles, tiers), computers, AI plans, models and the task. */
export function useAssignData(taskId: string) {
  const settings = useAssignSettings();
  const runners = useRunners();
  const subscriptions = useSubscriptions();
  const catalog = useModelCatalog();
  const task = useAssignTask(taskId || null);
  const quick = useMemo(() => quickProfile(settings.data?.orchestration), [settings.data?.orchestration]);
  const saved = useMemo(() => settings.data?.runProfiles ?? [], [settings.data?.runProfiles]);
  const profiles = useMemo(() => profileChoices(saved, quick), [saved, quick]);
  const defaultChoice = useMemo(() => defaultProfile(saved, settings.data?.defaultRunProfileId, quick), [saved, settings.data?.defaultRunProfileId, quick]);
  const complexity = (['easy', 'medium', 'high', 'max'].includes(task.data?.complexity ?? '') ? task.data!.complexity : 'medium') as Complexity;
  const loading = settings.isPending || runners.isPending ? 'Loading run profiles and computers…' : null;
  const failed = (settings.error ?? runners.error) as Error | null;
  return { settings, runners, subscriptions, catalog, task, quick, saved, profiles, defaultChoice, complexity, loading, failed };
}

export type AssignData = ReturnType<typeof useAssignData>;

/** The computer whose AI plans a run on `device` can use (`planComputer` on the web). */
export function planComputer(computers: readonly SubscriptionComputer[] | undefined, device: Pick<Device, 'id'> | null): SubscriptionComputer | null {
  if (!computers) return null;
  return device ? (computers.find((row) => row.id === device.id) ?? null) : (computers.find((row) => row.local) ?? null);
}

/** The agents a run on `device` can pick from: Ensemble's included models, the computer's AI plans and API keys. */
export function agentsFor(input: { catalog: ModelCatalog | undefined; computers: readonly SubscriptionComputer[] | undefined }, device: Device | null): PickerAgent[] {
  return agentOptions({ catalog: input.catalog, computer: planComputer(input.computers, device), capabilities: device?.capabilities });
}

/** "Medium task → Claude Code · Sonnet 5.5", what Auto picks for this task. */
export function autoText(settings: AssignSettings | undefined, complexity: Complexity, agents: readonly PickerAgent[]): { text: string; choice: AgentChoice | null } {
  const tier = settings?.tiers[complexity];
  if (!tier) return { text: "the task's complexity tier", choice: null };
  const choice: AgentChoice = { provider: tier.provider, model: tier.model, effort: tier.effort, ...(tier.context === 'long_context' ? { context: 'long_context' as const } : {}) };
  return { text: `${TIER_LABEL[complexity]} task → ${choiceLabel(agents, choice)}`, choice };
}

/** A profile card's agent line and its thinking and context ("Copilot · GPT-6.1 Sol", "Extra high · 922K"). */
export function profileAgentText(profile: RunProfile, agents: readonly PickerAgent[], auto: { text: string }): { engine: string; title: string; tuning: string } {
  const choice = profileAgent(profile);
  if (!choice) return { engine: 'ensemble', title: 'Auto', tuning: auto.text };
  const model = modelOf(agents, choice);
  return { engine: choice.provider, title: choiceLabel(agents, choice), tuning: tuningLabel(choice, model) };
}
