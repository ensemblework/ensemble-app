import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import type { ComponentProps } from 'react';

import { colors } from '@/theme';

type MaterialName = ComponentProps<typeof MaterialIcons>['name'];

/**
 * Every icon the app uses, by meaning. Each maps to an SF Symbol (iOS) and a
 * Material icon (Android), as the expo-native-ui skill requires.
 * Add new icons here; never use an SF Symbol name directly in a screen.
 *
 * Grouped by area (docs/WORK_SPLIT.md): every icon the mockups draw is here.
 * An area that needs another adds it at the end of its own group. Reuse an
 * icon from any group when the meaning matches. Page icons and pinned tiles
 * come from data: map the stored icon to a name here, never render an emoji.
 */
const ICONS = {
  // shared: used by several areas, and by the built screens and components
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

  // today-needs-me
  filter: { sf: 'line.3.horizontal.decrease', md: 'filter-list' }, // Needs me header; also Files (more-settings) and Board (pages) headers

  // agents
  pullRequest: { sf: 'arrow.triangle.pull', md: 'call-merge' }, // thread Changes card, View PR pill; also the page GitHub property (pages)
  chevronUpDown: { sf: 'chevron.up.chevron.down', md: 'unfold-more' }, // New thread repository and agent pickers; "N unmodified lines" in Changes
  collapseSpace: { sf: 'rectangle.compress.vertical', md: 'unfold-less' }, // Page: + → Remove writing space (the room folds away)
  expand: { sf: 'arrow.up.left.and.arrow.down.right', md: 'open-in-full' }, // Markdown table and image: open full screen
  table: { sf: 'tablecells', md: 'table-chart' }, // Markdown table header
  tools: { sf: 'wrench.and.screwdriver', md: 'build' }, // thread: "Used 6 tools" row
  thought: { sf: 'clock.arrow.circlepath', md: 'history' }, // thread: "Thought for 4s" row
  pencil: { sf: 'pencil', md: 'edit' }, // trace: an edited file; thread menu: Rename
  info: { sf: 'info.circle', md: 'info-outline' }, // trace: a line from the agent's program ("Remote index: …")
  restore: { sf: 'arrow.uturn.backward', md: 'restore' }, // Agents Bin: Restore a deleted thread

  // node-chats
  chevronUp: { sf: 'chevron.up', md: 'expand-less' }, // "Used 16 tools" when expanded
  scrollDown: { sf: 'arrow.down', md: 'arrow-downward' }, // round jump-to-latest button over a chat
  reply: { sf: 'arrowshape.turn.up.left', md: 'reply' }, // message menu: Reply
  pin: { sf: 'pin', md: 'push-pin' }, // message menu: Pin
  trace: { sf: 'waveform.path.ecg', md: 'monitor-heart' }, // message menu: Trace (node messages)
  trash: { sf: 'trash', md: 'delete-outline' }, // message menu: Delete (own messages); also Delete crew (node-create)
  quickLook: { sf: 'eye', md: 'visibility' }, // native document sheet: Quick Look; also Files (more-settings)
  download: { sf: 'square.and.arrow.down', md: 'file-download' }, // native document sheet: Save to Files; also Export as Markdown (node-create) and Files (more-settings)
  react: { sf: 'face.smiling', md: 'add-reaction' }, // message menu: React (the eight reactions)
  photo: { sf: 'photo', md: 'image' }, // attach a photo from the library; also a whiteboard's Add picture
  camera: { sf: 'camera', md: 'photo-camera' }, // whiteboard: Add picture → Take photo

  // node-create
  group: { sf: 'person.2', md: 'people-outline' }, // Create: Crew; crew profile Members row; also Settings "Spaces & sharing" (more-settings)
  model: { sf: 'sparkle', md: 'auto-awesome' }, // Chat model field, node profile Model row; also Settings Assistant row (more-settings)
  crown: { sf: 'crown', md: 'workspace-premium' }, // "Lead" badge on a crew member; member menu: Make lead
  removePerson: { sf: 'person.badge.minus', md: 'person-remove' }, // member menu: Remove
  checkbox: { sf: 'square', md: 'check-box-outline-blank' }, // Create crew "Your nodes" multi-select; also an open to-do on a page (pages)
  thinking: { sf: 'brain', md: 'psychology' }, // node profile Thinking row (low, medium, high)

  // pages
  checkboxChecked: { sf: 'checkmark.square', md: 'check-box' }, // a done to-do on a page
  compose: { sf: 'square.and.pencil', md: 'edit-square' }, // Pages header new page; also a page icon
  board: { sf: 'rectangle.split.3x1', md: 'view-column' }, // board page icon in the tree and the page breadcrumb
  compass: { sf: 'location.north.circle', md: 'explore' }, // page icon
  sync: { sf: 'arrow.triangle.2.circlepath', md: 'sync' }, // page icon
  book: { sf: 'book', md: 'menu-book' }, // page icon
  paperPlane: { sf: 'paperplane', md: 'send' }, // page icon
  textFormat: { sf: 'textformat', md: 'text-fields' }, // page editor bottom bar: text style
  star: { sf: 'star', md: 'star-border' }, // page menu: Add to favourites
  bold: { sf: 'bold', md: 'format-bold' }, // page editor Aa panel
  italic: { sf: 'italic', md: 'format-italic' }, // page editor Aa panel
  underline: { sf: 'underline', md: 'format-underlined' }, // page editor Aa panel
  strikethrough: { sf: 'strikethrough', md: 'format-strikethrough' }, // page editor Aa panel
  inlineCode: { sf: 'chevron.left.forwardslash.chevron.right', md: 'code' }, // page editor Aa panel and / Code
  indent: { sf: 'increase.indent', md: 'format-indent-increase' }, // page editor keyboard toolbar
  outdent: { sf: 'decrease.indent', md: 'format-indent-decrease' }, // page editor keyboard toolbar
  undo: { sf: 'arrow.uturn.backward', md: 'undo' }, // page editor keyboard toolbar
  redo: { sf: 'arrow.uturn.forward', md: 'redo' }, // page editor keyboard toolbar
  keyboardDown: { sf: 'keyboard.chevron.compact.down', md: 'keyboard-hide' }, // page editor keyboard toolbar: done
  at: { sf: 'at', md: 'alternate-email' }, // page editor keyboard toolbar: mention
  checklist: { sf: 'checklist', md: 'checklist' }, // page editor: checklist block
  numberedList: { sf: 'list.number', md: 'format-list-numbered' }, // page editor: numbered list block
  quote: { sf: 'text.quote', md: 'format-quote' }, // page editor: quote block
  divider: { sf: 'minus', md: 'horizontal-rule' }, // page editor: divider block
  toggle: { sf: 'chevron.right.square', md: 'arrow-right' }, // page editor: collapsible block
  diagram: { sf: 'point.3.connected.trianglepath.dotted', md: 'account-tree' }, // page editor @ list: diagrams
  starFill: { sf: 'star.fill', md: 'star' }, // Pages list: a favourite's mark; menus: Remove from favourites
  project: { sf: 'square.stack.3d.up', md: 'layers' }, // Pages: a project row and the Projects switch
  move: { sf: 'folder.badge.plus', md: 'drive-file-move' }, // Pages list menu: Move to another page
  rename: { sf: 'pencil', md: 'edit' }, // Pages list menus: Rename
  insertBlock: { sf: 'text.badge.plus', md: 'post-add' }, // page: insert a block (bottom right, keyboard toolbar)
  duplicate: { sf: 'plus.square.on.square', md: 'library-add' }, // page menu: Duplicate
  whiteboard: { sf: 'scribble.variable', md: 'gesture' }, // Pages: a whiteboard row, the + menu, the Whiteboards switch
  archive: { sf: 'archivebox', md: 'archive' }, // whiteboard menu: Archive
  unarchive: { sf: 'arrow.uturn.backward.circle', md: 'unarchive' }, // whiteboard menu and archived note: Restore

  // more-settings
  run: { sf: 'play', md: 'play-arrow' }, // More: Runs row; routine detail Run now
  pause: { sf: 'pause', md: 'pause' }, // routine detail: pause
  metrics: { sf: 'chart.bar.xaxis', md: 'bar-chart' }, // More: Metrics row
  files: { sf: 'doc.on.doc', md: 'file-copy' }, // More: Files row (two stacked documents)
  recap: { sf: 'text.alignleft', md: 'notes' }, // More: Weekly recap row
  succeeded: { sf: 'checkmark.circle', md: 'check-circle-outline' }, // Runs: a finished run
  failed: { sf: 'xmark.circle', md: 'highlight-off' }, // Runs: a failed or stopped run
  computer: { sf: 'cpu', md: 'memory' }, // account sheet Pair a computer; Settings Computers; sign-out computer row
  help: { sf: 'questionmark.circle', md: 'help-outline' }, // account sheet Help & feedback
  signOut: { sf: 'rectangle.portrait.and.arrow.right', md: 'logout' }, // account sheet Sign out
  appearance: { sf: 'moon', md: 'dark-mode' }, // Settings Appearance
  link: { sf: 'link', md: 'link' }, // Settings Connections
  openExternal: { sf: 'arrow.up.right.square', md: 'open-in-new' }, // sign-in waiting: Open Ensemble on the web

  // iPad and tablet layout (src/components/split-view.tsx)
  sidebar: { sf: 'sidebar.left', md: 'view-sidebar' }, // detail header: show or hide the list beside it
  // Pen ink on a page: the page's Draw control and the pen bar (symbols up to iOS 16: Expo Go's floor is 16.4).
  draw: { sf: 'pencil.tip.crop.circle', md: 'draw' },
  inkPen: { sf: 'pencil.tip', md: 'create' },
  highlighter: { sf: 'highlighter', md: 'border-color' },
  eraser: { sf: 'eraser', md: 'auto-fix-normal' },
  lasso: { sf: 'lasso', md: 'gesture' },
  // the pen bar's menu (src/screens/pages/page-ink-tools.tsx)
  inkBackground: { sf: 'square.grid.3x3', md: 'grid-on' },
  inkCollapse: { sf: 'arrow.down.right.and.arrow.up.left', md: 'close-fullscreen' },
  inkHide: { sf: 'eye.slash', md: 'visibility-off' },
  dockTop: { sf: 'rectangle.tophalf.inset.filled', md: 'border-top' },
  dockBottom: { sf: 'rectangle.bottomhalf.inset.filled', md: 'border-bottom' },
  dockLeft: { sf: 'rectangle.lefthalf.inset.filled', md: 'border-left' },
  dockRight: { sf: 'rectangle.righthalf.inset.filled', md: 'border-right' },
  fingerDraw: { sf: 'hand.point.up.left', md: 'touch-app' },
  pencilTypes: { sf: 'textformat', md: 'text-fields' },
  eraserParts: { sf: 'eraser.line.dashed', md: 'auto-fix-normal' },
} as const satisfies Record<string, { sf: SFSymbol; md: MaterialName }>;

export type IconName = keyof typeof ICONS;

type Props = {
  name: IconName;
  size?: number;
  color?: string;
};

/** The SF Symbol for an icon, for native iOS menus (`@expo/ui` menu items take a symbol name). */
export function symbolName(name: IconName): SFSymbol {
  return ICONS[name].sf;
}

export function Icon({ name, size = 22, color = colors.tx }: Props) {
  const icon = ICONS[name];
  if (process.env.EXPO_OS === 'ios') {
    return <SymbolView name={icon.sf} tintColor={color} resizeMode="scaleAspectFit" style={{ width: size, height: size }} />;
  }
  return <MaterialIcons name={icon.md} size={size} color={color} />;
}
