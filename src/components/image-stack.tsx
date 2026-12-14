import { Image, type ImageSource } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { withHaptic } from '@/components/haptic-press';
import { Icon } from '@/components/icon';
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

export type GridImage = StackImage & { name: string };

/**
 * Pictures in a Node chat message (DESIGN_SPEC §6.3), above its words: one picture at its own shape (at most
 * 260 × 260), two to four in two columns of 120 pt squares, more than four with "+N" on the fourth. All 12 pt
 * corners. A picture still loading (or one the phone may not read) is a grey square with its name. Tapping hands
 * them to the system: pictures never open inside the app.
 */
export function ImageGrid({ images, onPress, align = 'left' }: { images: readonly GridImage[]; onPress?: () => void; align?: 'left' | 'right' }) {
  const one = images.length === 1;
  // A picture's shape, once known, is kept for this launch: the row keeps its size when it is drawn again.
  const [ratio, setRatio] = useState<number | null>(() => (one ? (RATIOS.get(images[0]!.key) ?? null) : null));
  const shown = images.slice(0, 4);
  const more = images.length - shown.length;
  const label = one ? images[0]!.name : `${images.length} pictures`;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'image'}
      accessibilityLabel={label}
      accessibilityHint={onPress ? 'Opens the share menu' : undefined}
      disabled={!onPress}
      onPress={withHaptic(onPress)}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, width: one ? undefined : GRID * 2 + 4, alignSelf: align === 'right' ? 'flex-end' : 'flex-start', justifyContent: align === 'right' ? 'flex-end' : 'flex-start' }}>
      {shown.map((image, index) => {
        const size = one ? fitSize(ratio) : { width: GRID, height: GRID };
        return (
          <View key={image.key} style={{ ...size, borderRadius: radius.sm, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.s2 }}>
            {image.source ? (
              <Image
                source={image.source}
                contentFit="cover"
                style={{ flex: 1 }}
                transition={120}
                onLoad={
                  one
                    ? (event) => {
                        const next = event.source.width / Math.max(1, event.source.height);
                        RATIOS.set(image.key, next);
                        if (next !== ratio) setRatio(next);
                      }
                    : undefined
                }
              />
            ) : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 8, gap: 6 }}>
                <Icon name="photo" size={20} />
                <AppText variant="time" numberOfLines={2} style={{ textAlign: 'center' }}>
                  {image.name}
                </AppText>
              </View>
            )}
            {more > 0 && index === shown.length - 1 ? (
              <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.scrim }}>
                <AppText variant="headline" style={{ color: colors.tx }}>{`+${more}`}</AppText>
              </View>
            ) : null}
          </View>
        );
      })}
    </Pressable>
  );
}

/** Shapes of the pictures seen this launch, by key. */
const RATIOS = new Map<string, number>();

/** Two to four pictures: 120 pt squares. */
const GRID = 120;
/** One picture: its own shape, inside 260 × 260 (a square until it has loaded). */
const SINGLE = 260;

function fitSize(ratio: number | null): { width: number; height: number } {
  if (!ratio) return { width: 200, height: 200 };
  return ratio >= 1 ? { width: SINGLE, height: Math.round(SINGLE / ratio) } : { width: Math.round(SINGLE * ratio), height: SINGLE };
}
