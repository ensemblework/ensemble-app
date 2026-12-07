import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, radius } from '@/theme';

import { ChatFace } from './face';
import type { NodeInfo } from './timeline';

/** A mention chip sits inside a line of text, where it cannot wrap: a long handle is cut short instead. */
const MENTION_MAX = 200;

export function MentionChip({ handle, face }: { handle: string; face?: NodeInfo['face'] }) {
  return (
    <View
      accessibilityLabel={`@${handle}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', maxWidth: MENTION_MAX, backgroundColor: colors.inlineChip, borderRadius: radius.link, paddingLeft: 3, paddingRight: 8, paddingVertical: 1, transform: [{ translateY: 3 }] }}>
      <ChatFace appearance={face} size={16} />
      <AppText variant="chipTitle" numberOfLines={1} style={{ flexShrink: 1 }}>
        {handle}
      </AppText>
    </View>
  );
}

