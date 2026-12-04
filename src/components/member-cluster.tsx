import { View } from 'react-native';

import { NodeFace, type NodeFaceProps } from '@/components/node-face';

export type ClusterMember = {
  id: string;
  appearance: NodeFaceProps['appearance'];
  name?: string;
};

type Props = {
  /** The crew's nodes. Up to four are drawn. */
  members: readonly ClusterMember[];
  /** The square's side. Mockups: 54 in the Chats list, 40 in the crew chat header, 120 on the crew profile. */
  size?: number;
  /** Each face's side. Mockups: 36 at 54, 24 at 40, 68 at 120. Defaults to two thirds of `size`. */
  faceSize?: number;
  /** Spoken label. Defaults to the member count. */
  label?: string;
};

/**
 * The face painter leaves room around the body for motion: the body is about
 * 0.56 of the canvas, where the mockups' blobs fill about 0.88. The cluster
 * draws each canvas this much larger, centred on its spot, so the bodies
 * overlap as drawn.
 */
const BODY_FILL = 0.88 / 0.56;

/**
 * A crew's avatar: member faces in the corners of a square, later ones on top
 * (`.cl` in the v5 Node mockups). One face sits in the middle; two sit on the
 * diagonal.
 */
export function MemberCluster({ members, size = 54, faceSize = Math.round((size * 2) / 3), label }: Props) {
  const shown = members.slice(0, 4);
  const far = size - faceSize;
  const middle = far / 2;
  const spots: readonly (readonly [number, number])[] =
    shown.length === 1
      ? [[middle, middle]]
      : shown.length === 2
        ? [
            [0, 0],
            [far, far],
          ]
        : [
            [0, 0],
            [far, 0],
            [0, far],
            [far, far],
          ];
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label ?? `Crew, ${members.length} ${members.length === 1 ? 'member' : 'members'}`}
      style={{ width: size, height: size }}>
      {shown.map((member, index) => {
        const [left, top] = spots[index] ?? [0, 0];
        const canvas = Math.round(faceSize * BODY_FILL);
        const shift = (canvas - faceSize) / 2;
        return (
          <View
            key={member.id}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
            style={{ position: 'absolute', left: left - shift, top: top - shift }}>
            <NodeFace appearance={member.appearance} size={canvas} animated={false} label={member.name} />
          </View>
        );
      })}
    </View>
  );
}
