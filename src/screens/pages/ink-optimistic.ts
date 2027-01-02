import type { InkToolName, PageInkCommand, PageInkState } from '@/dom/page-editor/commands';

/**
 * The pen bar shows a tap at once. The ink layer lives in the page's web view and tells native what it holds
 * (`onInkState`) a moment after each command, so a bar drawn only from that state showed the tool or colour before
 * for a beat, and two quick taps could land on it (the tool switch "glitch"). The bar keeps the commands it sent
 * (`pending`) and draws the layer's state with them applied, until the layer's state shows each one, or a second
 * has passed (a command the layer refused or never got).
 */

/** How long a sent command waits to show in the layer's state before the bar gives up on it. */
export const PENDING_MS = 1000;

/** A command the bar sent, as the bar expects it to land: a quick switch is the tool it switches to. */
export type PendingCommand = { at: number; command: Extract<PageInkCommand, { type: 'tool' | 'style' }> };

/** What a command the bar sends will look like once the layer took it (only tool and style picks are drawn ahead). */
export function expected(state: PageInkState, command: PageInkCommand, toggled?: InkToolName): PendingCommand['command'] | null {
  if (command.type === 'tool') return command;
  if (command.type === 'toggleTool') return toggled ? { type: 'tool', tool: toggled } : null;
  if (command.type === 'style' && !command.restyleSelection) return command;
  return null;
}

/** The state with a command applied, as the layer would apply it. */
export function applied(state: PageInkState, command: PendingCommand['command']): PageInkState {
  if (command.type === 'tool') {
    if (state.tool === command.tool) return state;
    const drawingTool = command.tool === 'pen' || command.tool === 'highlighter' ? command.tool : state.drawingTool;
    return { ...state, tool: command.tool, drawingTool, previousTool: state.tool };
  }
  const style = state.styles[command.tool];
  const next = { color: command.color ?? style.color, width: command.width ?? style.width };
  if (next.color === style.color && next.width === style.width) return state;
  return { ...state, styles: { ...state.styles, [command.tool]: next } };
}

/** The commands still waiting to show in `state`, at `now`. */
export function stillPending(state: PageInkState, pending: readonly PendingCommand[], now: number): PendingCommand[] {
  return pending.filter((entry) => now - entry.at < PENDING_MS && applied(state, entry.command) !== state);
}

/** The state the bar draws: the layer's, with the commands it has not shown yet applied in order. */
export function shownState(state: PageInkState, pending: readonly PendingCommand[]): PageInkState {
  return pending.reduce((shown, entry) => applied(shown, entry.command), state);
}
