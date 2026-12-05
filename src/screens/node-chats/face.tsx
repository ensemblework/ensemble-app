import { View } from 'react-native';

import { NodeFace } from '@/components/node-face';

/**
 * The face painter leaves room around the body for motion: the body is about
 * 0.56 of its canvas, where the mockups' faces fill about 0.88 of their box.
 * A chat face draws its canvas this much larger, centred on a box of the
 * mockup's size, so rows and headers match the designs (as `MemberCluster`
 * does for crews).
 */
const BODY_FILL = 0.88 / 0.56;

type Props = {
  appearance: { shape?: string; color?: string; eyes?: string } | undefined;
  /** The mockup's box: 56 in the chats list (the mockup's 52, a little larger), 34 in the header, 36 beside tools, 96 on an empty chat, 16 in a mention. */
  size: number;
  state?: string;
  animated?: boolean;
  label?: string;
};

export function ChatFace({ appearance, size, state, animated = false, label }: Props) {
  const canvas = Math.round(size * BODY_FILL);
  const shift = (canvas - size) / 2;
  return (
    <View accessible={Boolean(label)} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label} style={{ width: size, height: size }}>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: -shift, top: -shift }}>
        <NodeFace appearance={appearance ?? {}} size={canvas} state={state} animated={animated} time={0.4} />
      </View>
    </View>
  );
}
