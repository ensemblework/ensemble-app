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
};

/** A document attached to a message. Tapping it hands the file to the system share sheet. */
export function FileChip({ name, meta, kind = 'file', onPress, fill }: Props) {
  const pdf = kind === 'pdf';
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
