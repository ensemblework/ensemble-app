import { Pressable } from 'react-native';

import { AppText } from '@/components/app-text';
import { Tag, type TagTone } from '@/components/tag';
import { colors, radius } from '@/theme';

type Props = {
  title: string;
  /** Exactly one tag. A second tag is a product bug, not a prop. */
  tag: string;
  tagTone?: TagTone;
  footer: string;
  onPress?: () => void;
};

/** One card in a board column. */
export function BoardCard({ title, tag, tagTone = 'purple', footer, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      disabled={!onPress}
      style={{
        backgroundColor: colors.s1,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: radius.lg,
        paddingHorizontal: 15,
        paddingVertical: 14,
        gap: 10,
        borderCurve: 'continuous',
      }}>
      <AppText variant="nodeBubble" style={{ fontWeight: '600' }}>
        {title}
      </AppText>
      <Tag label={tag} tone={tagTone} />
      <AppText variant="caption">{footer}</AppText>
    </Pressable>
  );
}
