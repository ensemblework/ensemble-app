/**
 * Design tokens, taken from the approved mockups in `design/source/html`
 * (the `:root` CSS variables shared by every v3 and v5 screen).
 *
 * The app is dark only: true black (#000) on every screen.
 * Change a value here, never hard-code a colour or radius in a screen.
 */

export const colors = {
  /** Screen background: true black. */
  bg: '#000000',
  /** Raised surfaces: cards, rows, sheets (s1 → s3 get lighter). */
  s1: '#141416',
  s2: '#1e1e21',
  s3: '#2a2a2e',

  /** Primary text. */
  tx: '#f4f4f5',
  /** Secondary text (body copy inside cards). */
  tx2: '#c9c9cd',
  /** Muted text: meta, timestamps, section labels. */
  mu: '#85858d',
  /** Faint text: placeholders, disabled. */
  mu2: '#5d5d64',

  /** Hairlines between rows. */
  line: 'rgba(255,255,255,0.07)',
  /** Glass fill and its edge (fallback when liquid glass is unavailable). */
  glass: 'rgba(255,255,255,0.085)',
  glassLine: 'rgba(255,255,255,0.13)',

  /** Orange: send and stop ONLY (composer send, live-thread Stop). */
  accent: '#ff7a3d',
  /** Amber: "Needs you" ONLY (badges, banners, labels). */
  amber: '#f5a524',
  /** Status colours. */
  blue: '#6aa7ff',
  green: '#4cc38a',
  red: '#f0716b',
  purple: '#a78bfa',

  /** Satin Gold: a crew's chat tint and Node's unread counts (DESIGN_SPEC §2.1, `chatTint`). Never an icon colour. */
  gold: '#D7B56F',
  /** The arrow on a Send button filled with the chat tint. */
  onTint: '#14120F',
  /** The gallery's own bubble (warm peach tint). Node chats draw yours in the chat tint (`chatTint`). */
  bubbleOwn: 'rgba(232,163,181,0.2)',
  bubbleOwnText: '#fbe4ea',
  bubbleNode: '#1b1b1e',
  /** Agents thread: the user's own bubble (neutral grey). */
  bubbleAgentOwn: '#2a2a2e',
  /** Primary light button (Allow, Accept): near-white with black text. */
  buttonLight: '#f4f4f5',
  buttonLightText: '#000000',

  /** Tool-call rows (`#161618` in the thread mockups). */
  toolRow: '#161618',
  /** Inline code and link chips. */
  inlineChip: 'rgba(255,255,255,0.09)',
  /** Segmented control track and the selected segment (glass style). */
  segment: 'rgba(255,255,255,0.07)',
  segmentOn: 'rgba(255,255,255,0.16)',
  /** Allow card edge and the soft amber ring. Amber stays "Needs you" only; this ring marks a decision. */
  amberLine: 'rgba(245,165,36,0.32)',
  amberGlow: 'rgba(245,165,36,0.05)',
  /** A Needs me card's edge (`.nmc.am`): softer than the Allow card's. */
  amberEdge: 'rgba(245,165,36,0.22)',
  /** PDF chip icon well. */
  redSoft: 'rgba(240,113,107,0.16)',
  /** Code block surface, and the command well inside an Allow card. */
  codeBg: '#151517',
  codeWell: '#0b0b0c',
  /** Syntax colours from the diff mockups. */
  syntaxKeyword: '#c69cf5',
  syntaxString: '#8fd3a8',
  syntaxFunction: '#7fb7ff',
  syntaxComment: '#6e6e76',
  /** Board and property tags. One tag per card. */
  tagPurpleBg: 'rgba(167,139,250,0.16)',
  tagPurpleFg: '#c4b5fd',
  tagBlueBg: 'rgba(106,167,255,0.16)',
  tagBlueFg: '#9cc4ff',
  tagGreenBg: 'rgba(76,195,138,0.16)',
  tagGreenFg: '#8fd3a8',
  /** Empty-state check well, and the error well. */
  greenSoft: 'rgba(76,195,138,0.08)',
  greenLine: 'rgba(76,195,138,0.5)',
  redLine: 'rgba(240,113,107,0.45)',
  /** Shimmer row behind a steps summary. */
  stepsBg: '#121214',
  /** The "Lead" badge on a crew's lead node (`.leadb` in the crew members mockup): gold, not amber. */
  leadBg: 'rgba(215,181,111,0.18)',
  leadText: '#e8c98a',
  /**
   * Text colours that imported pages carry (Notion's brown, orange, yellow and pink), shown in
   * the page editor only. Page content, not app chrome: orange here is not the send colour.
   */
  inkBrown: '#b8957a',
  inkOrange: '#e59a5c',
  inkYellow: '#d9b95c',
  inkPink: '#e58fb6',
  /**
   * Text highlights on pages (the web's `--highlight-*` dark tints): page content, drawn behind the page's own
   * ink in the page editor, and the colour dots of Aa's Highlight buttons.
   */
  highlightYellow: 'rgba(236,196,50,0.34)',
  highlightGreen: 'rgba(70,190,120,0.32)',
  highlightBlue: 'rgba(70,150,245,0.36)',
  highlightPink: 'rgba(235,95,170,0.34)',

  /** Agents: Changes review diff bands, the unmodified-lines fold and the change bar under a hunk. */
  diffAddBg: 'rgba(76,195,138,0.12)',
  diffDelBg: 'rgba(240,113,107,0.12)',
  diffFold: '#0c0c0d',
  diffBar: '#0d0d0e',
  /** Agents: Reject and Accept pills under a change. */
  rejectBg: 'rgba(240,113,107,0.12)',
  acceptBg: 'rgba(76,195,138,0.16)',
  /** Agents: the New thread sheet surface and the file-type tags in Changes (`.ft`). */
  sheet: '#0b0b0c',
  fileTagBlueBg: 'rgba(47,111,235,0.2)',
  fileTagPurpleBg: 'rgba(167,139,250,0.2)',
  /** Agents: composer capsule over content (`.composer`, glass fallback). */
  composerGlass: 'rgba(32,32,35,0.78)',
  /** Agents: soft ring around the computer picker's online dot. */
  greenRing: 'rgba(76,195,138,0.16)',
  /** Agents: the dimmed screen behind a picker sheet (`.dim`). */
  dim: 'rgba(0,0,0,0.62)',
  /** Agents: the soft glow a thread arrives with (one you started, or one an agent started), in the working blue. */
  arrivalGlow: 'rgba(106,167,255,0.10)',
  /** Agents: a thread's live chip above the composer (working, waiting on you). */
  liveChip: 'rgba(106,167,255,0.12)',
  liveChipLine: 'rgba(106,167,255,0.28)',
  /** Agents: the drawn image stack in a finished thread (the mockup's three tinted cards). */
  stackBlue: '#1f2b40',
  stackPurple: '#2b1f40',
  stackGreen: '#1f4033',
  /** Agents: the drop shadow under floating capsules (composer, Commit & push). */
  shadow: 'rgba(0,0,0,0.6)',
  /** Files: the slides (PPTX) mark. Not the accent: orange stays send/stop only. */
  fileSlides: '#f59e42',
  /** Node chats: a node's name over its reply (`.nname`). */
  nodeName: '#f0b7c6',
  /** Node chats: an allowed approval card inside a reply (`.apill`). */
  approvalBg: 'rgba(76,195,138,0.10)',
  approvalLine: 'rgba(76,195,138,0.22)',
  /** Node search: the matched words (`.hit mark`). */
  searchMark: 'rgba(255,122,61,0.28)',
  searchMarkText: '#ffd2bd',
  /** Node chats: the long-press menu and the reply quote above the composer (`.menu4`, `.quote`). */
  menuBg: 'rgba(40,40,44,0.96)',
  /** The dimmed chats behind Search and the message menu (`.blur`). */
  scrim: 'rgba(0,0,0,0.72)',
  /** Node chats: the lighter dimming over the blurred chat behind the message menu on iPhone (design/04-node/06). */
  menuScrim: 'rgba(0,0,0,0.35)',
  /** Floating search card over the chats (`.glasscard`). */
  searchCard: 'rgba(30,30,33,0.96)',

  /**
   * Today's accents: soft washes of the status colours behind an icon well, a tag or a bar, so each
   * section reads at a glance without loud colour. Never amber or orange (those stay Needs you and send/stop).
   */
  blueSoft: 'rgba(106,167,255,0.14)',
  purpleSoft: 'rgba(167,139,250,0.14)',
  greenTint: 'rgba(76,195,138,0.14)',
  /** Today: the brief's lead line and section rules, a faint blue edge. */
  blueLine: 'rgba(106,167,255,0.45)',
  /** Today: Your week's bars before today (today's bar is solid green). */
  greenBar: 'rgba(76,195,138,0.32)',
  /** Today: the Needs you banner's soft wash and its dot's halo. */
  amberSoft: 'rgba(245,165,36,0.16)',
  /** Pages: the Whiteboards kind's colour and wash (pages blue, boards purple, projects green). */
  teal: '#5cc8d6',
  tealSoft: 'rgba(92,200,214,0.14)',
  /** Pages: the edge of the selected kind tile, a faint line in its colour. */
  blueEdge: 'rgba(106,167,255,0.35)',
  purpleEdge: 'rgba(167,139,250,0.35)',
  greenEdge: 'rgba(76,195,138,0.35)',
  tealEdge: 'rgba(92,200,214,0.35)',
} as const;

