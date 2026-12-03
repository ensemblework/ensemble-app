import { Canvas, Circle, Group, Oval, RadialGradient, vec } from '@shopify/react-native-skia';

/**
 * Node character face, drawn with Skia.
 *
 * PLACEHOLDER: this draws only the "orb" shape with dot eyes. The real faces
 * (9 shapes, 8 colours, 3 eye styles, idle/thinking/working/error/sleeping
 * states) are drawn on a 2D canvas by `apps/node-web/lib/node-face.js` in
 * ensemblework/ensemble-node. Port that file to Skia paths here so the phone
 * and the web draw identical faces. See docs/PLAN.md, "Node faces".
 */

export const NODE_COLORS = ['#D7B56F', '#7FB3D5', '#E07A5F', '#81B29A', '#B39DDB', '#F2CC8F', '#5FB4A2', '#E8A3B5'] as const;
export type NodeShape = 'orb' | 'square' | 'spark' | 'hex' | 'leaf' | 'compass' | 'pebble' | 'bloom' | 'gumdrop';
export type NodeEyes = 'dot' | 'happy' | 'sleepy';

export type NodeAppearance = {
  shape: NodeShape;
  color: string;
  eyes: NodeEyes;
};

type Props = {
  appearance: NodeAppearance;
  size?: number;
};

export function NodeFace({ appearance, size = 52 }: Props) {
  const r = size / 2;
  const eyeR = size * 0.045;
  return (
    <Canvas style={{ width: size, height: size }} accessibilityLabel="Node avatar">
      <Group>
        <Circle cx={r} cy={r} r={r * 0.92}>
          <RadialGradient c={vec(r * 0.7, r * 0.6)} r={r * 1.2} colors={[lighten(appearance.color), appearance.color]} />
        </Circle>
        <Oval x={r - size * 0.16} y={r - eyeR} width={eyeR * 2} height={eyeR * 2.6} color="#1a1a1a" />
        <Oval x={r + size * 0.16 - eyeR * 2} y={r - eyeR} width={eyeR * 2} height={eyeR * 2.6} color="#1a1a1a" />
      </Group>
    </Canvas>
  );
}

function lighten(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.min(255, Math.round(c + (255 - c) * 0.35));
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix);
  return `rgb(${r},${g},${b})`;
}
