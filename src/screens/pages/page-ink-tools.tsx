import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { GlassSurface } from '@/components/glass-surface';
import { Icon, type IconName } from '@/components/icon';
import type { InkDrawingTool, InkModeName, InkToolName, PageInkCommand, PageInkState } from '@/dom/page-editor/commands';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';
import { darkInk } from '@/vendor/drawing';
import { HIGHLIGHTER_COLORS, HIGHLIGHTER_WIDTHS, PEN_COLORS, PEN_WIDTHS } from '@/vendor/ink/theme';

/**
 * The page's ink tools, native (the page's web view does not scroll, so a tool row inside it would scroll away):
 * pen, highlighter, eraser and lasso, the colour and width of the pen or highlighter in hand, Undo and Redo, and
 * Done while the page's Draw is on. It shows once a pen has touched this page or Draw is on and takes no room (the
 * first stroke moves nothing): on an iPad floating under the header at its trailing end, under Draw (the header's
 * middle has no room with the list beside it); on a phone at the bottom, where the floating buttons are. Every
 * target is 44 pt, and the row fits a 375 pt phone in Draw (`inkRowWidth`). The colours and widths are the web's
 * own (src/vendor/ink/theme.ts), shown as the dark page draws them. `PageInkStatus` floats beside the row: marks
 * that lost their place (Show and Delete), ink not saved yet, and ink that couldn't be shown (Try again).
 */

const TOOLS: readonly { tool: InkToolName; icon: IconName; label: string }[] = [
  { tool: 'pen', icon: 'inkPen', label: 'Pen' },
  { tool: 'highlighter', icon: 'highlighter', label: 'Highlighter' },
  { tool: 'eraser', icon: 'eraser', label: 'Eraser' },
  { tool: 'lasso', icon: 'lasso', label: 'Lasso: select strokes' },
];

const TARGET = 44;
const DIVIDER = 1;
/** A tool's highlight is a circle (`radius.xl` is half a target), so it fits the pill this close to its ends. */
const ROW_PADDING = 2;
/** `GlassSurface`'s hairline edge, where there is no liquid glass (iOS before 26, Android). */
const EDGE = 1;

/**
 * The row's width in points: four tools, the colour, Undo and Redo, and in Draw the Done check, with two
 * dividers, the row's padding and the glass's edge: 360 pt in Draw, so a 375 pt phone fits it with its side
 * margins (`INK_ROW_MARGIN`, `page-ink-tools.test.tsx`).
 */
export function inkRowWidth(mode: InkModeName): number {
  const targets = TOOLS.length + 1 + 2 + (mode === 'draw' ? 1 : 0);
  return targets * TARGET + 2 * DIVIDER + 2 * ROW_PADDING + 2 * EDGE;
}

/** The phone's margin each side of the row. */
export const INK_ROW_MARGIN = space.xs;

/**
 * A swatch as the page shows it: on the dark page a pen's black draws white, a highlighter keeps its colour; on
 * light paper (a file's pages) every colour is itself.
 */
export function shownInk(color: string, tool: InkDrawingTool, paper: InkPaper = 'dark'): string {
  return tool === 'highlighter' || paper === 'light' ? color : darkInk(color);
}

/** What the ink is drawn on: the app's dark page, or light paper (a file's pages). */
export type InkPaper = 'dark' | 'light';

/** Whether a colour is too dark to see on the row's dark glass (a light paper's black pen). */
export function darkOnGlass(color: string): boolean {
  const hex = /^#([0-9a-f]{6})$/i.exec(color)?.[1];
  if (!hex) return false;
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! < 0.25;
}

/** A swatch's ring when it is not the one chosen: on light paper a dark colour gets a light ring, so it shows on the glass. */
function swatchRing(color: string, paper: InkPaper | undefined): string {
  return paper === 'light' && darkOnGlass(color) ? colors.mu : 'transparent';
}

