import { useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, View, type AccessibilityActionEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { GlassSurface } from '@/components/glass-surface';
import { Icon, type IconName } from '@/components/icon';
import type { InkDrawingTool, InkEraserSize, InkModeName, InkToolName, PageInkCommand, PageInkState } from '@/dom/page-editor/commands';
import { ActionMenu, type MenuGroup, type MenuItem } from '@/screens/node-create/action-menu';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';
import { darkInk, strokeSvgPath } from '@/vendor/drawing';
import { allWidthsFor, ERASER_SIZES, HIGHLIGHTER_COLORS, HIGHLIGHTER_PALETTE, HIGHLIGHTER_WIDTHS, PEN_COLORS, PEN_PALETTE, PEN_WIDTHS, paletteFor } from '@/vendor/ink/theme';

import { EraserGlyph, HighlighterGlyph, LassoGlyph, PenGlyph, type EraserMode } from './ink-glyphs';

/**
 * The pen bar: the ink tools of a page, a diagram and a file's pages, native (a page's web view does not scroll, so a
 * bar inside it would scroll away), built to the web's tool row spec (ensemblework/ensemble
 * docs/stylus-drawing-build.md, "Tool row"): a grip to drag it by, pen, highlighter, eraser with its options, lasso,
 * the colours and widths of the pen or highlighter in hand (inline on a wide row, else one colour button with a
 * palette), Undo and Redo, Done while Draw is on, and More drawing options (Minimise, Move to, the eraser's way, Draw
 * with finger, Pencil types text here, Background where a drawing has one, Hide drawing tools on this device).
 * Tapping the tool in hand again goes back to the tool before it. Targets are 44 pt (40 wide on a phone's row, which
 * has no grip, no eraser options and no dividers); a bar too short for everything puts Done, then Redo, then Undo
 * in More (`barLayout`). No keyboard-shortcut hints: this is a touch screen. `InkBar` (ink-bar.tsx) places it.
 */

const TARGET = 44;
/** A phone's row: targets 40 pt wide (44 tall), as the web's row under 440 px. */
const TARGET_TIGHT = 40;
/** The eraser's options, joined to it (the web's `.ink-more`: 22 by 44, 44 by 22 in a column). */
const CHEVRON = 22;
/** The grip the bar is dragged by (the web's `.ink-grip`: 18 by 44, 44 by 18 in a column). */
const GRIP = 18;
/** The web's `.ink-row` padding. */
const ROW_PADDING = 4;
/** The glass's hairline edge, where there is no liquid glass (iOS before 26, Android). */
const EDGE = 1;
/** Between controls (the web's `.ink-row` gap). */
const GAP = 2;
/** A divider and its margin each side (the web's `.ink-sep`). */
const SEP = 9;
/** Done as words, on a horizontal bar with room (the web's `.ink-done`). */
const DONE_WIDE = 76;
/** The web's thresholds: below 900 pt colours and widths fold into one button; below 440 pt a phone's row. */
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
  /** A phone's row (under 440 pt): 40 pt wide targets, no dividers, no grip, the eraser's options in More. */
  tight: boolean;
  /** A target's width along a row: 44 pt, or 40 on a phone's row (always 44 tall). */
  targetWidth: number;
  /** Done while Draw is on: as words, a tick, or in the menu. */
  done: 'words' | 'tick' | 'menu' | null;
  /** Undo and Redo in the bar, or in the menu where the bar is too short for them. */
  undo: boolean;
  redo: boolean;
  /** The eraser's options chevron beside it (not on a phone's row, where More has the choice). */
  eraserOptions: boolean;
  /** The grip to drag the bar by (not on a phone's row). */
  grip: boolean;
  /** Pencil only as its own switch in the bar (once a pen was seen), or in More where the bar is too short for it. */
  pencilOnly: boolean;
  /** The bar's own length along its axis, padding and edge included. */
  length: number;
};

/**
 * The bar's length for what it shows (the sum `barLayout` plans with; the tests hold the drawn bar to it): its
 * targets, its dividers, controls of their own widths (Done, the eraser's chevron), the gaps between them all on a
 * bar with dividers, and the padding and edge.
 */
