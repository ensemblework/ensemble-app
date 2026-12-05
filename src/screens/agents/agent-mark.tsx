import { AgentLogo } from '@/components/agent-logo';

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

/** The agent's real logo on a round disc, with an optional status dot. */
export function AgentMark({ engine, size, status }: { engine: string | null | undefined; size: number; status?: Status }) {
  return <AgentLogo engine={engine} size={size} status={status} />;
}