/** A width's bar: in the ink's colour, or the row's text colour where that colour would not show on the glass. */
function widthBar(color: string, tool: InkDrawingTool, paper: InkPaper | undefined): string {
  return paper === 'light' && darkOnGlass(color) ? colors.tx2 : shownInk(color, tool, paper);
}

/** The tool whose colour and widths the row offers: the one in hand, or the pen or highlighter last in hand. */
export function styledTool(state: Pick<PageInkState, 'tool' | 'drawingTool'>): InkDrawingTool {
  return state.tool === 'pen' || state.tool === 'highlighter' ? state.tool : state.drawingTool;
}

/** The tool row: tools, the colour button (it opens `PageInkPalette`), Undo and Redo, and Done while Draw is on. */
export function PageInkRow({ state, mode, paletteOpen, onPalette, onCommand, onDone, paper }: { state: PageInkState; mode: InkModeName; paletteOpen: boolean; onPalette: (open: boolean) => void; onCommand: (command: PageInkCommand) => void; onDone: () => void; paper?: InkPaper }) {
  const styled = styledTool(state);
  const style = state.styles[styled];
  const colours = styled === 'highlighter' ? HIGHLIGHTER_COLORS : PEN_COLORS;
  const colourName = colours.find((swatch) => swatch.color === style.color)?.name ?? 'Colour';
  const send = (command: PageInkCommand) => {
    haptics.select();
    onCommand(command);
  };
  return (
    <GlassSurface style={{ borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', paddingHorizontal: ROW_PADDING }}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Ink tool" style={{ flexDirection: 'row' }}>
        {TOOLS.map((item) => (
          <ToolButton
            key={item.tool}
            icon={item.icon}
            label={item.label}
            role="radio"
            selected={state.tool === item.tool}
            onPress={() => {
              onPalette(false);
              send({ type: 'tool', tool: item.tool });
            }}
          />
        ))}
      </View>
      <Divider />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${styled === 'highlighter' ? 'Highlighter' : 'Pen'} colour and width: ${colourName}`}
        accessibilityState={{ expanded: paletteOpen }}
        onPress={() => {
          haptics.tap();
          onPalette(!paletteOpen);
        }}
        style={{ width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: shownInk(style.color, styled, paper), borderWidth: 2, borderColor: paletteOpen ? colors.blue : paper === 'light' && darkOnGlass(style.color) ? colors.mu : colors.line }} />
      </Pressable>
      <Divider />
      <ToolButton icon="undo" label="Undo ink" disabled={!state.canUndo} onPress={() => send({ type: 'undo' })} />
      <ToolButton icon="redo" label="Redo ink" disabled={!state.canRedo} onPress={() => send({ type: 'redo' })} />
      {mode === 'draw' ? (
        <ToolButton
          icon="check"
          label="Done drawing"
          tint={colors.blue}
          onPress={() => {
            haptics.tap();
            onPalette(false);
            onDone();
          }}
        />
      ) : null}
    </GlassSurface>
  );
}

/** The colours and widths of the pen or highlighter in hand; with strokes selected, they restyle those too (one palette, as on the web). */
export function PageInkPalette({ state, onCommand, paper }: { state: PageInkState; onCommand: (command: PageInkCommand) => void; paper?: InkPaper }) {
  const styled = styledTool(state);
  const style = state.styles[styled];
  const colours = styled === 'highlighter' ? HIGHLIGHTER_COLORS : PEN_COLORS;
  const widths = styled === 'highlighter' ? HIGHLIGHTER_WIDTHS : PEN_WIDTHS;
  const restyle = state.tool === 'lasso' && state.selection > 0;
  const send = (command: PageInkCommand) => {
    haptics.select();
    onCommand(command);
  };
  return (
    <GlassSurface style={{ borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', paddingHorizontal: ROW_PADDING }}>
      <View accessibilityRole="radiogroup" accessibilityLabel={`${styled === 'highlighter' ? 'Highlighter' : 'Pen'} colour`} style={{ flexDirection: 'row' }}>
        {colours.map((swatch) => (
          <Pressable
            key={swatch.color}
            accessibilityRole="radio"
            accessibilityLabel={swatch.name}
            accessibilityState={{ selected: swatch.color === style.color }}
            onPress={() => send({ type: 'style', tool: styled, color: swatch.color, restyleSelection: restyle })}
            style={{ width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: shownInk(swatch.color, styled, paper), borderWidth: 2, borderColor: swatch.color === style.color ? colors.blue : swatchRing(swatch.color, paper) }} />
          </Pressable>
        ))}
      </View>
      <Divider />
      <View accessibilityRole="radiogroup" accessibilityLabel="Width" style={{ flexDirection: 'row' }}>
        {widths.map((choice, index) => (
          <Pressable
            key={choice.width}
            accessibilityRole="radio"
            accessibilityLabel={choice.name}
            accessibilityState={{ selected: choice.width === style.width }}
            onPress={() => send({ type: 'style', tool: styled, width: choice.width, restyleSelection: restyle })}
            style={{ width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: choice.width === style.width ? colors.s3 : 'transparent' }}>
            <View style={{ width: 22, height: 4 + index * (styled === 'highlighter' ? 6 : 3), borderRadius: 4, backgroundColor: widthBar(style.color, styled, paper) }} />
          </Pressable>
        ))}
      </View>
    </GlassSurface>
  );
}

/**
 * The ink's status beside the tool row, as the web docks it under its row: marks that lost their place, ink not
 * saved yet, or ink that couldn't be shown (with Try again). It floats, so it never moves the text or the ink on
 * it as it comes and goes.
 */
export function PageInkStatus({ lost, problem, failed, onShow, onDelete, onRetry }: { lost: number; problem: string | null; failed: boolean; onShow: () => void; onDelete: () => void; onRetry?: () => void }) {
  return (
    <GlassSurface style={{ borderRadius: radius.lg, paddingHorizontal: space.md, maxWidth: inkRowWidth('draw') }}>
      {lost ? <LostInkBar count={lost} onShow={onShow} onDelete={onDelete} /> : null}
      {problem ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.xs, minHeight: TARGET }}>
          <AppText variant="caption" style={{ color: failed ? colors.red : colors.tx2, flexShrink: 1 }}>
            {problem}
          </AppText>
          {onRetry ? <TextButton label="Try again" accessibilityLabel="Try showing the ink again" onPress={onRetry} /> : null}
        </View>
      ) : null}
    </GlassSurface>
  );
}

/** "2 marks lost their place", with Show (back on the page near where they were) and Delete. */
export function LostInkBar({ count, onShow, onDelete }: { count: number; onShow: () => void; onDelete: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.xs }}>
      <AppText variant="caption" style={{ color: colors.tx2 }}>
        {count === 1 ? '1 mark lost its place' : `${count} marks lost their place`}
      </AppText>
      <TextButton label="Show" accessibilityLabel={count === 1 ? 'Show the lost mark' : 'Show lost marks'} onPress={onShow} />
      <TextButton label="Delete" accessibilityLabel={count === 1 ? 'Delete the lost mark' : 'Delete lost marks'} onPress={onDelete} />
    </View>
  );
}

function ToolButton({ icon, label, selected, disabled, tint, role = 'button', onPress }: { icon: IconName; label: string; selected?: boolean; disabled?: boolean; tint?: string; role?: 'button' | 'radio'; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(selected), disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: TARGET,
        height: TARGET,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.xl,
        backgroundColor: selected ? colors.s3 : pressed ? colors.s2 : 'transparent',
        opacity: disabled ? 0.35 : 1,
      })}>
      <Icon name={icon} size={20} color={tint ?? (selected ? colors.blue : colors.tx)} />
    </Pressable>
  );
}

function TextButton({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel?: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={{ height: TARGET, paddingHorizontal: space.sm, alignItems: 'center', justifyContent: 'center' }}>
      <AppText variant="chipTitle" style={{ color: colors.blue }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function Divider() {
  return <View style={{ width: DIVIDER, height: 24, backgroundColor: colors.line }} />;
}
