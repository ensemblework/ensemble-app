import { useRef, type ComponentRef } from 'react';
import { Pressable } from 'react-native';

import { GlassSurface } from '@/components/glass-surface';
import { Icon, type IconName } from '@/components/icon';
import { noteAnchor, noteTouch } from '@/components/popover';
import { pressFeedback, roundRipple } from '@/components/press-feedback';
import { colors, size } from '@/theme';
import { haptics } from '@/utils/haptics';

type Props = {
  icon: IconName;
  onPress?: () => void;
  /** Read by VoiceOver / TalkBack. Required: these buttons have no text. */
  label: string;
  /** Shown dimmed and not pressable (an action that does nothing right now). */
  disabled?: boolean;
  /** A toggle that is on (a page's Draw): its icon in the accent colour, and said so to VoiceOver. */
  selected?: boolean;
};

/** The 44 pt round glass icon button used for back, •••, +, search and the bell. */
export function GlassButton({ icon, onPress, label, disabled = false, selected }: Props) {
  // Its frame, for a menu it opens to sit beside it on an iPad (src/components/popover.ts).
  const ref = useRef<ComponentRef<typeof Pressable>>(null);
  return (
    <GlassSurface interactive style={{ width: size.iconButton, height: size.iconButton, borderRadius: size.iconButton / 2 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={disabled || selected !== undefined ? { disabled, ...(selected !== undefined ? { selected } : {}) } : undefined}
        disabled={disabled}
        hitSlop={6}
        ref={ref}
        onPressIn={(event) => {
          // Where it was pressed, at once (a menu may open on this very press), then its exact frame.
          noteTouch(event);
          ref.current?.measureInWindow((x, y, width, height) => noteAnchor({ x, y, width, height }));
        }}
        onPress={() => {
          haptics.tap();
          onPress?.();
        }}
        android_ripple={roundRipple}
        style={(state) => [{ flex: 1, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }, pressFeedback(state)]}>
        <Icon name={icon} size={20} color={selected ? colors.blue : colors.tx} />
      </Pressable>
    </GlassSurface>
  );
}
