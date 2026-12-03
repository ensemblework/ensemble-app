import { useEffect, useState, type ComponentType } from 'react';
import { View } from 'react-native';

import type { NodeFaceProps } from '@/components/node-face-canvas';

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
 * Web preview of a node face. CanvasKit has to be on `global` before the
 * painter module loads, or Skia is built against an empty CanvasKit.
 */
export function NodeFace(props: NodeFaceProps) {
  const [Face, setFace] = useState<ComponentType<NodeFaceProps> | null>(null);
  useEffect(() => {
    let live = true;
    void loadWebFace().then((Component) => {
      if (live) setFace(() => Component);
    });
    return () => {
      live = false;
    };
  }, []);
  const size = props.size ?? 52;
  if (!Face) return <View style={{ width: size, height: size }} />;
  return <Face {...props} />;
}

async function loadWebFace() {
  const { LoadSkiaWeb } = await import('@shopify/react-native-skia/lib/module/web');
  await LoadSkiaWeb({ locateFile: () => '/canvaskit.wasm' });
  const canvas = await import('@/components/node-face-canvas');
  return canvas.NodeFaceCanvas;
}
