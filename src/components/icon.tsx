import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import type { ComponentProps } from 'react';

import { colors } from '@/theme';

type MaterialName = ComponentProps<typeof MaterialIcons>['name'];

/**
 * Every icon the app uses, by meaning. Each maps to an SF Symbol (iOS) and a
 * Material icon (Android), as the expo-native-ui skill requires.
 * Add new icons here; never use an SF Symbol name directly in a screen.
 */
const ICONS = {
  add: { sf: 'plus', md: 'add' },
  back: { sf: 'chevron.left', md: 'arrow-back' },
  bell: { sf: 'bell', md: 'notifications-none' },
  chevronRight: { sf: 'chevron.right', md: 'chevron-right' },
  chevronDown: { sf: 'chevron.down', md: 'expand-more' },
  close: { sf: 'xmark', md: 'close' },
  copy: { sf: 'doc.on.doc', md: 'content-copy' },
  document: { sf: 'doc.text', md: 'description' },
  file: { sf: 'doc', md: 'insert-drive-file' },
  folder: { sf: 'folder', md: 'folder-open' },
  globe: { sf: 'globe', md: 'public' },
  lock: { sf: 'lock', md: 'lock-outline' },
  mic: { sf: 'mic', md: 'mic-none' },
  more: { sf: 'ellipsis', md: 'more-horiz' },
  search: { sf: 'magnifyingglass', md: 'search' },
  send: { sf: 'arrow.up', md: 'arrow-upward' },
  settings: { sf: 'gearshape', md: 'settings' },
  share: { sf: 'square.and.arrow.up', md: 'ios-share' },
  stop: { sf: 'stop.fill', md: 'stop' },
  terminal: { sf: 'apple.terminal', md: 'terminal' },
  waveform: { sf: 'waveform', md: 'graphic-eq' },
  bolt: { sf: 'bolt', md: 'bolt' },
  clock: { sf: 'clock', md: 'schedule' },
  check: { sf: 'checkmark', md: 'check' },
  circle: { sf: 'circle', md: 'radio-button-unchecked' },
  flag: { sf: 'flag', md: 'flag' },
  device: { sf: 'iphone', md: 'smartphone' },
  puzzle: { sf: 'puzzlepiece', md: 'extension' },
  wrench: { sf: 'wrench', md: 'build' },
  list: { sf: 'list.bullet', md: 'format-list-bulleted' },
  /** Three lines, as on the steps summary in a thread. */
  lines: { sf: 'line.3.horizontal', md: 'view-headline' },
  /** The small tool glyph in a Node chat. The mockup draws a paperclip, not a wrench. */
  paperclip: { sf: 'paperclip', md: 'attach-file' },
  person: { sf: 'person', md: 'person-outline' },
  calendar: { sf: 'calendar', md: 'event' },
  tag: { sf: 'tag', md: 'label-outline' },
  git: { sf: 'arrow.triangle.branch', md: 'account-tree' },
  sparkle: { sf: 'sparkles', md: 'auto-awesome' },
  alert: { sf: 'exclamationmark.triangle', md: 'error-outline' },
  target: { sf: 'target', md: 'my-location' },
} as const satisfies Record<string, { sf: SFSymbol; md: MaterialName }>;

export type IconName = keyof typeof ICONS;

type Props = {
  name: IconName;
  size?: number;
  color?: string;
};

export function Icon({ name, size = 22, color = colors.tx }: Props) {
  const icon = ICONS[name];
  if (process.env.EXPO_OS === 'ios') {
    return <SymbolView name={icon.sf} tintColor={color} resizeMode="scaleAspectFit" style={{ width: size, height: size }} />;
  }
  return <MaterialIcons name={icon.md} size={size} color={color} />;
}
