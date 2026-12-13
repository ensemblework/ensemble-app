import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { ChoiceSheet } from '@/components/choice-sheet';
import { Icon } from '@/components/icon';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';
import { paperLayers } from '@/vendor/draw/paper';
import { DRAWING_BACKGROUNDS, DRAWING_BACKGROUND_LABELS, type DrawingBackground } from '@/vendor/shared/drawing-backgrounds';

/**
 * The Background picker (docs/SYSTEM_DESIGN.md §3, "Backgrounds"), as the web's `components/paper/background-picker.tsx`:
 * the twelve backgrounds as previews in a grid, one radio group; a pick sets it for every device at once (the host's
 * `DrawingSync.setBackground`, `PATCH /api/drawings/:kind/:id`). The previews are the web's own tiles
 * (`src/vendor/draw/paper.ts`), drawn natively: each preview is one SVG of copies of the tiles.
 */

export const PREVIEW_WIDTH = 72;
export const PREVIEW_HEIGHT = 54;

/** A tile's inner SVG from its CSS `url("data:image/svg+xml,…")`. */
function tileBody(image: string): string | null {
  const encoded = /^url\("data:image\/svg\+xml,(.*)"\)$/.exec(image)?.[1];
  if (!encoded) return null;
  return /<svg[^>]*>([\s\S]*)<\/svg>$/.exec(decodeURIComponent(encoded))?.[1] ?? null;
}

const num = (value: number) => Math.round(value * 100) / 100;

/**
 * A pattern's preview as one SVG, the web's swatch: at its own size, except writing lines at half size so it shows
 * several, a whole staff, and Cornell's margin rule near its left edge, at 2.4 times the lines' strength. Each CSS
 * layer's tile is repeated where its `background-repeat` repeats it (plain copies, which every platform's SVG draws
 * alike); the first layer is on top, as in CSS. Null for none.
 */
export function paperPreviewSvg(kind: DrawingBackground, width = PREVIEW_WIDTH, height = PREVIEW_HEIGHT): string | null {
  const lines = kind === 'ruled-narrow' || kind === 'ruled-wide' || kind === 'cornell';
  const layers = paperLayers(kind, { theme: 'dark', zoom: lines ? 0.5 : 1, x: 6, y: kind === 'staff' ? -14 : 6, cue: kind === 'cornell' ? 14 : undefined, contrast: 2.4 });
  if (!layers) return null;
  const drawn: string[] = [];
  for (const layer of layers) {
    const body = tileBody(layer.image);
    if (!body || layer.width <= 0 || layer.height <= 0) continue;
    const across = layer.repeat === 'repeat' || layer.repeat === 'repeat-x';
    const down = layer.repeat === 'repeat' || layer.repeat === 'repeat-y';
    // The first tile at or before the swatch's edge, as CSS places a repeating background from its position.
    const startX = across ? layer.x - Math.ceil(layer.x / layer.width) * layer.width : layer.x;
    const startY = down ? layer.y - Math.ceil(layer.y / layer.height) * layer.height : layer.y;
    const copies: string[] = [];
    for (let y = startY; y < height && (down || y === startY); y += layer.height) {
      for (let x = startX; x < width && (across || x === startX); x += layer.width) {
        copies.push(`<g transform='translate(${num(x)} ${num(y)})'>${body}</g>`);
      }
    }
    // Drawn last-first: CSS paints its first layer on top.
    drawn.unshift(copies.join(''));
  }
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}' viewBox='0 0 ${width} ${height}'>${drawn.join('')}</svg>`;
}

/** A pattern's swatch on the page's dark surface. */
export const PaperPreview = memo(function PaperPreview({ kind, width = PREVIEW_WIDTH, height = PREVIEW_HEIGHT, chosen = false }: { kind: DrawingBackground; width?: number; height?: number; chosen?: boolean }) {
  const xml = paperPreviewSvg(kind, width, height);
  return (
    <View style={{ width, height, borderRadius: radius.xs, borderWidth: chosen ? 2 : 1, borderColor: chosen ? colors.blue : colors.line, backgroundColor: colors.s2, overflow: 'hidden' }}>
      {xml ? <SvgXml xml={xml} width={width} height={height} /> : null}
    </View>
  );
});

/**
 * The picker in a sheet: the grid of previews (four a row), the one in use ticked. Picking closes it; `onPick` gets
 * the choice (the same one again changes nothing).
 */
export function BackgroundSheet({ visible, value, onPick, onClose }: { visible: boolean; value: DrawingBackground; onPick: (kind: DrawingBackground) => void; onClose: () => void }) {
  return (
    <ChoiceSheet visible={visible} title="Background" subtitle="Behind the ink, for everyone who opens it." onClose={onClose}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Background" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.md, paddingBottom: space.md }}>
        {DRAWING_BACKGROUNDS.map((kind) => {
          const chosen = kind === value;
          return (
            <Pressable
              key={kind}
              accessibilityRole="radio"
              accessibilityLabel={DRAWING_BACKGROUND_LABELS[kind]}
              accessibilityState={{ selected: chosen }}
              onPress={() => {
                haptics.select();
                onClose();
                if (kind !== value) onPick(kind);
              }}
              style={({ pressed }) => ({ width: PREVIEW_WIDTH + space.sm * 2, alignItems: 'center', gap: space.xxs, paddingVertical: space.xs, borderRadius: radius.sm, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
              <View>
                <PaperPreview kind={kind} chosen={chosen} />
                {chosen ? (
                  <View style={{ position: 'absolute', top: 4, right: 4 }}>
                    <Icon name="check" size={13} color={colors.blue} />
                  </View>
                ) : null}
              </View>
              <AppText variant="caption" numberOfLines={2} style={{ color: chosen ? colors.tx : colors.tx2, textAlign: 'center' }}>
                {DRAWING_BACKGROUND_LABELS[kind]}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </ChoiceSheet>
  );
}