/** Corner radii used across the mockups. */
export const radius = {
  xs: 6,
  sm: 12,
  md: 16,
  lg: 18,
  xl: 22,
  /** Glance cards on Today (`.pin`). */
  pin: 20,
  /** Allow card in a thread. */
  ask: 28,
  /** A Needs me card (`.nmc`). */
  needsCard: 26,
  /** The command well inside a Needs me card (`.nmc .cmd`). */
  well: 14,
  /** Date pill. */
  pill: 14,
  /** Board and property tags. */
  tag: 7,
  /** The tail corner of a chat bubble. */
  bubbleTail: 8,
  /** Link chips. */
  link: 9,
  /** Agents: New thread picker rows and fields (`.sel`). */
  field: 15,
  /** Agents: the icon well on the Changes card (`.ibox`) and the terminal's keys (`.key`). */
  iconBox: 11,
  key: 10,
  /** Agents: the caret at the end of a reply that is still arriving. */
  caret: 2,
  /** Usage bars in Metrics, and the foot of a chart bar. */
  bar: 3,
  /** Node search card over the chats (`.glasscard`). */
  sheet: 26,
  /** Composer and floating capsules: half their height. */
  capsule: 999,
} as const;

/** Spacing scale (pt). Prefer `gap` over margins. */
export const space = {
  xxs: 4,
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  /** Horizontal screen padding used by every mockup. */
  screen: 20,
} as const;

