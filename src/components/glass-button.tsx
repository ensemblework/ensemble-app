import * as Haptics from 'expo-haptics';
import { Pressable } from 'react-native';

import { GlassSurface } from '@/components/glass-surface';
import { Icon, type IconName } from '@/components/icon';
import { size } from '@/theme';

type Props = {
  icon: IconName;
  onPress?: () => void;
  /** Read by VoiceOver / TalkBack. Required: these buttons have no text. */
  label: string;
};

/** The 44 pt round glass icon button used for back, •••, +, search and the bell. */
export function GlassButton({ icon, onPress, label }: Props) {
  return (
    <GlassSurface interactive style={{ width: size.iconButton, height: size.iconButton, borderRadius: size.iconButton / 2 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={6}
        onPress={() => {
          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
          onPress?.();
        }}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={20} />
      </Pressable>
    </GlassSurface>
  );
}
