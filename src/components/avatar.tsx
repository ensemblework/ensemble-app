import { View } from 'react-native';

import { AgentLogo } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { PersonaAvatar } from '@/components/persona-avatar';
import { colors } from '@/theme';
import { parseAvatar } from '@/utils/person-avatar';

/**
 * Which coding agent ran something (the server's engine or provider id). Drawn
 * as the agent's real logo by `AgentLogo`, never as letters; `routine` is a clock.
 */
export type AgentKind = 'claude-code' | 'codex' | 'cursor' | 'copilot' | 'gemini' | 'grok' | 'opencode' | 'qwen-code' | 'kimi-code' | 'mistral-vibe' | 'antigravity' | 'ensemble' | 'routine';

type Props = {
  size?: number;
  /** Small status dot at the bottom right: amber = needs you, blue = working, purple = done. */
  status?: 'needs-you' | 'working' | 'done';
} & (
  | {
      kind: 'person';
      /** Initials when there is no picture: one or two letters ("AS", `personInitials`). */
      initial: string;
      /** The picture the person chose in Ensemble (`user.avatar`, e.g. `dots.3.teal.hills`). */
      avatar?: string | null;
    }
  | { kind: 'agent'; agent: AgentKind }
);

const STATUS_COLOR = { 'needs-you': colors.amber, working: colors.blue, done: colors.purple } as const;

/**
 * Round avatar: the person's own picture, else their initials on orange ("AS"),
 * or an agent's real logo (`AgentLogo`); with an optional status dot.
 */
export function Avatar(props: Props) {
  const size = props.size ?? 52;
  if (props.kind === 'agent') {
    return <AgentLogo engine={props.agent === 'routine' ? null : props.agent} kind={props.agent === 'routine' ? 'routine' : 'agent'} size={size} status={props.status} />;
  }
  const picture = parseAvatar(props.avatar);
  // A person with no initials yet (still loading) is a plain grey circle, not an empty orange one.
  const style = { label: props.initial, bg: props.initial ? colors.accent : colors.s2, fg: '#fff' };
  return (
    <View style={{ width: size, height: size }}>
      {picture ? (
        <PersonaAvatar parts={picture} size={size} />
      ) : (
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: style.bg, alignItems: 'center', justifyContent: 'center' }}>
          <AppText allowFontScaling={false} style={{ color: style.fg, fontSize: size * (style.label.length > 2 ? 0.3 : 0.36), fontWeight: '700' }}>
            {style.label}
          </AppText>
        </View>
      )}
      {props.status ? (
        <View
          style={{
            position: 'absolute',
            right: -2,
            bottom: -2,
            width: size * 0.34,
            height: size * 0.34,
            borderRadius: size,
            backgroundColor: STATUS_COLOR[props.status],
            borderWidth: 3,
            borderColor: colors.bg,
          }}
        />
      ) : null}
    </View>
  );
}
