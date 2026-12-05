import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { PersonaAvatar } from '@/components/persona-avatar';
import { colors } from '@/theme';
import { parseAvatar } from '@/utils/person-avatar';

/** Which coding agent ran a thread. Logos are drawn as short monograms for now. */
export type AgentKind = 'claude-code' | 'codex' | 'cursor' | 'copilot' | 'routine';

const AGENT_STYLE: Record<AgentKind, { label: string; bg: string; fg: string }> = {
  'claude-code': { label: 'CC', bg: '#d9774b', fg: '#fff' },
  codex: { label: 'Cx', bg: '#ececee', fg: '#111' },
  cursor: { label: 'Cu', bg: '#2a2a2e', fg: '#fff' },
  copilot: { label: 'Co', bg: '#6d4fe0', fg: '#fff' },
  routine: { label: '', bg: '#2a2a2e', fg: '#fff' },
};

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
 * or an agent monogram; with an optional status dot.
 */
export function Avatar(props: Props) {
  const size = props.size ?? 52;
  const picture = props.kind === 'person' ? parseAvatar(props.avatar) : null;
  // A person with no initials yet (still loading) is a plain grey circle, not an empty orange one.
  const style = props.kind === 'person' ? { label: props.initial, bg: props.initial ? colors.accent : colors.s2, fg: '#fff' } : AGENT_STYLE[props.agent];
  return (
    <View style={{ width: size, height: size }}>
      {picture ? (
        <PersonaAvatar parts={picture} size={size} />
      ) : (
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: style.bg, alignItems: 'center', justifyContent: 'center' }}>
          {props.kind === 'agent' && props.agent === 'routine' ? (
            <Icon name="clock" size={size * 0.45} color={style.fg} />
          ) : (
            <AppText allowFontScaling={false} style={{ color: style.fg, fontSize: size * (style.label.length > 2 ? 0.3 : 0.36), fontWeight: '700' }}>
              {style.label}
            </AppText>
          )}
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
