import type { TextStyle } from 'react-native';

import { colors } from './tokens';

/**
 * Type scale from the mockups: heavy titles (~31 pt), body 15–16 pt,
 * meta and timestamps 12–13 pt in muted grey. System font (SF Pro on iOS,
 * Roboto on Android); monospace for commands, paths and code.
 */
export const fonts = {
  mono: process.env.EXPO_OS === 'ios' ? 'Menlo' : 'monospace',
} as const;

export const type = {
  /** Screen titles: "Good evening", "Agents", "Chats". */
  largeTitle: { fontSize: 31, fontWeight: '700', letterSpacing: -0.9, color: colors.tx },
  /** Page titles inside Pages, profile names. */
  title: { fontSize: 25, fontWeight: '700', letterSpacing: -0.7, color: colors.tx },
  /** Row titles, card headings. */
  headline: { fontSize: 17, fontWeight: '600', color: colors.tx },
  /** Default body copy and chat bubbles. */
  body: { fontSize: 16, lineHeight: 22, color: colors.tx },
  /** Secondary body copy (row subtitles, card text). */
  callout: { fontSize: 15, lineHeight: 20, color: colors.tx2 },
  /** Meta: timestamps, counts, captions. */
  meta: { fontSize: 13, color: colors.mu },
  /** Uppercase section labels: PINNED, MORNING BRIEF, NEEDS YOU. */
  section: { fontSize: 12.5, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase', color: colors.mu },
  /** Commands, file paths, diffs, code. */
  mono: { fontSize: 13.5, fontFamily: fonts.mono, color: colors.tx },
  /** Agents and Node list titles (16.5 / 700 in the mockups). */
  rowTitle: { fontSize: 16.5, fontWeight: '700', color: colors.tx },
  /** Row preview line under a list title. */
  rowPreview: { fontSize: 14, lineHeight: 18, color: colors.mu },
  /** Node bubble copy (15.5 / 1.5). */
  nodeBubble: { fontSize: 15.5, lineHeight: 23, color: colors.tx },
  /** Your bubble in a Node chat. */
  ownBubble: { fontSize: 16, lineHeight: 23, color: colors.bubbleOwnText },
  /** File names on chips, glance titles. */
  chipTitle: { fontSize: 13.5, fontWeight: '600', color: colors.tx },
  /** File meta, tool rows, date pills. */
  caption: { fontSize: 12.5, lineHeight: 16, color: colors.mu },
  /** Timestamps under bubbles. */
  time: { fontSize: 11.5, color: colors.mu2 },
  /** One tag on a board card or property. */
  tag: { fontSize: 12.5, fontWeight: '500' },
  /** Markdown title in the view-only sheet. */
  markdownTitle: { fontSize: 27, fontWeight: '700', letterSpacing: -0.4, color: colors.tx },
  /** Markdown section heading. */
  markdownHeading: { fontSize: 19, fontWeight: '700', color: colors.tx },
  /** Highlighted source, line height 21. */
  code: { fontSize: 12.5, lineHeight: 21, fontFamily: fonts.mono, color: colors.tx },
  /** Empty-state title. */
  emptyTitle: { fontSize: 26, fontWeight: '700', letterSpacing: -0.5, color: colors.tx },
  /** A card's title on Today (Triage) and a stat's label sizes (`.fk .t`, 15.5 / 600). */
  cardTitle: { fontSize: 15.5, fontWeight: '600', color: colors.tx },
  /** The request on a Needs me detail ("Wants to run a command", 22 / 700). */
  askTitle: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4, lineHeight: 26, color: colors.tx },
  /** Header capsule name. */
  capsuleTitle: { fontSize: 15.5, fontWeight: '600', color: colors.tx },
  /** Page property label and value. */
  property: { fontSize: 14.5, lineHeight: 20, color: colors.tx },
  /** The letters on a PDF chip. */
  fileMark: { fontSize: 9.5, fontWeight: '800', color: colors.red },
  // pages
  /** A page's title above its properties (v3-p2-page-doc: 27 / 1.2, bold). */
  pageTitle: { fontSize: 27, lineHeight: 32, fontWeight: '700', letterSpacing: -0.7, color: colors.tx },
  /** A row of the page tree (v3-p1-pages-list `.tr .nm`). */
  treeRow: { fontSize: 15.5, color: colors.tx },
  /** A choice in an action sheet (v3-f4-native-action-sheet `.it`). */
  sheetItem: { fontSize: 17, lineHeight: 22, color: colors.tx },
  // agents
  /** Agents: one line of the Changes diff (11.2 / 19.5 mono). */
  diff: { fontSize: 11.2, lineHeight: 19.5, fontFamily: fonts.mono, color: colors.tx2 },
  /** Agents: the terminal tab's text (12.3 / 1.62 mono). */
  terminal: { fontSize: 12.3, lineHeight: 20, fontFamily: fonts.mono, color: colors.tx2 },
  /** Agents: file-type tag in Changes ("TSX"). */
  fileTag: { fontSize: 8.5, fontWeight: '800' },
  /** Agents: New thread sheet title. */
  sheetTitle: { fontSize: 24, fontWeight: '700', letterSpacing: -0.5, color: colors.tx },
  /** Agents: capsule buttons (View PR, Accept all, Commit & push, Start thread). */
  button: { fontSize: 15, fontWeight: '600', color: colors.tx },
  /** Agents: small pills (Reject, Accept, View PR on a card) and the thread's Chat / Changes tabs. */
  buttonSmall: { fontSize: 13.5, fontWeight: '600', color: colors.tx },
  /** Agents: a picker row's value and the Changes card title (15.5 / 500). */
  field: { fontSize: 15.5, fontWeight: '500', color: colors.tx },
  /** Agents: an agent's reply on the whole canvas, as the Claude and Codex iPhone apps set it (16.5 / 25). */
  reply: { fontSize: 16.5, lineHeight: 25, color: colors.tx },
  /** Agents: headings in a reply: # (21), ## (18.5), ### and below (16.5), all bold. */
  replyTitle: { fontSize: 21, lineHeight: 28, fontWeight: '700', letterSpacing: -0.3, color: colors.tx },
  replyHeading: { fontSize: 18.5, lineHeight: 25, fontWeight: '700', letterSpacing: -0.2, color: colors.tx },
  replySubheading: { fontSize: 16.5, lineHeight: 24, fontWeight: '700', color: colors.tx },
  /** Markdown tables: a cell's text (14.5 / 20). */
  tableCell: { fontSize: 14.5, lineHeight: 20, color: colors.tx2 },
  /** Agents: "Thought for 4s", "Used 6 tools" and "Worked for 2m" rows over a reply (15 / 20). */
  stepRow: { fontSize: 15, lineHeight: 20, color: colors.mu },

  // More, Settings, account and sign-in (v3 / v6 mockups)
  /** Row titles in More, Routines, Files (16 / 600). */
  listTitle: { fontSize: 16, fontWeight: '600', color: colors.tx },
  /** Run titles (16 / 500). */
  listLabel: { fontSize: 16, fontWeight: '500', color: colors.tx },
  /** Settings row labels and search fields (15.5). */
  settingLabel: { fontSize: 15.5, color: colors.tx },
  /** Item titles in a card: a held write, a done item, Open conversation (15 / 600). */
  itemTitle: { fontSize: 15, fontWeight: '600', color: colors.tx },
  /** Card text: an instruction, a latest result (14.5 / 22). */
  cardBody: { fontSize: 14.5, lineHeight: 22, color: colors.tx2 },
  /** Lead paragraph under a sign-in or sheet title (16 / 23). */
  lead: { fontSize: 16, lineHeight: 23, color: colors.tx2 },
  /** Small secondary text: a routine's last run, chip labels (13.5). */
  small: { fontSize: 13.5, color: colors.tx2 },
  /** Notes under a card (13.5 / 20, muted). */
  note: { fontSize: 13.5, lineHeight: 20, color: colors.mu },
  /** Filter pill labels (13.5 / 500). */
  filterLabel: { fontSize: 13.5, fontWeight: '500', color: colors.tx2 },
  /** Tiny labels: reset times, tile captions, the viewer's meta (12). */
  label: { fontSize: 12, color: colors.mu },
  /** "View only" and similar badges (11 / 600). */
  badge: { fontSize: 11, fontWeight: '600', letterSpacing: 0.2, color: colors.mu },
  /** A percent beside a usage bar (13 / 600). */
  figure: { fontSize: 13, fontWeight: '600', color: colors.tx, fontVariant: ['tabular-nums'] },
  /** The name on the account sheet (19 / 700). */
  sheetName: { fontSize: 19, fontWeight: '700', color: colors.tx },
  /** Sign-in and pairing codes (32 / 700 mono). */
  codeLarge: { fontSize: 32, fontWeight: '700', letterSpacing: 1, fontFamily: fonts.mono, color: colors.tx },
  /** A line of the file viewer's code (12 / 21 mono). */
  codeLine: { fontSize: 12, lineHeight: 21, fontFamily: fonts.mono, color: colors.tx },
  /** The paste-a-key field (17 mono). */
  keyInput: { fontSize: 17, fontFamily: fonts.mono, color: colors.tx },
  /** Pill button labels: small 14, regular 15, large 16.5 (600). */
  pillLabelSmall: { fontSize: 14, fontWeight: '600', color: colors.tx },
  pillLabel: { fontSize: 15, fontWeight: '600', color: colors.tx },
  pillLabelLarge: { fontSize: 16.5, fontWeight: '600', color: colors.tx },
  /** Node chats: a node's name over its reply. */
  nodeName: { fontSize: 13, fontWeight: '700', color: colors.nodeName },
  /** Node chats: the reactions in a message's menu. */
  emoji: { fontSize: 26, lineHeight: 32 },
  /** Node chats: "Replying to Researcher" over the quote. */
  quoteLabel: { fontSize: 12, fontWeight: '600', color: colors.mu },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof type;
