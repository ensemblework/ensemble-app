import { View } from 'react-native';

import { useSubscriptions } from '@/api/hub/models';
import { agentOptions, modelOf, modelTitle, tuningLabel } from '@/api/hub/models-view';
import { AgentLogo } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { colors, radius, space } from '@/theme';

type Props = {
  /** The engine that ran (`claude-code`, `codex`…), as a turn reports it. */
  engine: string | null | undefined;
  /** The model id it ran with; empty or "default" for the agent's own default. */
  model?: string | null;
  /** The thinking level sent (`reasoningEffort`), if any. */
  effort?: string | null;
  /** The context window sent (`contextTier`), if any. */
  context?: string | null;
  /** The computer it ran on, whose agents name the model and its context size. */
  deviceId?: string | null;
  /** Show the agent's logo before the text. */
  logo?: boolean;
};

/**
 * A small read-only chip naming the model a turn or run used, with its thinking level and context size
 * ("Opus 5.5 · High · 1M"), as Ensemble shows them. The model's name and sizes come from what the
 * computer reported (`GET /api/subscriptions`); an unknown model shows its id.
 * For the Agents thread and anywhere a model is shown.
 */
export function ModelChip({ engine, model, effort, context, deviceId, logo = false }: Props) {
  const subscriptions = useSubscriptions(Boolean(engine));
  const computer = subscriptions.data?.find((row) => row.id === deviceId) ?? subscriptions.data?.find((row) => row.agents.some((agent) => agent.id === engine)) ?? null;
  const agents = agentOptions({ computer, keys: false });
  if (!engine) return null;
  const choice = { provider: engine, model: model && model !== 'default' ? model : '', effort: effort || 'default', ...(context === 'long_context' ? { context: 'long_context' as const } : {}) };
  const picked = modelOf(agents, choice);
  // A model with one size still says it ("1M"), so the chip always shows the context where it is known.
  const size = !picked?.contexts.length && picked?.sizes ? picked.sizes.replace(/ context$/, '').split(' or ').pop() : '';
  const text = [modelTitle(agents, choice), tuningLabel(choice, picked), size].filter(Boolean).join(' · ');
  return (
    <View
      accessible
      accessibilityLabel={`Model: ${text}`}
      style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space.xs, height: 26, paddingHorizontal: logo ? 4 : 10, paddingRight: 10, borderRadius: radius.capsule, backgroundColor: colors.inlineChip }}>
      {logo ? <AgentLogo engine={engine} size={18} /> : null}
      <AppText variant="caption" numberOfLines={1} style={{ color: colors.tx2 }}>
        {text}
      </AppText>
    </View>
  );
}
