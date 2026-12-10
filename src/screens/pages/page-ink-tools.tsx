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
 * Done while the page's Draw is on. It shows once a pen has touched the page or Draw is on and takes no room (the
 * first stroke moves nothing): on an iPad in the header's middle, at the top as the iOS guidelines place a
 * drawing palette; on a phone at the bottom, where the floating buttons are. Every target is 44 pt. The colours and widths
 * are the web's own (src/vendor/ink/theme.ts), shown as the dark page draws them. Under it, when marks lost
 * their place: Show and Delete.
 */

const TOOLS: readonly { tool: InkToolName; icon: IconName; label: string }[] = [
  { tool: 'pen', icon: 'inkPen', label: 'Pen' },
  { tool: 'highlighter', icon: 'highlighter', label: 'Highlighter' },
  { tool: 'eraser', icon: 'eraser', label: 'Eraser' },
  { tool: 'lasso', icon: 'lasso', label: 'Lasso: select strokes' },
];

const TARGET = 44;

/** A swatch as the dark page shows it: a pen's black draws white there, a highlighter keeps its colour. */
export function shownInk(color: string, tool: InkDrawingTool): string {
  return tool === 'highlighter' ? color : darkInk(color);
}

/** The tool whose colour and widths the row offers: the one in hand, or the pen or highlighter last in hand. */
export function styledTool(state: Pick<PageInkState, 'tool' | 'drawingTool'>): InkDrawingTool {
  return state.tool === 'pen' || state.tool === 'highlighter' ? state.tool : state.drawingTool;
}

/** The tool row: tools, the colour button (it opens `PageInkPalette`), Undo and Redo, and Done while Draw is on. */
export function PageInkRow({ state, mode, paletteOpen, onPalette, onCommand, onDone }: { state: PageInkState; mode: InkModeName; paletteOpen: boolean; onPalette: (open: boolean) => void; onCommand: (command: PageInkCommand) => void; onDone: () => void }) {
  const styled = styledTool(state);
  const style = state.styles[styled];
  const colours = styled === 'highlighter' ? HIGHLIGHTER_COLORS : PEN_COLORS;
  const colourName = colours.find((swatch) => swatch.color === style.color)?.name ?? 'Colour';
  const send = (command: PageInkCommand) => {
    haptics.select();
    onCommand(command);
  };
  return (
    <GlassSurface style={{ borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 }}>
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
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: shownInk(style.color, styled), borderWidth: 2, borderColor: paletteOpen ? colors.blue : colors.line }} />
      </Pressable>
      <Divider />
      <ToolButton icon="undo" label="Undo ink" disabled={!state.canUndo} onPress={() => send({ type: 'undo' })} />
      <ToolButton icon="redo" label="Redo ink" disabled={!state.canRedo} onPress={() => send({ type: 'redo' })} />
      {mode === 'draw' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Done drawing"
          onPress={() => {
            haptics.tap();
            onPalette(false);
            onDone();
          }}
          style={{ height: TARGET, paddingHorizontal: space.md, alignItems: 'center', justifyContent: 'center' }}>
          <AppText variant="chipTitle" style={{ color: colors.blue }}>
            Done
          </AppText>
        </Pressable>
      ) : null}
    </GlassSurface>
  );
}

/** The colours and widths of the pen or highlighter in hand; with strokes selected, they restyle those too (one palette, as on the web). */
export function PageInkPalette({ state, onCommand }: { state: PageInkState; onCommand: (command: PageInkCommand) => void }) {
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
    <GlassSurface style={{ borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 }}>
      <View accessibilityRole="radiogroup" accessibilityLabel={`${styled === 'highlighter' ? 'Highlighter' : 'Pen'} colour`} style={{ flexDirection: 'row' }}>
        {colours.map((swatch) => (
          <Pressable
            key={swatch.color}
            accessibilityRole="radio"
            accessibilityLabel={swatch.name}
            accessibilityState={{ selected: swatch.color === style.color }}
            onPress={() => send({ type: 'style', tool: styled, color: swatch.color, restyleSelection: restyle })}
            style={{ width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: shownInk(swatch.color, styled), borderWidth: 2, borderColor: swatch.color === style.color ? colors.blue : 'transparent' }} />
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
            <View style={{ width: 22, height: 4 + index * (styled === 'highlighter' ? 6 : 3), borderRadius: 4, backgroundColor: shownInk(style.color, styled) }} />
          </Pressable>
        ))}
      </View>
    </GlassSurface>
  );
}

/** "2 marks lost their place", with Show (back on the page near where they were) and Delete. */
export function LostInkBar({ count, onShow, onDelete }: { count: number; onShow: () => void; onDelete: () => void }) {
  return (
    <GlassSurface style={{ borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingLeft: space.md, paddingRight: 4 }}>
      <AppText variant="caption" style={{ color: colors.tx2 }} accessibilityRole="text">
        {count === 1 ? '1 mark lost its place' : `${count} marks lost their place`}
      </AppText>
      <TextButton label="Show" onPress={onShow} />
      <TextButton label="Delete" onPress={onDelete} />
    </GlassSurface>
  );
}

function ToolButton({ icon, label, selected, disabled, role = 'button', onPress }: { icon: IconName; label: string; selected?: boolean; disabled?: boolean; role?: 'button' | 'radio'; onPress: () => void }) {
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
        borderRadius: radius.md,
        backgroundColor: selected ? colors.s3 : pressed ? colors.s2 : 'transparent',
        opacity: disabled ? 0.35 : 1,
      })}>
      <Icon name={icon} size={20} color={selected ? colors.blue : colors.tx} />
    </Pressable>
  );
}

function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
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
  return <View style={{ width: 1, height: 24, marginHorizontal: 2, backgroundColor: colors.line }} />;
}
