import { SymbolView } from 'expo-symbols';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import type { InkEraserMode } from '@/dom/page-editor/commands';

/**
 * The ink tool bar's tool glyphs, drawn as the web's tool row draws them (apps/hub-web/components/ink/tool-row.tsx):
 * a pen standing in the tray with its cone in the ink's colour, and a marker with its chisel tip in the
 * highlighter's. The eraser and the lasso are SF Symbols on iOS (`eraser`, `eraser.line.dashed` for erasing parts of
 * strokes, and `lasso`; iOS 16, under Expo Go's floor of 16.4), and the web's own drawings elsewhere (Android, the
 * web preview): its eraser block, with a gap under it for parts of strokes, and Lucide's lasso.
 */

export const GLYPH_WIDTH = 24;
export const GLYPH_HEIGHT = 28;

export function PenGlyph({ color, ink }: { color: string; ink: string }) {
  return (
    <Svg width={GLYPH_WIDTH} height={GLYPH_HEIGHT} viewBox="0 0 24 28">
      <Rect x={8.75} y={1.75} width={6.5} height={13} rx={1.6} fill="none" stroke={color} strokeWidth={1.5} />
      <Path d="M8.75 14.75 L12 24.6 L15.25 14.75 Z" fill={ink} stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
      <Path d="M8.75 5.25 H15.25" stroke={color} strokeWidth={1.5} />
    </Svg>
  );
}

export function HighlighterGlyph({ color, ink }: { color: string; ink: string }) {
  return (
    <Svg width={GLYPH_WIDTH} height={GLYPH_HEIGHT} viewBox="0 0 24 28">
      <Rect x={7.75} y={1.75} width={8.5} height={11.5} rx={1.8} fill="none" stroke={color} strokeWidth={1.5} />
      <Path d="M7.75 13.25 H16.25 L15 17 H9 Z" fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
      <Path d="M9.4 17 H14.6 L13.6 24.4 L10.4 22.4 Z" fill={ink} stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
    </Svg>
  );
}

/** What the eraser takes: whole strokes it touches, or only the parts of strokes under it. */
export type EraserMode = InkEraserMode;

export function EraserGlyph({ color, mode = 'stroke', size = 22 }: { color: string; mode?: EraserMode; size?: number }) {
  if (process.env.EXPO_OS === 'ios') {
    return <SymbolView name={mode === 'parts' ? 'eraser.line.dashed' : 'eraser'} tintColor={color} resizeMode="scaleAspectFit" style={{ width: size, height: size }} />;
  }
  // The web's eraser block (its sleeve over the top, the worn rubber end below), with a gap under it for parts.
  return (
    <Svg width={GLYPH_WIDTH} height={GLYPH_HEIGHT} viewBox="0 0 24 28">
      <Path d="M7.25 3.75 a1.5 1.5 0 0 1 1.5 -1.5 h6.5 a1.5 1.5 0 0 1 1.5 1.5 V13 H7.25 Z" fill={color} fillOpacity={0.22} stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
      <Path d="M7.25 13 H16.75 V19.6 Q16.75 21.4 15 21.6 L9 22.4 Q7.25 22.6 7.25 20.8 Z" fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
      <Path d="M9.5 6 V10 M12 6 V10 M14.5 6 V10" stroke={color} strokeWidth={1} strokeLinecap="round" opacity={0.7} />
      {mode === 'parts' ? <Path d="M2.5 26 H8 M16 26 H21.5" stroke={color} strokeWidth={1.5} strokeLinecap="round" /> : null}
    </Svg>
  );
}

export function LassoGlyph({ color, size = 22 }: { color: string; size?: number }) {
  if (process.env.EXPO_OS === 'ios') {
    return <SymbolView name="lasso" tintColor={color} resizeMode="scaleAspectFit" style={{ width: size, height: size }} />;
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M3.704 14.467a10 8 0 1 1 3.115 2.375" />
      <Path d="M7 22a5 5 0 0 1-2-3.994" />
      <Circle cx={5} cy={16} r={2} />
    </Svg>
  );
}
