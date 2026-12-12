import { useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, View, type AccessibilityActionEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { GlassSurface } from '@/components/glass-surface';
import { Icon, type IconName } from '@/components/icon';
import type { InkDrawingTool, InkModeName, InkToolName, PageInkCommand, PageInkState } from '@/dom/page-editor/commands';
import { ActionMenu, type MenuGroup, type MenuItem } from '@/screens/node-create/action-menu';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';
import { darkInk, strokeSvgPath } from '@/vendor/drawing';
import { HIGHLIGHTER_COLORS, HIGHLIGHTER_WIDTHS, PEN_COLORS, PEN_WIDTHS } from '@/vendor/ink/theme';

import { EraserGlyph, HighlighterGlyph, LassoGlyph, PenGlyph, type EraserMode } from './ink-glyphs';

/**
 * The pen bar: the ink tools of a page, a diagram and a file's pages, native (a page's web view does not scroll, so a
 * bar inside it would scroll away), and the same as the web's tool row (apps/hub-web/components/ink/tool-row.tsx):
 * pen, highlighter, eraser and lasso, the colours and widths of the pen or highlighter in hand (inline where the bar
 * has the web's room for them, else one colour button with a palette), Undo and Redo, Done while Draw is on, and a
 * menu (the eraser's two kinds, Background where a drawing has one, Collapse, and Hide drawing tools on this device).
 * Tapping the tool in hand again switches between it and the eraser, as the web's quick switch. Every target is
 * 44 pt; a bar too short for all of them puts Done, then Redo, then Undo in its menu (`barLayout`). The colours and
 * widths are the web's own (src/vendor/ink/theme.ts), shown as the page draws them, and the width samples are drawn
 * by the web's stroke engine. No keyboard-shortcut hints: this is a touch screen. `InkBar` (ink-bar.tsx) places it.
 */

const TARGET = 44;
/** A phone's row: targets 40 pt wide (44 tall), as the web's narrowest row, so the eraser's options fit beside them. */
const TARGET_TIGHT = 40;
/** The eraser's options, beside it (the web's `.ink-more`). */
const CHEVRON = 22;
/** The web's `.ink-row` padding; a phone's bar keeps 2 pt (a tool's highlight still fits its rounded end). */
const ROW_PADDING = 4;
const ROW_PADDING_TIGHT = 2;
/** The glass's hairline edge, where there is no liquid glass (iOS before 26, Android). */
const EDGE = 1;
/** Between controls on a bar with room; none on a phone's, as the web's narrowest row has none. */
const GAP = 2;
/** A divider and its margin each side (the web's `.ink-sep`). */
const SEP = 9;
/** Done as words, on a horizontal bar with room (the web's `.ink-done`). */
const DONE_WIDE = 76;
/** The web's thresholds: below 900 pt colours and widths fold into one button; below 440 pt no dividers, Done a tick. */
export const INLINE_STYLE_MIN = 900;
export const DIVIDERS_MIN = 440;

/** The phone's margin each side of the bar. */
export const INK_ROW_MARGIN = space.xs;

/** What the ink is drawn on: the app's dark page, or light paper (a file's pages). */
export type InkPaper = 'dark' | 'light';

/**
 * A swatch as the page shows it: on the dark page a pen's black draws white, a highlighter keeps its colour; on
 * light paper (a file's pages) every colour is itself.
 */
export function shownInk(color: string, tool: InkDrawingTool, paper: InkPaper = 'dark'): string {
  return tool === 'highlighter' || paper === 'light' ? color : darkInk(color);
}

/** Whether a colour is too dark to see on the bar's dark glass (a light paper's black pen). */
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

/** A width's sample: in the ink's colour, or the bar's text colour where that colour would not show on the glass. */
function sampleInk(color: string, tool: InkDrawingTool, paper: InkPaper | undefined): string {
  return paper === 'light' && darkOnGlass(color) ? colors.tx2 : shownInk(color, tool, paper);
}

/** The tool whose colour and widths the bar offers: the one in hand, or the pen or highlighter last in hand. */
export function styledTool(state: Pick<PageInkState, 'tool' | 'drawingTool'>): InkDrawingTool {
  return state.tool === 'pen' || state.tool === 'highlighter' ? state.tool : state.drawingTool;
}

/**
 * The quick switch, the web's `toggleTool`: a tap on the tool in hand goes back to the one picked before it (so the
 * pen and the eraser swap), or with none before, to the eraser, and from the eraser to the pen or highlighter in hand.
 */
export function toolAfterTap(state: Pick<PageInkState, 'tool' | 'drawingTool' | 'previousTool'>, tapped: InkToolName): InkToolName {
  if (tapped !== state.tool) return tapped;
  const previous = state.previousTool ?? null;
  return previous && previous !== state.tool ? previous : state.tool === 'eraser' ? state.drawingTool : 'eraser';
}

/** Whether the bar offers "Pencil types text here": a page's text, on an iPad (Scribble), once a pen was seen. */
export function offersPencilTypes(state: Pick<PageInkState, 'pencilText' | 'penSeen'>, ipad: boolean): boolean {
  return Boolean(ipad && state.pencilText && state.penSeen);
}

export const ERASER_NAMES: Record<EraserMode, string> = { stroke: 'Erase whole strokes', parts: 'Erase parts of strokes' };

/** What a bar of this length shows, and what goes into its menu instead. */
export type BarLayout = {
  /** Colours and widths in the bar (else one colour button with a palette). */
  inline: boolean;
  dividers: boolean;
  /** A target's width along a row: 44 pt, or 40 on a phone's row (always 44 tall). */
  targetWidth: number;
  /** Done while Draw is on: as words, a tick, or in the menu. */
  done: 'words' | 'tick' | 'menu' | null;
  /** Undo and Redo in the bar, or in the menu where the bar is too short for them. */
  undo: boolean;
  redo: boolean;
  /** "Pencil types text here" (an iPad's page): a toggle in the bar, in the menu where there is no room, or not offered. */
  pencil: 'bar' | 'menu' | null;
  /** The eraser's two ways: a chevron beside it (a row), in the menu (a column, or no room), or not offered. */
  eraserOptions: 'bar' | 'menu' | null;
  /** The bar's own length along its axis, padding and edge included. */
  length: number;
};

/**
 * The bar's length for what it shows (the sum `barLayout` plans with; the tests hold the drawn bar to it): its
 * targets, its dividers, controls of their own widths (Done, the eraser's chevron), the gaps between them all on a
 * bar with dividers, and the padding and edge.
 */
export function barLength(parts: { targets: number; targetWidth?: number; dividers: number; gaps: boolean; extras?: readonly number[] }): number {
  const extras = parts.extras ?? [];
  const children = parts.targets + parts.dividers + extras.length;
  const gaps = parts.gaps ? Math.max(0, children - 1) * GAP : 0;
  const extra = extras.reduce((sum, width) => sum + width, 0);
  return parts.targets * (parts.targetWidth ?? TARGET) + parts.dividers * SEP + extra + gaps + 2 * (parts.gaps ? ROW_PADDING : ROW_PADDING_TIGHT) + 2 * EDGE;
}

/**
 * Lays the bar out for the room it has (`room`, along its axis), as the web lays its row out: tools, the eraser's
 * options, five colours, the widths, Undo, Redo, the Pencil toggle and Done on a wide row; colours folded into one
 * button below 900 pt; no dividers and 40 pt targets below 440 pt (a phone). What still doesn't fit goes into the
 * menu, in this order: the Pencil toggle, Done in words (a tick then), Done, the eraser's options, Redo, Undo. Four
 * tools, the colour and the menu always show.
 */
export function barLayout({
  room,
  vertical,
  draw,
  inlineAllowed = true,
  tool = 'pen',
  pencil = false,
  eraserModes = 1,
}: {
  room: number;
  vertical: boolean;
  draw: boolean;
  inlineAllowed?: boolean;
  tool?: InkDrawingTool;
  pencil?: boolean;
  /** How many ways the eraser has (the ink layer's `eraserModes`): two offer its options. */
  eraserModes?: number;
}): BarLayout {
  const inline = !vertical && inlineAllowed && room >= INLINE_STYLE_MIN;
  const dividers = room >= DIVIDERS_MIN;
  const targetWidth = !vertical && !dividers ? TARGET_TIGHT : TARGET;
  const styleTargets = inline ? (tool === 'highlighter' ? HIGHLIGHTER_COLORS.length + HIGHLIGHTER_WIDTHS.length : PEN_COLORS.length + PEN_WIDTHS.length) : 1;
  type Plan = Omit<BarLayout, 'inline' | 'dividers' | 'targetWidth' | 'length'>;
  const sizeOf = (plan: Plan) =>
    barLength({
      // Four tools, the colour (or colours and widths), Undo, Redo, the Pencil toggle, and the menu.
      targets: 4 + styleTargets + (plan.undo ? 1 : 0) + (plan.redo ? 1 : 0) + (plan.pencil === 'bar' ? 1 : 0) + 1,
      targetWidth,
      dividers: dividers ? (inline ? 3 : 2) - (plan.undo || plan.redo ? 0 : 1) : 0,
      gaps: dividers,
      extras: [...(plan.done === 'words' ? [DONE_WIDE] : plan.done === 'tick' ? [TARGET] : []), ...(plan.eraserOptions === 'bar' ? [CHEVRON] : [])],
    });
  let plan: Plan = {
    done: draw ? (!vertical && dividers ? 'words' : 'tick') : null,
    undo: true,
    redo: true,
    pencil: pencil ? 'bar' : null,
    eraserOptions: eraserModes > 1 ? (vertical ? 'menu' : 'bar') : null,
  };
  const drops: ((now: Plan) => Plan | null)[] = [
    (now) => (now.pencil === 'bar' ? { ...now, pencil: 'menu' } : null),
    (now) => (now.done === 'words' ? { ...now, done: 'tick' } : null),
    (now) => (now.done === 'tick' ? { ...now, done: 'menu' } : null),
    (now) => (now.eraserOptions === 'bar' ? { ...now, eraserOptions: 'menu' } : null),
    (now) => (now.redo ? { ...now, redo: false } : null),
    (now) => (now.undo ? { ...now, undo: false } : null),
  ];
  for (const drop of [null, ...drops]) {
    const next = drop ? drop(plan) : plan;
    if (!next) continue;
    plan = next;
    const length = sizeOf(plan);
    if (length <= room) return { inline, dividers, targetWidth, ...plan, length };
  }
  return { inline, dividers, targetWidth, ...plan, length: sizeOf(plan) };
}

export type InkRowProps = {
  state: PageInkState;
  mode: InkModeName;
  layout: BarLayout;
  vertical?: boolean;
  paletteOpen: boolean;
  onPalette: (open: boolean) => void;
  onCommand: (command: PageInkCommand) => void;
  onDone: () => void;
  onCollapse: () => void;
  onHide: () => void;
  /** The drawing's background picker, where the drawing has one (a menu item). */
  onBackground?: () => void;
  paper?: InkPaper;
  /** The bar's places (Move to the top, …): for VoiceOver and anyone who would rather not drag it. */
  moves?: readonly { label: string; checked: boolean; onPress: () => void }[];
  /** "Pencil types text here", where offered (`offersPencilTypes`): this device's choice and its switch. */
  pencilTypes?: { on: boolean; onChange: (on: boolean) => void };
  /** The eraser's way on this device (kept natively) and its choice; picking one also takes up the eraser. */
  erase?: { mode: EraserMode; onChange: (mode: EraserMode) => void };
};

/** The pen bar, as a row or (at the left or right edge) a column. */
export function PageInkRow({ state, mode, layout, vertical = false, paletteOpen, onPalette, onCommand, onDone, onCollapse, onHide, onBackground, paper, moves, pencilTypes, erase }: InkRowProps) {
  const styled = styledTool(state);
  const style = state.styles[styled];
  const colours = styled === 'highlighter' ? HIGHLIGHTER_COLORS : PEN_COLORS;
  const colourName = colours.find((swatch) => swatch.color === style.color)?.name ?? 'Colour';
  const modes = state.eraserModes ?? ['stroke'];
  const eraser: EraserMode = modes.length > 1 ? (erase?.mode ?? 'stroke') : 'stroke';
  const send = (command: PageInkCommand) => {
    haptics.select();
    onCommand(command);
  };
  const chooseErase = (mode: EraserMode) => {
    haptics.select();
    erase?.onChange(mode);
    if (state.tool !== 'eraser') onCommand({ type: 'tool', tool: 'eraser' });
  };
  const w = vertical ? TARGET : layout.targetWidth;
  const pick = (tapped: InkToolName) => {
    onPalette(false);
    const next = toolAfterTap(state, tapped);
    // The tool in hand again is the layer's own switch (it knows the tool before); another tool is just picked.
    send(tapped === state.tool ? { type: 'toggleTool' } : { type: 'tool', tool: tapped });
    // The quick switch says where it went, as the bar's selection moves without a tap on that tool.
    if (next !== tapped) AccessibilityInfo.announceForAccessibility(TOOL_NAMES[next]);
  };
  // A pen's own buttons (its eraser end, its barrel) hold a tool for now: the bar shows it in hand, as the web's row.
  const inHand = state.heldTool ?? state.tool;
  const hintFor = (tool: InkToolName) => (tool === state.tool ? `Tap again for the ${TOOL_NAMES[toolAfterTap(state, tool)].toLowerCase()}.` : undefined);
  const ink = (tool: InkDrawingTool) => shownInk(state.styles[tool].color, tool, paper);

  const menu = barMenu({ state, mode, layout, send, onDone, onCollapse, onHide, onBackground, moves, pencilTypes, erase: erase ? { mode: eraser, onChange: chooseErase } : undefined });
  const eraserChoices: MenuGroup[] = [{ key: 'eraser', items: eraserItems(modes, eraser, chooseErase) }];

  const gap = layout.dividers ? GAP : 0;
  return (
    <GlassSurface style={{ borderRadius: radius.md }}>
      <View
        accessibilityRole="toolbar"
        accessibilityLabel="Drawing tools"
        style={{ flexDirection: vertical ? 'column' : 'row', alignItems: 'center', padding: layout.dividers ? ROW_PADDING : ROW_PADDING_TIGHT, gap }}>
        <View accessibilityRole="radiogroup" accessibilityLabel="Tool" style={{ flexDirection: vertical ? 'column' : 'row', gap }}>
          <ToolButton label="Pen" hint={hintFor('pen')} selected={inHand === 'pen'} vertical={vertical} width={w} onPress={() => pick('pen')}>
            <PenGlyph color={inHand === 'pen' ? colors.tx : colors.tx2} ink={ink('pen')} />
          </ToolButton>
          <ToolButton label="Highlighter" hint={hintFor('highlighter')} selected={inHand === 'highlighter'} vertical={vertical} width={w} onPress={() => pick('highlighter')}>
            <HighlighterGlyph color={inHand === 'highlighter' ? colors.tx : colors.tx2} ink={ink('highlighter')} />
          </ToolButton>
          <ToolButton
            label={modes.length > 1 ? `Eraser, ${eraser === 'parts' ? 'parts of strokes' : 'whole strokes'}` : 'Eraser'}
            hint={hintFor('eraser')}
            selected={inHand === 'eraser'}
            vertical={vertical}
            width={w}
            onPress={() => pick('eraser')}>
            <EraserGlyph color={inHand === 'eraser' ? colors.tx : colors.tx2} mode={eraser} />
          </ToolButton>
          {layout.eraserOptions === 'bar' ? (
            <ActionMenu label="Eraser options" groups={eraserChoices}>
              <View style={{ width: CHEVRON, height: TARGET, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="chevronDown" size={13} color={colors.tx2} />
              </View>
            </ActionMenu>
          ) : null}
          <ToolButton label="Lasso" hint={hintFor('lasso')} selected={inHand === 'lasso'} vertical={vertical} width={w} onPress={() => pick('lasso')}>
            <LassoGlyph color={inHand === 'lasso' ? colors.tx : colors.tx2} />
          </ToolButton>
        </View>
        {layout.dividers ? <Divider vertical={vertical} /> : null}
        {layout.inline ? (
          <>
            <InkSwatches state={state} onCommand={onCommand} paper={paper} gap={gap} />
            {layout.dividers ? <Divider vertical={vertical} /> : null}
            <InkWidths state={state} onCommand={onCommand} paper={paper} gap={gap} />
          </>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${state.tool === 'lasso' && state.selection > 0 ? (state.selection === 1 ? 'Selected stroke' : 'Selected strokes') : styled === 'highlighter' ? 'Highlighter' : 'Pen'} colour and width: ${colourName}`}
            accessibilityState={{ expanded: paletteOpen }}
            onPress={() => {
              haptics.tap();
              onPalette(!paletteOpen);
            }}
            style={{ width: w, height: TARGET, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: shownInk(style.color, styled, paper), borderWidth: 2, borderColor: paletteOpen ? colors.blue : paper === 'light' && darkOnGlass(style.color) ? colors.mu : colors.line }} />
          </Pressable>
        )}
        {layout.dividers && (layout.undo || layout.redo) ? <Divider vertical={vertical} /> : null}
        {layout.undo || layout.redo ? (
          <View accessibilityRole="none" accessibilityLabel="History" style={{ flexDirection: vertical ? 'column' : 'row', gap }}>
            {layout.undo ? <IconButton icon="undo" label="Undo ink" width={w} disabled={!state.canUndo} onPress={() => send({ type: 'undo' })} /> : null}
            {layout.redo ? <IconButton icon="redo" label="Redo ink" width={w} disabled={!state.canRedo} onPress={() => send({ type: 'redo' })} /> : null}
          </View>
        ) : null}
        {layout.pencil === 'bar' && pencilTypes ? (
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="Pencil types text here"
            accessibilityHint="Writing with the Pencil on the page's text types it, as Scribble does, instead of drawing."
            accessibilityState={{ checked: pencilTypes.on }}
            onPress={() => {
              haptics.select();
              pencilTypes.onChange(!pencilTypes.on);
            }}
            style={({ pressed }) => ({
              width: w,
              height: TARGET,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radius.sm,
              backgroundColor: pencilTypes.on ? colors.tagBlueBg : pressed ? colors.s2 : 'transparent',
            })}>
            <Icon name="pencilTypes" size={20} color={pencilTypes.on ? colors.tx : colors.tx2} />
          </Pressable>
        ) : null}
        {mode === 'draw' && (layout.done === 'words' || layout.done === 'tick') ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Done drawing"
            onPress={() => {
              haptics.tap();
              onPalette(false);
              onDone();
            }}
            style={({ pressed }) => ({
              width: layout.done === 'words' ? DONE_WIDE : TARGET,
              height: TARGET,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radius.sm,
              backgroundColor: colors.blue,
              opacity: pressed ? 0.8 : 1,
            })}>
            {layout.done === 'words' ? (
              <AppText variant="chipTitle" style={{ color: colors.buttonLightText }}>
                Done
              </AppText>
            ) : (
              <Icon name="check" size={20} color={colors.buttonLightText} />
            )}
          </Pressable>
        ) : null}
        <ActionMenu label="More drawing tools" groups={menu}>
          <View style={{ width: w, height: TARGET, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="more" size={20} color={colors.tx2} />
          </View>
        </ActionMenu>
      </View>
    </GlassSurface>
  );
}

const TOOL_NAMES: Record<InkToolName, string> = { pen: 'Pen', highlighter: 'Highlighter', eraser: 'Eraser', lasso: 'Lasso' };

/** The eraser's ways as menu items (the web's "Erase whole strokes", "Erase parts of strokes"), the one in use ticked. */
function eraserItems(modes: readonly EraserMode[], mode: EraserMode, choose: (mode: EraserMode) => void): MenuItem[] {
  return modes.map((kind) => ({ key: kind, label: ERASER_NAMES[kind], icon: kind === 'parts' ? ('eraserParts' as const) : ('eraser' as const), checked: kind === mode, onPress: () => choose(kind) }));
}

/**
 * The bar's menu: the eraser's two kinds (where the ink layer has both), what the bar had no room for (Done, Redo,
 * Undo), its places (Move), Background where the drawing has one, Collapse, and Hide drawing tools on this device.
 */
export function barMenu({
  state,
  mode,
  layout,
  send,
  onDone,
  onCollapse,
  onHide,
  onBackground,
  moves,
  pencilTypes,
  erase,
}: Pick<InkRowProps, 'state' | 'mode' | 'layout' | 'onDone' | 'onCollapse' | 'onHide' | 'onBackground' | 'moves' | 'pencilTypes' | 'erase'> & { send: (command: PageInkCommand) => void }): MenuGroup[] {
  const menu: MenuGroup[] = [];
  const modes = state.eraserModes ?? ['stroke'];
  if (layout.eraserOptions === 'menu' && erase && modes.length > 1) menu.push({ key: 'eraser', title: 'Eraser', items: eraserItems(modes, erase.mode, erase.onChange) });
  const moved: MenuItem[] = [];
  if (layout.done === 'menu' && mode === 'draw') moved.push({ key: 'done', label: 'Done drawing', icon: 'check', onPress: onDone });
  if (!layout.undo && state.canUndo) moved.push({ key: 'undo', label: 'Undo', icon: 'undo', onPress: () => send({ type: 'undo' }) });
  if (!layout.redo && state.canRedo) moved.push({ key: 'redo', label: 'Redo', icon: 'redo', onPress: () => send({ type: 'redo' }) });
  if (layout.pencil === 'menu' && pencilTypes) moved.push({ key: 'pencil', label: 'Pencil types text here', checked: pencilTypes.on, onPress: () => pencilTypes.onChange(!pencilTypes.on) });
  if (moved.length) menu.push({ key: 'moved', items: moved });
  if (moves?.length) menu.push({ key: 'move', title: 'Move', items: moves.map((move) => ({ key: move.label, label: move.label, checked: move.checked, onPress: move.onPress })) });
  menu.push({
    key: 'bar',
    items: [
      ...(onBackground ? [{ key: 'background', label: 'Background', icon: 'inkBackground' as const, onPress: onBackground }] : []),
      { key: 'collapse', label: 'Collapse', icon: 'inkCollapse', onPress: onCollapse },
      { key: 'hide', label: 'Hide drawing tools on this device', icon: 'inkHide', onPress: onHide },
    ],
  });
  return menu;
}

/** The bar folded to a pill: the tool in hand and its colour. One tap opens it again. */
export function InkPill({ state, paper, eraser = 'stroke', onExpand, accessibilityActions, onAccessibilityAction }: { state: PageInkState; paper?: InkPaper; eraser?: EraserMode; onExpand: () => void; accessibilityActions?: readonly { name: string; label: string }[]; onAccessibilityAction?: (event: AccessibilityActionEvent) => void }) {
  const styled = styledTool(state);
  const style = state.styles[styled];
  const colourName = (styled === 'highlighter' ? HIGHLIGHTER_COLORS : PEN_COLORS).find((swatch) => swatch.color === style.color)?.name ?? '';
  const glyph =
    state.tool === 'pen' ? (
      <PenGlyph color={colors.tx} ink={shownInk(style.color, 'pen', paper)} />
    ) : state.tool === 'highlighter' ? (
      <HighlighterGlyph color={colors.tx} ink={shownInk(style.color, 'highlighter', paper)} />
    ) : state.tool === 'eraser' ? (
      <EraserGlyph color={colors.tx} mode={eraser} />
    ) : (
      <LassoGlyph color={colors.tx} />
    );
  return (
    <GlassSurface interactive style={{ borderRadius: radius.capsule }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Drawing tools: ${TOOL_NAMES[state.tool]}${colourName ? `, ${colourName}` : ''}`}
        accessibilityHint="Shows the drawing tools."
        accessibilityActions={accessibilityActions as { name: string; label: string }[] | undefined}
        onAccessibilityAction={onAccessibilityAction}
        onPress={() => {
          haptics.tap();
          onExpand();
        }}
        style={{ height: TARGET, minWidth: TARGET + 28, paddingHorizontal: space.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs }}>
        {glyph}
        <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: shownInk(style.color, styled, paper), borderWidth: 1.5, borderColor: paper === 'light' && darkOnGlass(style.color) ? colors.mu : colors.line }} />
      </Pressable>
    </GlassSurface>
  );
}

/** The bar's width (or height) folded to a pill, for placing it. */
export const PILL_SIZE = { width: TARGET + 28 + 2 * EDGE, height: TARGET + 2 * EDGE };

/**
 * The colour and width choices, picked: with strokes selected by the lasso they restyle those too (one palette, as on
 * the web); while erasing or selecting nothing, choosing one picks the pen or highlighter back up (the web's rule).
 */
export function styleCommands(state: PageInkState, change: { color?: string; width?: number }): PageInkCommand[] {
  const styled = styledTool(state);
  const restyle = state.tool === 'lasso' && state.selection > 0;
  const commands: PageInkCommand[] = [{ type: 'style', tool: styled, ...change, restyleSelection: restyle }];
  if (!restyle && state.tool !== styled) commands.push({ type: 'tool', tool: styled });
  return commands;
}

function InkSwatches({ state, onCommand, paper, gap = 0 }: { state: PageInkState; onCommand: (command: PageInkCommand) => void; paper?: InkPaper; gap?: number }) {
  const styled = styledTool(state);
  const style = state.styles[styled];
  const colours = styled === 'highlighter' ? HIGHLIGHTER_COLORS : PEN_COLORS;
  const restyle = state.tool === 'lasso' && state.selection > 0;
  const label = restyle ? (state.selection === 1 ? 'Selected stroke' : 'Selected strokes') : styled === 'highlighter' ? 'Highlighter' : 'Pen';
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={`${label} colour`} style={{ flexDirection: 'row', gap }}>
      {colours.map((swatch) => (
        <Pressable
          key={swatch.color}
          accessibilityRole="radio"
          accessibilityLabel={swatch.name}
          accessibilityState={{ selected: swatch.color === style.color }}
          onPress={() => {
            haptics.select();
            for (const command of styleCommands(state, { color: swatch.color })) onCommand(command);
          }}
          style={{ width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: swatch.color === style.color ? colors.tx : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: shownInk(swatch.color, styled, paper), borderWidth: 1.5, borderColor: swatchRing(swatch.color, paper) }} />
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const SAMPLE_X = [2, 6, 10, 14, 18, 22, 26];
const SAMPLE_Y = [12, 8.5, 7.5, 10, 12.5, 11, 7.5];
const SAMPLE_PRESSURE = [0.35, 0.5, 0.6, 0.62, 0.55, 0.45, 0.3];

/** A short line drawn by the web's stroke engine at this width, so the button shows what the pen will draw. */
function WidthSample({ width, color, tool }: { width: number; color: string; tool: InkDrawingTool }) {
  // Highlighter widths are taller than the button: drawn at half size, as on the web.
  const scale = tool === 'highlighter' ? 0.45 : 1;
  const points = SAMPLE_X.map((x, at) => [x, SAMPLE_Y[at]!] as const);
  const pressures = tool === 'highlighter' ? SAMPLE_X.map(() => 0.5) : SAMPLE_PRESSURE;
  const d = strokeSvgPath({ points, pressures, simulatePressure: false, strokeWidth: width * scale }, true);
  return (
    <Svg width={28} height={20} viewBox="0 0 28 20">
      <Path d={d} fill={color} fillOpacity={tool === 'highlighter' ? 0.55 : 1} />
    </Svg>
  );
}

function InkWidths({ state, onCommand, paper, gap = 0 }: { state: PageInkState; onCommand: (command: PageInkCommand) => void; paper?: InkPaper; gap?: number }) {
  const styled = styledTool(state);
  const style = state.styles[styled];
  const widths = styled === 'highlighter' ? HIGHLIGHTER_WIDTHS : PEN_WIDTHS;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={`${styled === 'highlighter' ? 'Highlighter' : 'Pen'} width`} style={{ flexDirection: 'row', gap }}>
      {widths.map((choice) => (
        <Pressable
          key={choice.width}
          accessibilityRole="radio"
          accessibilityLabel={choice.name}
          accessibilityState={{ selected: choice.width === style.width }}
          onPress={() => {
            haptics.select();
            for (const command of styleCommands(state, { width: choice.width })) onCommand(command);
          }}
          style={{ width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: choice.width === style.width ? colors.tagBlueBg : 'transparent' }}>
          <WidthSample width={choice.width} color={sampleInk(style.color, styled, paper)} tool={styled} />
        </Pressable>
      ))}
    </View>
  );
}

/** The colours and widths of the pen or highlighter in hand, opened from the bar's colour button. */
export function PageInkPalette({ state, onCommand, paper, vertical = false }: { state: PageInkState; onCommand: (command: PageInkCommand) => void; paper?: InkPaper; vertical?: boolean }) {
  return (
    <GlassSurface style={{ borderRadius: radius.md }}>
      <View style={{ padding: ROW_PADDING, gap: GAP, flexDirection: vertical ? 'column' : 'row', alignItems: 'center' }}>
        <InkSwatches state={state} onCommand={onCommand} paper={paper} />
        {vertical ? null : <Divider />}
        <InkWidths state={state} onCommand={onCommand} paper={paper} />
      </View>
    </GlassSurface>
  );
}

/**
 * The ink's status beside the bar, as the web docks it under its row: marks that lost their place, ink not saved
 * yet, or ink that couldn't be shown (with Try again). It floats, so it never moves the text or the ink on it as it
 * comes and goes.
 */
export function PageInkStatus({ lost, problem, failed, onShow, onDelete, onRetry, style }: { lost: number; problem: string | null; failed: boolean; onShow: () => void; onDelete: () => void; onRetry?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <GlassSurface style={[{ borderRadius: radius.lg, paddingHorizontal: space.md, maxWidth: 360 }, style]}>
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

/** A tool in the tray: the one in hand lifts out of it (the web's), on a soft blue. */
function ToolButton({ label, hint, selected, vertical, width = TARGET, onPress, children }: { label: string; hint?: string; selected: boolean; vertical: boolean; width?: number; onPress: () => void; children: ReactNode }) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ selected }}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={{
        width,
        height: TARGET,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.sm,
        backgroundColor: selected ? colors.tagBlueBg : pressed ? colors.s2 : 'transparent',
      }}>
      {/* The tool in hand lifts out of the tray; upright at a side it stays put (it would rise into the next one). */}
      <View style={{ transform: selected && !vertical ? [{ translateY: -4 }] : [] }}>{children}</View>
    </Pressable>
  );
}

function IconButton({ icon, label, disabled, width = TARGET, onPress }: { icon: IconName; label: string; disabled?: boolean; width?: number; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width,
        height: TARGET,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.sm,
        backgroundColor: pressed ? colors.s2 : 'transparent',
        opacity: disabled ? 0.35 : 1,
      })}>
      <Icon name={icon} size={20} color={colors.tx2} />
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

function Divider({ vertical = false }: { vertical?: boolean }) {
  return <View style={vertical ? { height: 1, width: 24, marginVertical: 4, backgroundColor: colors.glassLine } : { width: 1, height: 24, marginHorizontal: 4, backgroundColor: colors.glassLine }} />;
}
