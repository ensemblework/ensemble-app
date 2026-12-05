import { useState } from 'react';
import { View } from 'react-native';

import { parseAgents } from '@/api/hub/models';
import { agentOptions, modelOf, type AgentChoice } from '@/api/hub/models-view';
import { EffortField, EffortPicker, EffortSheet } from '@/components/effort-picker';
import { ModelChip } from '@/components/model-chip';
import { ModelField, ModelPickerSheet } from '@/components/model-picker';
import { mockSubscriptions } from '@/mocks/assign';
import { space } from '@/theme';

const computer = { ...mockSubscriptions.computers[0]!, platform: 'linux', local: false, agents: parseAgents(mockSubscriptions.computers[0]!.agents) };
const agents = agentOptions({ computer, keys: false });

/** `/dev/gallery`: the shared model picker, thinking and context controls, and the model chip, on mock data. */
export function ModelGallery() {
  const [choice, setChoice] = useState<AgentChoice>({ provider: 'copilot-cli', model: 'gpt-6.1-sol', effort: 'xhigh', context: 'long_context' });
  const [open, setOpen] = useState<'model' | 'tuning' | null>(null);
  const model = modelOf(agents, choice);
  return (
    <View style={{ gap: space.md }}>
      <ModelField agents={agents} value={choice} onPress={() => setOpen('model')} />
      <EffortField value={choice} model={model} onPress={() => setOpen('tuning')} />
      <EffortPicker value={choice} model={model} onChange={setChoice} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <ModelChip engine="claude-code" model="claude-opus-5-5" effort="high" deviceId="dev-home" logo />
        <ModelChip engine="copilot-cli" model="gpt-6.1-sol" effort="xhigh" context="long_context" deviceId="dev-home" />
        <ModelChip engine="codex" model="" deviceId="dev-home" />
      </View>
      <ModelPickerSheet visible={open === 'model'} agents={agents} value={choice} subtitle="On Akash's-HomeServer" onPick={(next) => next && setChoice(next)} onClose={() => setOpen(null)} />
      <EffortSheet visible={open === 'tuning'} value={choice} model={model} onChange={setChoice} onClose={() => setOpen(null)} />
    </View>
  );
}
