import { View } from 'react-native';

import { AgentLogo } from '@/components/agent-logo';

import { PulseRing } from './live-motion';

/**
 * Which coding agent ran a thread, from the server's engine name
 * (`CODE_ENGINES` and `ENGINE_LABELS` in ensemblework/ensemble shared-types).
 */
const LABELS: Record<string, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  'cursor-agent': 'Cursor',
  cursor: 'Cursor',
  'copilot-cli': 'Copilot',
  copilot: 'Copilot',
  'grok-cli': 'Grok Build',
  opencode: 'OpenCode',
  'gemini-cli': 'Gemini CLI',
  antigravity: 'Antigravity',
  'mistral-vibe': 'Mistral Vibe',
  'qwen-code': 'Qwen Code',
  'kimi-code': 'Kimi Code',
  ensemble: 'Ensemble',
};

export function engineLabel(engine: string | null | undefined): string {
  if (!engine) return 'Agent';
  return LABELS[engine] ?? engine;
}

type Status = 'needs-you' | 'working' | 'done';

/**
 * The agent's real logo on a round disc, with an optional status dot. While
 * the agent works (`status` working), a ring breathes out of the dot, so a
 * working agent reads as alive at a glance (`live` false keeps it still).
 */
export function AgentMark({ engine, size, status, live = true }: { engine: string | null | undefined; size: number; status?: Status; live?: boolean }) {
  if (status !== 'working' || !live) return <AgentLogo engine={engine} size={size} status={status} />;
  // The ring sits on the dot: AgentLogo draws it at the bottom right, 2 pt out, `max(10, size × 0.34)` across.
  const dot = Math.max(10, size * 0.34);
  return (
    <View style={{ width: size, height: size }}>
      <PulseRing size={dot} style={{ right: -2, bottom: -2 }} />
      <AgentLogo engine={engine} size={size} status={status} />
    </View>
  );
}