export function barLength(parts: { targets: number; targetWidth?: number; dividers: number; extras?: readonly number[] }): number {
  const extras = parts.extras ?? [];
  const children = parts.targets + parts.dividers + extras.length;
  const gaps = Math.max(0, children - 1) * GAP;
  const extra = extras.reduce((sum, width) => sum + width, 0);
  return parts.targets * (parts.targetWidth ?? TARGET) + parts.dividers * SEP + extra + gaps + 2 * ROW_PADDING + 2 * EDGE;
}

/**
 * Lays the bar out for the room it has (`room`, along its axis), as the web lays its row out: grip, tools, eraser
 * options, five colours, the widths, Undo, Redo and Done on a wide row; colours folded into one button below 900 pt
 * and always in a column; under 440 pt (a phone's row) 40 pt wide targets, no dividers, no grip and no eraser
 * options, and Done a tick. What still doesn't fit (a 375 pt phone in Draw) goes into More: Done in words (a tick
 * then), Done, Redo, Undo. The tools, the colour and More always show.
 */
export function barLayout({
  room,
  vertical,
  draw,
  inlineAllowed = true,
  tool = 'pen',
  eraserModes = 1,
  pencilSwitch = false,
}: {
  room: number;
  vertical: boolean;
  draw: boolean;
  inlineAllowed?: boolean;
  tool?: InkDrawingTool;
  /** How many ways the eraser has (the ink layer's `eraserModes`): two offer its options. */
  eraserModes?: number;
  /** Pencil only is offered here (a pen was seen): its switch takes a target, until the bar is too short for it. */
  pencilSwitch?: boolean;
}): BarLayout {
  const tight = !vertical && room < DIVIDERS_MIN;
  const inline = !vertical && inlineAllowed && room >= INLINE_STYLE_MIN;
  const dividers = !tight;
  const targetWidth = tight ? TARGET_TIGHT : TARGET;
  const eraserOptions = !tight && eraserModes > 1;
  const grip = !tight;
  const styleTargets = inline ? (tool === 'highlighter' ? HIGHLIGHTER_COLORS.length + HIGHLIGHTER_WIDTHS.length : PEN_COLORS.length + PEN_WIDTHS.length) : 1;
  type Plan = Pick<BarLayout, 'done' | 'undo' | 'redo' | 'pencilOnly'>;
  const sizeOf = (plan: Plan) =>
    barLength({
      // Four tools, the colour (or colours and widths), Undo, Redo, Pencil only, and More.
      targets: 4 + styleTargets + (plan.undo ? 1 : 0) + (plan.redo ? 1 : 0) + (plan.pencilOnly ? 1 : 0) + 1,
      targetWidth,
      dividers: dividers ? (inline ? 3 : 2) - (plan.undo || plan.redo ? 0 : 1) : 0,
      extras: [...(grip ? [GRIP] : []), ...(eraserOptions ? [CHEVRON] : []), ...(plan.done === 'words' ? [DONE_WIDE] : plan.done === 'tick' ? [TARGET] : [])],
    });
  let plan: Plan = { done: draw ? (!vertical && !tight ? 'words' : 'tick') : null, undo: true, redo: true, pencilOnly: pencilSwitch };
  const drops: ((now: Plan) => Plan | null)[] = [
    (now) => (now.done === 'words' ? { ...now, done: 'tick' } : null),
    (now) => (now.pencilOnly ? { ...now, pencilOnly: false } : null),
    (now) => (now.done === 'tick' ? { ...now, done: 'menu' } : null),
    (now) => (now.redo ? { ...now, redo: false } : null),
    (now) => (now.undo ? { ...now, undo: false } : null),
  ];
  const base = { inline, dividers, tight, targetWidth, eraserOptions, grip };
  for (const drop of [null, ...drops]) {
    const next = drop ? drop(plan) : plan;
    if (!next) continue;
    plan = next;
    const length = sizeOf(plan);
    if (length <= room) return { ...base, ...plan, length };
  }
  return { ...base, ...plan, length: sizeOf(plan) };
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
  /** Minimise: the bar folds to a pill. */
  onMinimise: () => void;
  onHide: () => void;
  /** The drawing's background picker, where the drawing has one (a menu item). */
  onBackground?: () => void;
  paper?: InkPaper;
  /** Move to: Top, Bottom, Left, Right (the dock in use ticked), for anyone who would rather not drag it. */
  moves?: readonly { title: string; label: string; icon: IconName; checked: boolean; onPress: () => void }[];
  /** The grip, as `InkBar` makes it (it holds the drag gesture); shown where the layout has one. */
  grip?: ReactNode;
  /** "Pencil types text here", where offered (`offersPencilTypes`): this device's choice and its switch. */
  pencilTypes?: { on: boolean; onChange: (on: boolean) => void };
  /**
   * Pencil only (once a pen was seen), this device's choice: on, only the pen draws and a finger scrolls, in Draw too.
   * A switch in the bar where it fits (`layout.pencilOnly`), else in More.
   */
  pencilOnly?: { on: boolean; onChange: (on: boolean) => void };
  /** The eraser's way on this device (kept natively) and its choice; picking one also takes up the eraser. */
  erase?: { mode: EraserMode; onChange: (mode: EraserMode) => void };
  /** The eraser's size on this device (kept natively), shown on the options button while the eraser is in hand. */
  eraserSize?: InkEraserSize;
};

