import { NodeFaceCanvas, type NodeFaceProps } from '@/components/node-face-canvas';

export {
  FACE_COLORS,
  FACE_EYES,
  FACE_SHAPES,
  FACE_STATES,
  LEGACY_EYES,
  LEGACY_SHAPE,
  NODE_COLORS,
  faceFromStatus,
  normalizeFace,
} from '@/components/node-face-model';
export type { FaceDrawSpec, NodeAppearance, NodeEyes, NodeShape, NodeState } from '@/components/node-face-model';
export type { NodeFaceProps } from '@/components/node-face-canvas';

/**
 * Node character on the phone. The web preview loads CanvasKit first
 * (`node-face.web.tsx`) because Skia reads it at import time.
 * Any `#RRGGBB` is allowed. Picker shapes include gumdrop. Legacy stored
 * names (`puff`, `capsule`, `line`, `wide`, `star`, `soft`) draw as their fallbacks.
 */
export function NodeFace(props: NodeFaceProps) {
  return <NodeFaceCanvas {...props} />;
}
