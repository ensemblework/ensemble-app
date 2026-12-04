import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Avatar, type AgentKind } from '@/components/avatar';
import { colors } from '@/theme';

/**
 * Which coding agent ran a thread, from the server's engine name
 * (`CODE_ENGINES` and `ENGINE_LABELS` in ensemblework/ensemble shared-types).
 * The four the mockups draw get their monogram; any other engine gets two
 * letters of its name on the neutral disc.
 */
const ENGINES: Record<string, { label: string; kind?: AgentKind; mark: string }> = {
  'claude-code': { label: 'Claude Code', kind: 'claude-code', mark: 'CC' },
  codex: { label: 'Codex', kind: 'codex', mark: 'Cx' },
  'cursor-agent': { label: 'Cursor', kind: 'cursor', mark: 'Cu' },
  cursor: { label: 'Cursor', kind: 'cursor', mark: 'Cu' },
  'copilot-cli': { label: 'Copilot', kind: 'copilot', mark: 'Co' },
  copilot: { label: 'Copilot', kind: 'copilot', mark: 'Co' },
  'grok-cli': { label: 'Grok Build', mark: 'Gk' },
  opencode: { label: 'OpenCode', mark: 'Oc' },
  'gemini-cli': { label: 'Gemini CLI', mark: 'Gm' },
  antigravity: { label: 'Antigravity', mark: 'Ag' },
  'mistral-vibe': { label: 'Mistral Vibe', mark: 'Mv' },
  'qwen-code': { label: 'Qwen Code', mark: 'Qw' },
  'kimi-code': { label: 'Kimi Code', mark: 'Km' },
  ensemble: { label: 'Ensemble', mark: 'En' },
};

export function engineLabel(engine: string | null | undefined): string {
  if (!engine) return 'Agent';
  return ENGINES[engine]?.label ?? engine;
}

type Status = 'needs-you' | 'working' | 'done';

const STATUS_COLOR: Record<Status, string> = { 'needs-you': colors.amber, working: colors.blue, done: colors.purple };

/** The agent's round monogram with an optional status dot. */
export function AgentMark({ engine, size, status }: { engine: string | null | undefined; size: number; status?: Status }) {
  const known = engine ? ENGINES[engine] : undefined;
  if (known?.kind) return <Avatar kind="agent" agent={known.kind} size={size} status={status} />;
  const mark = known?.mark ?? (engine ? engine.slice(0, 2) : '');
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.s3, alignItems: 'center', justifyContent: 'center' }}>
        <AppText style={{ color: colors.tx, fontSize: size * 0.36, fontWeight: '700' }}>{mark}</AppText>
      </View>
      {status ? (
        <View
          style={{
            position: 'absolute',
            right: -2,
            bottom: -2,
            width: size * 0.34,
            height: size * 0.34,
            borderRadius: size,
            backgroundColor: STATUS_COLOR[status],
            borderWidth: 3,
            borderColor: colors.bg,
          }}
        />
      ) : null}
    </View>
  );
}
