import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { withHaptic } from '@/components/haptic-press';
import { colors, radius } from '@/theme';

type Props = {
  title: string;
  command: string;
  cwd?: string;
  onAllow?: () => void;
  onDeny?: () => void;
  onAllowSession?: () => void;
};

/** The decision card when an agent wants to run a command (DESIGN_SPEC §5.2): a surface and a hairline; only "Needs you" is amber. */
export function AllowCard({ title, command, cwd, onAllow, onDeny, onAllowSession }: Props) {
  return (
    <View
      style={{
        backgroundColor: colors.s1,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.line,
        padding: 16,
        gap: 12,
        borderCurve: 'continuous',
      }}>
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="ask" size={14} color={colors.mu} />
          <AppText variant="meta" style={{ color: colors.amber, fontWeight: '600' }}>
            Needs you
          </AppText>
        </View>
        <AppText variant="callout" style={{ color: colors.tx, fontWeight: '600' }}>
          {title}
        </AppText>
      </View>
      <View style={{ backgroundColor: colors.codeWell, borderRadius: radius.sm, paddingVertical: 11, paddingHorizontal: 13, borderCurve: 'continuous' }}>
        <AppText variant="code" selectable>
          <AppText variant="code" style={{ color: colors.mu }}>
            ${' '}
          </AppText>
          {command}
        </AppText>
      </View>
      {cwd ? <AppText variant="caption">{cwd}</AppText> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          onPress={withHaptic(onDeny)}
          style={{ flex: 1, height: 44, borderRadius: radius.xl, backgroundColor: colors.s2, alignItems: 'center', justifyContent: 'center' }}>
          <AppText variant="callout" style={{ fontWeight: '600' }}>
            {"Don't allow"}
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={withHaptic(onAllow)}
          style={{ flex: 1, height: 44, borderRadius: radius.xl, backgroundColor: colors.buttonLight, alignItems: 'center', justifyContent: 'center' }}>
          <AppText variant="callout" style={{ fontWeight: '600', color: colors.buttonLightText }}>
            Allow
          </AppText>
        </Pressable>
      </View>
      {onAllowSession ? (
        <Pressable accessibilityRole="button" onPress={withHaptic(onAllowSession)} hitSlop={10} style={{ alignItems: 'center', paddingVertical: 4 }}>
          <AppText variant="meta">Allow for this session</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
