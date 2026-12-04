import { Image } from 'expo-image';
import { Canvas, Picture, Skia, type SkPicture } from '@shopify/react-native-skia';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { paintNodeFace, recordNodeFace } from '@/components/node-face-paint';
import { normalizeFace, type FaceDrawSpec } from '@/components/node-face-model';

export type NodeFaceProps = {
  /** Stored look. Legacy names (`puff`, `line`, …) are drawn as their S4 fallbacks. */
  appearance: { shape?: string; color?: string; eyes?: string };
  size?: number;
  state?: string;
  /** Live motion. Lists pass false and a fixed `time` so rows stay cheap. */
  animated?: boolean;
  time?: number;
  think?: string;
  work?: string;
  phase?: number;
  label?: string;
};

/**
 * Draws one face. On web this module is imported only after CanvasKit has
 * loaded, because Skia's web build reads `global.CanvasKit` at import time.
 */
export function NodeFaceCanvas(props: NodeFaceProps) {
  if (process.env.EXPO_OS === 'web') return <NodeFaceImage {...props} />;
  return <NodeFacePicture {...props} />;
}

/**
 * Web preview. The Skia `<Canvas>` wants a WebGL context per face, and a
 * page of them loses the context. A CPU surface encoded to a PNG matches
 * the phone, which draws the same painter into a native canvas.
 */
function NodeFaceImage({ appearance, size = 52, state, animated = false, time = 0.4, think, work, phase = 0, label = 'Node' }: NodeFaceProps) {
  const [uri, setUri] = useState<string | null>(null);
  const shape = appearance.shape;
  const color = appearance.color;
  const eyes = appearance.eyes;
  useEffect(() => {
    let live = true;
    let frame = 0;
    const paint = (at: number) => {
      try {
        const surface = Skia.Surface.Make(size, size);
        if (!surface) return;
        paintNodeFace(Skia, surface.getCanvas(), size, size, { shape, color, eyes, state, think, work, phase, time: at, intensity: 0.7 });
        surface.flush();
        const snapshot = surface.makeImageSnapshot();
        const base64 = snapshot.encodeToBase64(4);
        snapshot.dispose();
        surface.dispose();
        if (live) setUri(`data:image/png;base64,${base64}`);
      } catch (error) {
        // Let the next frame try again instead of freezing the face.
        busy.current = false;
        console.error(error);
      }
    };
    if (!animated) {
      paint(time);
      return () => {
        live = false;
      };
    }
    const start = performance.now();
    const loop = (now: number) => {
      paint((now - start) / 1000);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      live = false;
      cancelAnimationFrame(frame);
    };
  }, [animated, color, eyes, phase, shape, size, state, think, time, work]);
  const look = normalizeFace({ shape, eyes, color, state });
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${label}, ${look.shape}, ${look.eyes} eyes, ${look.state}`} style={{ width: size, height: size }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} /> : null}
    </View>
  );
}

function NodeFacePicture({ appearance, size = 52, state, animated = false, time = 0.4, think, work, phase = 0, label = 'Node' }: NodeFaceProps) {
  const [picture, setPicture] = useState<SkPicture | null>(null);
  const current = useRef<SkPicture | null>(null);
  const busy = useRef(false);

  const shape = appearance.shape;
  const color = appearance.color;
  const eyes = appearance.eyes;

  useEffect(() => {
    const spec: FaceDrawSpec = { shape, color, eyes, state, think, work, phase, time, intensity: 0.7 };
    let frame = 0;
    const adopt = (next: SkPicture) => {
      const previous = current.current;
      current.current = next;
      setPicture(next);
      if (previous && previous !== next) requestAnimationFrame(() => previous.dispose());
    };
    const draw = (at: number) => {
      try {
        adopt(recordNodeFace(Skia, size, { ...spec, time: at }));
      } catch (error) {
        // Let the next frame try again instead of freezing the face.
        busy.current = false;
        console.error(error);
      }
    };
    if (!animated) {
      draw(time);
      return () => {
        current.current?.dispose();
        current.current = null;
      };
    }
    const start = performance.now();
    const loop = (now: number) => {
      if (!busy.current) {
        busy.current = true;
        draw((now - start) / 1000);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      current.current?.dispose();
      current.current = null;
    };
  }, [animated, color, eyes, phase, shape, size, state, think, time, work]);

  useEffect(() => {
    busy.current = false;
  }, [picture]);

  const look = normalizeFace({ shape, eyes, color, state });
  const described = `${label}, ${look.shape}, ${look.eyes} eyes, ${look.state}`;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={described} style={{ width: size, height: size }}>
      <Canvas style={{ width: size, height: size }}>{picture ? <Picture picture={picture} /> : null}</Canvas>
    </View>
  );
}
