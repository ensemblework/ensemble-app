import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { withHaptic } from '@/components/haptic-press';
import { colors, radius } from '@/theme';

type Props = {
  name: string;
  meta?: string;
  /** PDF chips use a red mark. Other documents use a file icon. Nothing opens inside the app. */
  kind?: 'file' | 'pdf';
  onPress?: () => void;
  /** Take the full width of its slot, as two chips side by side in an Agents thread. */
  fill?: boolean;
  /** `pill`: a Node chat's file chip (DESIGN_SPEC §6.3): a 36 pt capsule with the paperclip, the name and its size. */
  variant?: 'card' | 'pill';
};

/** A document attached to a message. Tapping it hands the file to the system share sheet. */
export function FileChip({ name, meta, kind = 'file', onPress, fill, variant = 'card' }: Props) {
  const pdf = kind === 'pdf';
  if (variant === 'pill') {
    return (
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={meta ? `${name}, ${meta}` : name}
        accessibilityHint={onPress ? 'Opens it' : undefined}
        disabled={!onPress}
        onPress={withHaptic(onPress)}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 7,
          height: 36,
          maxWidth: '100%',
          paddingLeft: 10,
          paddingRight: 12,
          borderRadius: radius.capsule,
          backgroundColor: pressed ? colors.s3 : colors.s2,
        })}>
        <Icon name="paperclip" size={14} color={colors.mu} />
        <AppText variant="caption" numberOfLines={1} style={{ fontSize: 13, color: colors.tx, flexShrink: 1, maxWidth: 220 }}>
          {name}
        </AppText>
        {meta ? (
          <AppText variant="time" numberOfLines={1} style={{ flexShrink: 0 }}>
            {meta.replace(/^[A-Z0-9]+ · /, '')}
          </AppText>
        ) : null}
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={pdf ? `PDF, ${name}` : name}
      disabled={!onPress}
      onPress={withHaptic(onPress)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        alignSelf: fill ? 'stretch' : 'flex-start',
        // A long name truncates inside its bubble instead of running past it.
        maxWidth: '100%',
        backgroundColor: colors.bubbleNode,
        borderRadius: radius.lg,
        paddingVertical: 8,
        paddingRight: 10,
        paddingLeft: 8,
        borderCurve: 'continuous',
      }}>
      <View
        style={{
          width: pdf ? 40 : 36,
          height: pdf ? 40 : 36,
          borderRadius: radius.sm,
          backgroundColor: pdf ? colors.redSoft : colors.s3,
          alignItems: 'center',
          justifyContent: 'center',
          borderCurve: 'continuous',
        }}>
        {pdf ? (
          <AppText variant="fileMark">PDF</AppText>
        ) : (
          <Icon name="file" size={18} color={colors.tx2} />
        )}
      </View>
      <View style={{ flexShrink: 1, gap: 1 }}>
        <AppText variant="rowPreview" numberOfLines={1} style={{ color: colors.tx, fontWeight: '600' }}>
          {name}
        </AppText>
        {meta ? (
          <AppText variant="caption" numberOfLines={1}>
            {meta}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}
