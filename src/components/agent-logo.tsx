import { View } from 'react-native';
import Svg, { Path, SvgXml } from 'react-native-svg';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors } from '@/theme';

import { ENSEMBLE_MARK_XML, MARKS, type MarkPath } from './agent-logo-marks';

/**
 * Which coding agent ran something, drawn as its real logo in one colour, as
 * the web app does (`ProviderLogo` masks each vendor mark to the text colour).
 * The engine names are the server's (`CODE_ENGINES` in ensemblework/ensemble
 * shared-types); an engine with no mark gets two letters of its name.
 */

type MarkKey = keyof typeof MARKS;

/** Engine (or provider) id → the vendor mark, as the web's `modelBrand`. */
const ENGINE_MARK: Record<string, MarkKey | 'ensemble'> = {
  'claude-code': 'claude',
  claude: 'claude',
  anthropic: 'claude',
  codex: 'openai',
  openai: 'openai',
  'cursor-agent': 'cursor',
  cursor: 'cursor',
  'copilot-cli': 'copilot',
  copilot: 'copilot',
  'gemini-cli': 'gemini',
  gemini: 'gemini',
  antigravity: 'google',
  'grok-cli': 'grok',
  grok: 'grok',
  opencode: 'opencode',
  'qwen-code': 'qwen',
  'kimi-code': 'kimi',
  'mistral-vibe': 'mistral',
  ensemble: 'ensemble',
};

/** The mark an engine is drawn with, or null when it has none (it shows letters). */
export function agentMarkKey(engine: string | null | undefined): MarkKey | 'ensemble' | null {
  if (!engine) return null;
  return ENGINE_MARK[engine.toLowerCase()] ?? null;
}

/**
 * The engine whose logo stands for a chat model, as the web's `modelBrand` (apps/node-web/lib/model-brand.ts): the
 * model's own name first ("gpt-6.1" is OpenAI's whoever runs it), then its provider. Ensemble's knot when neither says.
 */
export function modelEngine(model: string | null | undefined, provider?: string | null): string {
  const name = (model ?? '').toLowerCase().split('::').at(-1)?.split('/').at(-1) ?? '';
  if (/claude|haiku|sonnet|opus/.test(name)) return 'claude';
  if (/^(gpt-|chatgpt|o[1-9](?:-|$)|codex)/.test(name)) return 'openai';
  if (/grok/.test(name)) return 'grok';
  if (/gemini|gemma/.test(name)) return 'gemini';
  if (/qwen|qwq/.test(name)) return 'qwen-code';
  if (/kimi|moonshot/.test(name)) return 'kimi-code';
  if (/mistral|mixtral|codestral|devstral|ministral/.test(name)) return 'mistral-vibe';
  const key = (provider ?? '').toLowerCase();
  if (key === 'google') return 'gemini';
  if (key === 'xai') return 'grok';
  return agentMarkKey(key) ? key : 'ensemble';
}

type Status = 'needs-you' | 'working' | 'done';
const STATUS_COLOR: Record<Status, string> = { 'needs-you': colors.amber, working: colors.blue, done: colors.purple };
const STATUS_WORD: Record<Status, string> = { 'needs-you': 'needs you', working: 'working', done: 'done' };

type Props = {
  engine: string | null | undefined;
  /** The disc's width and height. */
  size: number;
  /** Small dot at the bottom right: amber = needs you, blue = working, purple = done. */
  status?: Status;
  /** `routine` draws the routine mark (Repeat) instead of an agent (a routine's change waiting for Apply). */
  kind?: 'agent' | 'routine';
  /** Spoken name; leave out where the row already says which agent it is. */
  accessibilityLabel?: string;
};

/** The bare mark, in `color`, `size` points square. No disc. */
export function AgentGlyph({ engine, size, color = colors.tx }: { engine: string | null | undefined; size: number; color?: string }) {
  const key = agentMarkKey(engine);
  if (key === 'ensemble') return <SvgXml xml={ENSEMBLE_MARK_XML} width={size} height={size} color={color} />;
  if (!key) {
    const letters = engine ? engine.replace(/[^a-z0-9]/gi, '').slice(0, 2) : '';
    return (
      <AppText style={{ color, fontSize: size * 0.62, lineHeight: size, fontWeight: '700', textAlign: 'center', width: size * 1.4 }} numberOfLines={1}>
        {letters ? letters.charAt(0).toUpperCase() + letters.slice(1).toLowerCase() : '?'}
      </AppText>
    );
  }
  const mark = MARKS[key];
  return (
    <Svg width={size} height={size} viewBox={mark.viewBox}>
      {(mark.paths as readonly MarkPath[]).map((path, index) => (
        <Path key={index} d={path.d} fill={color} fillRule={path.evenOdd ? 'evenodd' : 'nonzero'} fillOpacity={path.opacity ?? 1} />
      ))}
    </Svg>
  );
}

/**
 * The agent's logo, white on a dark disc (black and white, as the web), with
 * an optional status dot. Used on Agents home, the thread header, Needs you
 * rows and the New thread picker.
 */
export function AgentLogo({ engine, size, status, kind = 'agent', accessibilityLabel }: Props) {
  // The mark sits in about half the disc, as the web's 12 pt logos in their 24 pt rows.
  const glyph = Math.round(size * 0.5);
  return (
    <View
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel ? `${accessibilityLabel}${status ? `, ${STATUS_WORD[status]}` : ''}` : undefined}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}
      style={{ width: size, height: size }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.s2,
          borderWidth: 1,
          borderColor: colors.glassLine,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}>
        {kind === 'routine' ? <Icon name="routine" size={size * 0.45} color={colors.tx} /> : <AgentGlyph engine={engine} size={glyph} />}
      </View>
      {status ? (
        <View
          style={{
            position: 'absolute',
            right: -2,
            bottom: -2,
            width: Math.max(10, size * 0.34),
            height: Math.max(10, size * 0.34),
            borderRadius: size,
            backgroundColor: STATUS_COLOR[status],
            borderWidth: size >= 40 ? 3 : 2,
            borderColor: colors.bg,
          }}
        />
      ) : null}
    </View>
  );
}
