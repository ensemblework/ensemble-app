import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { GlassSurface } from '@/components/glass-surface';
import { useHeaderTitleWidth } from '@/components/header-title-width';
import { NodeFace } from '@/components/node-face';
import { withHaptic } from '@/components/haptic-press';
import { pressFeedback } from '@/components/press-feedback';
import { colors, radius, size } from '@/theme';

type Face = { shape?: string; color?: string; eyes?: string };

type Props = {
  title: string;
  /** Handle under the name. Present on the Node chat header. */
  subtitle?: string;
  face?: Face;
  /** Drawn instead of the face: an agent monogram on an Agents thread, a crew's member cluster or a framed face in Node. */
  leading?: ReactNode;
  /** Working (blue), idle (green) or needs you (amber). */
  status?: 'working' | 'idle' | 'needs-you';
  onPress?: () => void;
  /** Spoken hint for the button, e.g. "Opens the node profile". */
  accessibilityHint?: string;
  /** How many round buttons the screen has at the top right, so the capsule never runs under them. */
  rightButtons?: number;
};

const STATUS = { working: colors.blue, idle: colors.green, 'needs-you': colors.amber } as const;
/** The dot's meaning in words, so status is not told by colour alone. */
const STATUS_LABEL = { working: 'working', idle: 'idle', 'needs-you': 'needs you' } as const;

/**
 * Floating header capsule. With a subtitle it is the Node chat header (48 pt).
 * Without one it is the thread header (44 pt) plus a status dot.
 */
export function HeaderCapsule({ title, subtitle, face, leading, status = 'working', onPress, accessibilityHint, rightButtons = 1 }: Props) {
  const tall = Boolean(subtitle);
  const maxWidth = useHeaderTitleWidth(rightButtons, tall ? 250 : 230);
  return (
    <GlassSurface
      fill="glass"
      style={{
        alignSelf: 'flex-start',
        maxWidth,
        height: tall ? size.headerCapsule : size.headerCapsuleShort,
        borderRadius: tall ? size.headerCapsule / 2 : radius.xl,
        paddingLeft: tall ? 8 : 7,
        paddingRight: tall ? 18 : 16,
      }}>
      <Pressable
        accessibilityRole={onPress ? 'button' : 'header'}
        accessibilityLabel={subtitle ? `${title}, ${subtitle}` : `${title}, ${STATUS_LABEL[status]}`}
        accessibilityHint={accessibilityHint}
        disabled={!onPress}
        onPress={withHaptic(onPress)}
        style={(state) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }, pressFeedback(state)]}>
        {leading ?? <NodeFace appearance={face ?? { shape: 'orb', color: colors.blue, eyes: 'dot' }} size={tall ? 34 : 30} animated={false} />}
        <View style={{ flexShrink: 1, gap: 1 }}>
          <AppText variant="capsuleTitle" numberOfLines={1} style={{ fontWeight: tall ? '700' : '600' }}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="time" numberOfLines={1}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {subtitle ? null : <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: STATUS[status] }} />}
      </Pressable>
    </GlassSurface>
  );
}
