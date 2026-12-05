import { Image, type ImageSource } from 'expo-image';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { withHaptic } from '@/components/haptic-press';
import { colors, radius } from '@/theme';

export type StackImage = {
  key: string;
  /** The picture (an authorised URL, a local file). Without one the card draws a placeholder. */
  source?: ImageSource | null;
};

type Props = {
  images: readonly StackImage[];
  /** "4 images". Defaults to the count. */
  label?: string;
  /** Muted line under the label: "Screenshots · Codex". */
  caption?: string;
  /** Hands the pictures to the system (share sheet, Quick Look). Images never open inside the app. */
  onPress?: () => void;
};

/** Card size and where each of the top three sits (`.stack .im` in the thread mockup). */
const CARD = { width: 118, height: 150 } as const;
const SPOTS = [
  { left: 2, top: 10, rotate: '-9deg' },
  { left: 32, top: 4, rotate: '0deg' },
  { left: 62, top: 10, rotate: '9deg' },
] as const;
const FILLS = [colors.stackBlue, colors.stackPurple, colors.stackGreen] as const;

/**
 * Photos in a chat or a thread: up to three cards fanned out, the newest on
 * top, with the count beside them (design/02-agents/03-thread-artifacts.png).
 * Tapping hands them to the system; pictures are never opened in the app.
 */
export function ImageStack({ images, label, caption, onPress }: Props) {
  const shown = images.slice(-3);
  // One or two pictures sit at the right-hand spots, so the stack keeps its lean.
  const spots = SPOTS.slice(SPOTS.length - shown.length);
  // …and the stack starts at the left edge, so the label sits beside the cards.
  const shift = (spots[0]?.left ?? SPOTS[0].left) - SPOTS[0].left;
  const count = label ?? `${images.length} ${images.length === 1 ? 'image' : 'images'}`;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'image'}
      accessibilityLabel={caption ? `${count}, ${caption}` : count}
      accessibilityHint={onPress ? 'Opens the share menu' : undefined}
      disabled={!onPress}
      onPress={withHaptic(onPress)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ width: 200 - shift, height: 170, marginLeft: 12 }}>
        {shown.map((image, index) => {
          const spot = spots[index]!;
          return (
            <View
              key={image.key}
              style={{
                position: 'absolute',
                left: spot.left - shift,
                top: spot.top,
                width: CARD.width,
                height: CARD.height,
                borderRadius: radius.lg,
                borderCurve: 'continuous',
                borderWidth: 1,
                borderColor: colors.glassLine,
                backgroundColor: FILLS[(images.length - shown.length + index) % FILLS.length],
                overflow: 'hidden',
                transform: [{ rotate: spot.rotate }],
                boxShadow: `0 12px 26px ${colors.shadow}`,
              }}>
              {image.source ? <Image source={image.source} contentFit="cover" style={{ flex: 1 }} transition={120} /> : <Placeholder />}
            </View>
          );
        })}
      </View>
      <View style={{ flexShrink: 1, marginLeft: -14 }}>
        <AppText variant="chipTitle" style={{ color: colors.tx2 }}>
          {count}
        </AppText>
        {caption ? (
          <AppText variant="caption" numberOfLines={1} style={{ marginTop: 2 }}>
            {caption}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The skeleton lines drawn on a card with no picture yet. */
function Placeholder() {
  return (
    <View style={{ padding: 12, gap: 7 }}>
      <View style={{ height: 7, width: '55%', borderRadius: radius.capsule, backgroundColor: colors.glassLine }} />
      <View style={{ height: 7, width: '80%', borderRadius: radius.capsule, backgroundColor: colors.glassLine }} />
      <View style={{ height: 34, borderRadius: radius.link, backgroundColor: colors.glass, marginVertical: 1 }} />
      <View style={{ height: 7, width: '65%', borderRadius: radius.capsule, backgroundColor: colors.glassLine }} />
    </View>
  );
}