/** Fixed control sizes from the design README. */
export const size = {
  /** Round glass icon buttons (back, •••, +, search). */
  iconButton: 44,
  /** Capsule composer height. */
  composer: 52,
  /** Floating tab bar height and radius (native tabs draw their own). */
  tabBar: 66,
  avatarRow: 52,
  avatarSmall: 28,
  /** Node chat header capsule (`.cap2`). */
  headerCapsule: 48,
  /** Thread header capsule (`.cap`). */
  headerCapsuleShort: 44,
  /** Glass segmented control (`.gseg`) and the solid one (`.seg`). */
  segmentGlass: 36,
  segmentSolid: 44,
  /** List rows in Agents and Node (`.arow`). */
  listRow: 70,
  /** Glance card (`.pin`). */
  glanceWidth: 132,
  glanceHeight: 84,
  /** Date pill. */
  datePill: 28,
  /** iPad and tablets (src/components/adaptive.ts): the longest line of text, list or chat before the column centres itself. */
  readable: 720,
  /** iPad and tablets: a form on its own (sign-in, a short sheet), about an iPad form sheet's width. */
  form: 540,
  /** Android tablets: the widest a modal (Create, New thread, Assign) is drawn as a card, like iPadOS's page sheet. */
  modalCard: 680,
  /** iPad and tablets: the list beside a detail (Mail and Notes style), by window width. */
  sidebar: 320,
  sidebarWide: 360,
} as const;

export type ColorToken = keyof typeof colors;

/**
 * Node chats: the chat tint (DESIGN_SPEC §2.1), the colour that means "you" in a chat: your bubble (`tintWash`)
 * and the Send button. In a direct chat it is the node's own colour (its face's hex), in a crew Satin Gold.
 */
export function chatTint(face?: { color?: string } | null): string {
  const color = face?.color;
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color : colors.gold;
}

/** The chat tint over the black canvas, for your bubble: 22 % of the tint (DESIGN_SPEC §2.1). */
export function tintWash(tint: string, alpha = 0.22): string {
  return `${tint}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`;
}