/** The pen bar, as a row or (at the left or right edge) a column. */
export function PageInkRow({ state, mode, layout, vertical = false, paletteOpen, onPalette, onCommand, onDone, onMinimise, onHide, onBackground, paper, moves, grip, pencilTypes, pencilOnly, erase, eraserSize }: InkRowProps) {
  const styled = styledTool(state);
  const style = state.styles[styled];
  const modes = state.eraserModes ?? ['stroke'];
  const eraser: EraserMode = modes.length > 1 ? (erase?.mode ?? 'stroke') : 'stroke';
  const send = (command: PageInkCommand) => {
    haptics.select();
    onCommand(command);
  };
  // Choosing the eraser's way also picks the eraser up (the web's).
  const chooseErase = (way: EraserMode) => {
    haptics.select();
    erase?.onChange(way);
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
  // The web's tooltip and description for the tool in hand: "Tap again for Eraser".
  const hintFor = (tool: InkToolName) => (tool === state.tool ? `Tap again for ${TOOL_NAMES[toolAfterTap(state, tool)]}` : undefined);
  const ink = (tool: InkDrawingTool) => shownInk(state.styles[tool].color, tool, paper);
  const paletteName = state.tool === 'lasso' && state.selection > 0 ? (state.selection === 1 ? 'Selected stroke' : 'Selected strokes') : styled === 'highlighter' ? 'Highlighter' : 'Pen';

  const menu = barMenu({ state, mode, layout, send, onDone, onMinimise, onHide, onBackground, moves, pencilTypes, pencilOnly, erase: erase ? { mode: eraser, onChange: chooseErase } : undefined });
  const eraserChoices: MenuGroup[] = [{ key: 'eraser', title: 'Eraser', items: eraserItems(modes, eraser, chooseErase) }];
  const across = vertical ? 'column' : 'row';

  return (
    <GlassSurface style={{ borderRadius: radius.md }}>
      <View accessibilityRole="toolbar" accessibilityLabel="Drawing tools" style={{ flexDirection: across, alignItems: 'center', padding: ROW_PADDING, gap: GAP }}>
        {layout.grip ? grip : null}
        <View accessibilityRole="radiogroup" accessibilityLabel="Tool" style={{ flexDirection: across, gap: GAP }}>
          <ToolButton label="Pen" hint={hintFor('pen')} selected={inHand === 'pen'} vertical={vertical} width={w} onPress={() => pick('pen')}>
            <PenGlyph color={inHand === 'pen' ? colors.tx : colors.tx2} ink={ink('pen')} />
          </ToolButton>
          <ToolButton label="Highlighter" hint={hintFor('highlighter')} selected={inHand === 'highlighter'} vertical={vertical} width={w} onPress={() => pick('highlighter')}>
            <HighlighterGlyph color={inHand === 'highlighter' ? colors.tx : colors.tx2} ink={ink('highlighter')} />
          </ToolButton>
          <ToolButton label="Eraser" hint={hintFor('eraser')} selected={inHand === 'eraser'} vertical={vertical} width={w} onPress={() => pick('eraser')}>
            <EraserGlyph color={inHand === 'eraser' ? colors.tx : colors.tx2} mode={eraser} />
          </ToolButton>
          {layout.eraserOptions && modes.length > 1 ? (
            <ActionMenu label="Eraser options" groups={eraserChoices}>
              {/* Joined to the eraser: 22 by 44 in a row, 44 by 22 in a column, pointing at its menu. */}
              <View style={{ width: vertical ? TARGET : CHEVRON, height: vertical ? CHEVRON : TARGET, alignItems: 'center', justifyContent: 'center', transform: vertical ? [{ rotate: '-90deg' }] : [] }}>
                <Icon name="chevronDown" size={14} color={colors.tx2} />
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
            <InkSwatches state={state} onCommand={onCommand} paper={paper} gap={GAP} />
            <Divider vertical={vertical} />
            <InkWidths state={state} onCommand={onCommand} paper={paper} gap={GAP} />
          </>
        ) : (
          <OptionsButton
            label={inHand === 'eraser' ? 'Eraser size and way' : `${paletteName} colour and width`}
            open={paletteOpen}
            vertical={vertical}
            width={w}
            onPress={() => {
              haptics.tap();
              onPalette(!paletteOpen);
            }}>
            {inHand === 'eraser' ? (
              <EraserSizeDot size={eraserSize ?? 'medium'} color={colors.tx} />
            ) : (
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: shownInk(style.color, styled, paper), borderWidth: 2, borderColor: paletteOpen ? colors.tx : paper === 'light' && darkOnGlass(style.color) ? colors.mu : colors.glassLine }} />
            )}
          </OptionsButton>
        )}
        {layout.dividers && (layout.undo || layout.redo) ? <Divider vertical={vertical} /> : null}
        {layout.undo || layout.redo ? (
          <View accessibilityRole="none" accessibilityLabel="History" style={{ flexDirection: across, gap: GAP }}>
            {layout.undo ? <IconButton icon="undo" label="Undo" width={w} disabled={!state.canUndo} onPress={() => send({ type: 'undo' })} /> : null}
            {layout.redo ? <IconButton icon="redo" label="Redo" width={w} disabled={!state.canRedo} onPress={() => send({ type: 'redo' })} /> : null}
          </View>
        ) : null}
        {mode === 'draw' && (layout.done === 'words' || layout.done === 'tick') ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Done"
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
        {layout.pencilOnly && pencilOnly && state.penSeen ? (
          <ToggleButton
            icon="pencilOnly"
            label="Pencil only"
            hint={pencilOnly.on ? 'Only Apple Pencil draws. A finger scrolls.' : 'A finger draws too while Draw is on.'}
            on={pencilOnly.on}
            width={w}
            onPress={() => {
              haptics.select();
              pencilOnly.onChange(!pencilOnly.on);
              AccessibilityInfo.announceForAccessibility(pencilOnly.on ? 'Pencil only off' : 'Pencil only on');
            }}
          />
        ) : null}
        {/* Sliders, not •••: on an iPad the bar's home is under the header's More, and two ••• there read as one menu twice. */}
        <ActionMenu label="More drawing options" groups={menu}>
          <View style={{ width: w, height: TARGET, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="drawingOptions" size={20} color={colors.tx2} />
          </View>
        </ActionMenu>
      </View>
    </GlassSurface>
  );
}

/** The grip the bar is dragged by (the web's `GripVertical`, muted; across at a side). `InkBar` gives it its gesture. */
export function InkGrip({ vertical = false }: { vertical?: boolean }) {
  return (
    // Pointer only, as the web's: VoiceOver moves the bar with More drawing options › Move to.
    <View
      collapsable={false}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: vertical ? TARGET : GRIP, height: vertical ? GRIP : TARGET, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={16} height={16} viewBox="0 0 24 24" style={vertical ? { transform: [{ rotate: '90deg' }] } : undefined}>
        {[5, 12, 19].flatMap((y) => [9, 15].map((x) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={1.5} fill={colors.mu} />))}
      </Svg>
    </View>
  );
}

const TOOL_NAMES: Record<InkToolName, string> = { pen: 'Pen', highlighter: 'Highlighter', eraser: 'Eraser', lasso: 'Lasso' };

/** The eraser's ways as menu items (the web's "Erase whole strokes", "Erase parts of strokes"), the one in use ticked. */
function eraserItems(modes: readonly EraserMode[], mode: EraserMode, choose: (mode: EraserMode) => void): MenuItem[] {
  return modes.map((kind) => ({ key: kind, label: ERASER_NAMES[kind], icon: kind === 'parts' ? ('eraserParts' as const) : ('eraser' as const), checked: kind === mode, onPress: () => choose(kind) }));
}

/**
 * More drawing options, in the web's order: what the bar had no room for (Done, Undo, Redo; the app's own), Minimise,
 * Move to (Top, Bottom, Left, Right), the eraser's way, Pencil only (where the bar had no room for its switch) and
 * Pencil types text here (once a pen was seen), the host's own (Background), and Hide drawing tools on this device.
 */
export function barMenu({
  state,
  mode,
  layout,
  send,
  onDone,
  onMinimise,
  onHide,
  onBackground,
  moves,
  pencilTypes,
  pencilOnly,
  erase,
}: Pick<InkRowProps, 'state' | 'mode' | 'layout' | 'onDone' | 'onMinimise' | 'onHide' | 'onBackground' | 'moves' | 'pencilTypes' | 'pencilOnly' | 'erase'> & { send: (command: PageInkCommand) => void }): MenuGroup[] {
  const menu: MenuGroup[] = [];
  const modes = state.eraserModes ?? ['stroke'];
  const moved: MenuItem[] = [];
  if (layout.done === 'menu' && mode === 'draw') moved.push({ key: 'done', label: 'Done', icon: 'check', onPress: onDone });
  if (!layout.undo && state.canUndo) moved.push({ key: 'undo', label: 'Undo', icon: 'undo', onPress: () => send({ type: 'undo' }) });
  if (!layout.redo && state.canRedo) moved.push({ key: 'redo', label: 'Redo', icon: 'redo', onPress: () => send({ type: 'redo' }) });
  if (moved.length) menu.push({ key: 'moved', items: moved });
  menu.push({ key: 'minimise', items: [{ key: 'minimise', label: 'Minimise', icon: 'inkCollapse', onPress: onMinimise }] });
  if (moves?.length) menu.push({ key: 'move', title: 'Move to', items: moves.map((move) => ({ key: move.label, label: move.title, icon: move.icon, checked: move.checked, onPress: move.onPress })) });
  if (erase && modes.length > 1) menu.push({ key: 'eraser', title: 'Eraser', items: eraserItems(modes, erase.mode, erase.onChange) });
  const pen: MenuItem[] = [];
  if (state.penSeen && pencilOnly && !layout.pencilOnly) pen.push({ key: 'pencilOnly', label: 'Pencil only', icon: 'pencilOnly', checked: pencilOnly.on, onPress: () => pencilOnly.onChange(!pencilOnly.on) });
  if (state.penSeen && pencilTypes) pen.push({ key: 'pencil', label: 'Pencil types text here', icon: 'pencilTypes', checked: pencilTypes.on, onPress: () => pencilTypes.onChange(!pencilTypes.on) });
  if (pen.length) menu.push({ key: 'pen', items: pen });
  if (onBackground) menu.push({ key: 'extra', items: [{ key: 'background', label: 'Background', icon: 'inkBackground', onPress: onBackground }] });
  menu.push({ key: 'hide', items: [{ key: 'hide', label: 'Hide drawing tools on this device', icon: 'inkHide', onPress: onHide }] });
  return menu;
}

/** The bar folded to a pill: the tool in hand and its colour. One tap opens it again. */
export function InkPill({ state, paper, eraser = 'stroke', onExpand, accessibilityActions, onAccessibilityAction }: { state: PageInkState; paper?: InkPaper; eraser?: EraserMode; onExpand: () => void; accessibilityActions?: readonly { name: string; label: string }[]; onAccessibilityAction?: (event: AccessibilityActionEvent) => void }) {
  const styled = styledTool(state);
  const style = state.styles[styled];
  const colourName = (styled === 'highlighter' ? HIGHLIGHTER_PALETTE : PEN_PALETTE).find((swatch) => swatch.color === style.color)?.name ?? '';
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
        // The web's: "Drawing tools: Pen, Black. Show the tools" (the colour only for a pen or highlighter).
        accessibilityLabel={`Drawing tools: ${TOOL_NAMES[state.tool]}${colourName && (state.tool === 'pen' || state.tool === 'highlighter') ? `, ${colourName}` : ''}. Show the tools`}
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

function InkSwatches({ state, onCommand, paper, gap = 0, all = false, maxWidth }: { state: PageInkState; onCommand: (command: PageInkCommand) => void; paper?: InkPaper; gap?: number; all?: boolean; maxWidth?: number }) {
  const styled = styledTool(state);
  const style = state.styles[styled];
  // The quick five in the bar; every colour on offer in the tool's options (the web's palette).
  const colours = all ? paletteFor(styled) : styled === 'highlighter' ? HIGHLIGHTER_COLORS : PEN_COLORS;
  const restyle = state.tool === 'lasso' && state.selection > 0;
  const label = restyle ? (state.selection === 1 ? 'Selected stroke' : 'Selected strokes') : styled === 'highlighter' ? 'Highlighter' : 'Pen';
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={`${label} colour`} style={{ flexDirection: 'row', flexWrap: all ? 'wrap' : 'nowrap', gap, maxWidth }}>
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

function InkWidths({ state, onCommand, paper, gap = 0, all = false }: { state: PageInkState; onCommand: (command: PageInkCommand) => void; paper?: InkPaper; gap?: number; all?: boolean }) {
  const styled = styledTool(state);
  const style = state.styles[styled];
  // The quick widths in the bar; every width on offer in the tool's options.
  const widths = all ? allWidthsFor(styled) : styled === 'highlighter' ? HIGHLIGHTER_WIDTHS : PEN_WIDTHS;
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

/** Each eraser size's circle in the bar and its options: smaller than its reach, to scale among themselves. */
const SIZE_DOT: Record<InkEraserSize, number> = { small: 3, medium: 5.5, large: 8.5, huge: 11.5 };

/** The eraser's size as a circle (the options button while the eraser is in hand, and each size's choice). */
export function EraserSizeDot({ size, color }: { size: InkEraserSize; color: string }) {
  const r = SIZE_DOT[size];
  return (
    <Svg width={26} height={26} viewBox="0 0 26 26">
      <Circle cx={13} cy={13} r={r} fill={color} fillOpacity={0.16} stroke={color} strokeWidth={1.5} />
    </Svg>
  );
}

/**
 * The bar's options button (GoodNotes' colour dot with its chevron): the pen's colour, or the eraser's size, and a
 * small chevron saying the tool's options show (up) or are folded away (down). One tap folds or shows them.
 */
function OptionsButton({ label, open, vertical, width, onPress, children }: { label: string; open: boolean; vertical: boolean; width: number; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={({ pressed }) => ({ width, height: TARGET, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: radius.sm, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
      {children}
      {vertical ? null : (
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <Icon name="chevronDown" size={12} color={colors.mu} />
        </View>
      )}
    </Pressable>
  );
}

export type ToolOptionsProps = {
  state: PageInkState;
  onCommand: (command: PageInkCommand) => void;
  paper?: InkPaper;
  /** A column (the bar at a side, or no room for a row): the choices stack. */
  vertical?: boolean;
  /** The room beside the bar: colours wrap onto more rows within it. */
  maxWidth?: number;
  /** The eraser's way and size on this device (kept natively); choosing either takes up the eraser. */
  erase?: { mode: EraserMode; size: InkEraserSize; onMode: (mode: EraserMode) => void; onSize: (size: InkEraserSize) => void };
};

/**
 * The tool in hand's options, the bar's second row (GoodNotes' second toolbar row): for a pen or highlighter (or the
 * lasso's strokes) every width and every colour on offer, for the eraser its sizes and its two ways. Nothing for the
 * lasso with nothing selected. It floats beside the bar as the palette did, on the side away from its edge.
 */
export function ToolOptions({ state, onCommand, paper, vertical = false, maxWidth, erase }: ToolOptionsProps) {
  const inHand = state.heldTool ?? state.tool;
  if (inHand === 'lasso' && state.selection === 0) return null;
  const across = vertical ? 'column' : 'row';
  if (inHand === 'eraser') {
    const modes = state.eraserModes ?? ['stroke'];
    const size = erase?.size ?? 'medium';
    return (
      <GlassSurface style={{ borderRadius: radius.md }}>
        <View style={{ padding: ROW_PADDING, gap: GAP, flexDirection: across, alignItems: 'center', flexWrap: 'wrap', maxWidth }}>
          <View accessibilityRole="radiogroup" accessibilityLabel="Eraser size" style={{ flexDirection: across, gap: GAP }}>
            {ERASER_SIZES.map((choice) => (
              <Pressable
                key={choice.size}
                accessibilityRole="radio"
                accessibilityLabel={choice.name}
                accessibilityState={{ selected: choice.size === size }}
                onPress={() => {
                  haptics.select();
                  erase?.onSize(choice.size);
                }}
                style={{ width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: choice.size === size ? colors.s3 : 'transparent' }}>
                <EraserSizeDot size={choice.size} color={choice.size === size ? colors.tx : colors.tx2} />
              </Pressable>
            ))}
          </View>
          {modes.length > 1 ? (
            <>
              <Divider vertical={vertical} />
              <View accessibilityRole="radiogroup" accessibilityLabel="Eraser" style={{ flexDirection: across, gap: GAP }}>
                {modes.map((kind) => {
                  const chosen = (erase?.mode ?? 'stroke') === kind;
                  return (
                    <Pressable
                      key={kind}
                      accessibilityRole="radio"
                      accessibilityLabel={ERASER_NAMES[kind]}
                      accessibilityState={{ selected: chosen }}
                      onPress={() => {
                        haptics.select();
                        erase?.onMode(kind);
                      }}
                      style={{ height: TARGET, paddingHorizontal: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.xs, borderRadius: radius.sm, backgroundColor: chosen ? colors.s3 : 'transparent' }}>
                      <EraserGlyph color={chosen ? colors.tx : colors.tx2} mode={kind} size={20} />
                      <AppText variant="caption" style={{ color: chosen ? colors.tx : colors.tx2 }}>
                        {kind === 'parts' ? 'Parts' : 'Whole strokes'}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
        </View>
      </GlassSurface>
    );
  }
  return (
    <GlassSurface style={{ borderRadius: radius.md }}>
      <View style={{ padding: ROW_PADDING, gap: GAP, flexDirection: across, alignItems: vertical ? 'center' : 'flex-start', flexWrap: vertical ? 'nowrap' : 'wrap', maxWidth }}>
        <InkWidths state={state} onCommand={onCommand} paper={paper} gap={GAP} all />
        {vertical ? null : <Divider />}
        <InkSwatches state={state} onCommand={onCommand} paper={paper} gap={GAP} all maxWidth={maxWidth ? Math.max(TARGET * 6, maxWidth - 2 * ROW_PADDING) : undefined} />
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
        // The tool in hand sits on a raised tile (GoodNotes' white tile, in the app's dark glass).
        backgroundColor: selected ? colors.s3 : pressed ? colors.s2 : 'transparent',
        borderWidth: 1,
        borderColor: selected ? colors.glassLine : 'transparent',
        transform: [{ scale: pressed ? 0.94 : 1 }],
      }}>
      {/* The tool in hand lifts out of the tray; upright at a side it stays put (it would rise into the next one). */}
      <View style={{ transform: selected && !vertical ? [{ translateY: -4 }] : [] }}>{children}</View>
    </Pressable>
  );
}

/** A switch in the bar (Pencil only): lit while on, as the tool in hand is. */
function ToggleButton({ icon, label, hint, on, width = TARGET, onPress }: { icon: IconName; label: string; hint: string; on: boolean; width?: number; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={({ pressed }) => ({
        width,
        height: TARGET,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.sm,
        backgroundColor: on ? colors.tagBlueBg : pressed ? colors.s2 : 'transparent',
      })}>
      <Icon name={icon} size={20} color={on ? colors.blue : colors.tx2} />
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
