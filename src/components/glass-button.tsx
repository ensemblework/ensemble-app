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

/** A toggle (`selected` given) clicks on or off; any other button taps. */
function toggleHaptic(selected: boolean | undefined) {
  if (selected === undefined) haptics.tap();
  else if (selected) haptics.toggleOff();
  else haptics.toggleOn();
}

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
          toggleHaptic(selected);
          onPress?.();
        }}
        android_ripple={roundRipple}
        style={(state) => [{ flex: 1, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }, pressFeedback(state)]}>
        <Icon name={icon} size={20} color={selected ? colors.blue : colors.tx} />
      </Pressable>
    </GlassSurface>
  );
}

export type GlassGroupItem = Omit<Props, 'disabled'> & { disabled?: boolean };

/**
 * Two or three of a screen's buttons in one glass capsule, 44 pt tall, each
 * button a 44 pt square in it (search and New thread on Agents home): one
 * calm shape at the top right instead of a row of separate circles. Each keeps
 * its own label, haptic, pressed state and popover anchor.
 */
export function GlassButtonGroup({ items }: { items: GlassGroupItem[] }) {
  return (
    <GlassSurface interactive style={{ height: size.iconButton, borderRadius: size.iconButton / 2, flexDirection: 'row', paddingHorizontal: 2 }}>
      {items.map((item) => (
        <GroupButton key={item.label} {...item} />
      ))}
    </GlassSurface>
  );
}

function GroupButton({ icon, onPress, label, disabled = false, selected }: GlassGroupItem) {
  const ref = useRef<ComponentRef<typeof Pressable>>(null);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={disabled || selected !== undefined ? { disabled, ...(selected !== undefined ? { selected } : {}) } : undefined}
      disabled={disabled}
      hitSlop={{ top: 6, bottom: 6 }}
      ref={ref}
      onPressIn={(event) => {
        noteTouch(event);
        ref.current?.measureInWindow((x, y, width, height) => noteAnchor({ x, y, width, height }));
      }}
      onPress={() => {
        toggleHaptic(selected);
        onPress?.();
      }}
      android_ripple={roundRipple}
      style={(state) => [{ width: size.iconButton - 2, height: size.iconButton, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }, pressFeedback(state)]}>
      <Icon name={icon} size={20} color={selected ? colors.blue : colors.tx} />
    </Pressable>
  );
}
