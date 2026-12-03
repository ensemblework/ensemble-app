# Design system

The approved mockups in [`design/`](../design/README.md) are the source of truth for how the app looks. This file says how they map to code. When a mockup and a generic skill disagree (for example a skill says "use the system background colour"), **the mockup wins**.

## How to read a design

- Each screen is a PNG at 3× (393 × 852 pt). Open the PNG to see it.
- For exact numbers, open the matching HTML in `design/source/html/` in a browser: 1 CSS px = 1 pt in the app. `v3-*.html` are the Hub screens (Today, Agents, Needs me, Pages, More, Settings); `v5-*.html` are Node and Crew. `design/README.md` maps each PNG to its HTML and lists what is mock or inferred.
- Screens in the v3 set still show an older Node tab icon. Use the live Node tab from Today, Agents home and Node everywhere.

## Tokens

All in `src/theme`. Never hard-code a colour, radius or font size in a screen.

| Token | Value | Use |
| --- | --- | --- |
| `colors.bg` | `#000` | Every screen (true black, dark only) |
| `colors.s1` / `s2` / `s3` | `#141416` / `#1e1e21` / `#2a2a2e` | Cards and rows, raised controls, pressed states |
| `colors.tx` / `tx2` | `#f4f4f5` / `#c9c9cd` | Primary / secondary text |
| `colors.mu` / `mu2` | `#85858d` / `#5d5d64` | Meta and section labels / placeholders |
| `colors.line` | 7 % white | Hairlines between rows |
| `colors.glass` / `glassLine` | 8.5 % / 13 % white | Glass fallback fill and edge |
| `colors.accent` | `#ff7a3d` orange | **Send and Stop only** |
| `colors.amber` | `#f5a524` | **"Needs you" only** (badges, banners, labels) |
| `colors.blue` / `green` / `red` / `purple` | status | Working, success / additions, overdue / deletions, done |
| `colors.bubbleOwn` / `bubbleOwnText` | peach tint | Your bubbles in Node chats |
| `colors.bubbleNode` / `bubbleAgentOwn` | greys | Node bubbles; your bubbles in Agents threads |
| `radius` | 6 · 12 · 16 · 18 · 22 · capsule | Rounded corners (use `borderCurve: 'continuous'`) |
| `space.screen` | 20 | Side padding of every screen |
| `size.iconButton` / `composer` / `tabBar` | 44 / 52 / 66 | Glass buttons, composer, floating tab bar |

Type scale (`type` in `src/theme/typography.ts`, used through `<AppText variant=…>`):

| Variant | Size / weight | Use |
| --- | --- | --- |
| `largeTitle` | 31 / 700 | "Good evening", "Agents", "Chats" |
| `title` | 25 / 700 | Page titles, profile names |
| `headline` | 17 / 600 | Row titles, card headings |
| `body` | 16 | Body text, bubbles |
| `callout` | 15, secondary colour | Row subtitles, card text |
| `meta` | 13, muted | Timestamps, counts |
| `section` | 12.5 / 600, uppercase, spaced | PINNED, NEEDS YOU |
| `mono` | 13.5 monospace | Commands, paths, diffs, code |

## Style by area

| Area | Follows | Signature pieces |
| --- | --- | --- |
| Node and Crew | Grok Bot iPhone app | Floating glass round buttons, floating header capsule (avatar + name + @handle), rounded bubbles (peach for you), file chips, capsule composer with + / mic / orange send, floating search capsule |
| Agents | Cursor (list, Changes diff, review actions) and Orca (grouped lists, new-thread sheet, glance cards) | Minimal rows with agent monogram + status dot, Chat / Changes segmented control, Allow card |
| Pages & Boards | Notion iOS app | Page tree with emoji, property rows, one board column per swipe |
| Today, More, Settings | Ensemble web, laid out for a phone | Glance chips, amber banner, grouped lists |

## Components

Built (in `src/components/`):

| Component | File | Notes |
| --- | --- | --- |
| `AppText` | `app-text.tsx` | Text with a type variant |
| `Icon` | `icon.tsx` | SF Symbol on iOS, Material icon on Android; add names to its map |
| `GlassSurface` | `glass-surface.tsx` | Liquid glass on iOS 26, blur on older iOS, translucent fill on Android |
| `GlassButton` | `glass-button.tsx` | 44 pt round glass icon button with haptics |
| `Avatar` | `avatar.tsx` | Person ("A") or agent monogram, with status dot |
| `Badge` | `badge.tsx` | Amber count / dot (Needs you) or orange (unread) |
| `Chip` | `chip.tsx` | Glance chips and filter pills |
| `SectionHeader` | `section-header.tsx` | Uppercase label + right link |
| `Composer` | `composer.tsx` | Capsule composer: + / text / mic / send or stop |
| `LinkList` | `link-list.tsx` | Grouped navigation rows |
| `NodeFace` | `node-face.tsx` | **Placeholder** orb; port the real faces (PLAN.md, M2) |
| `ScreenPlaceholder` | `screen-placeholder.tsx` | Stand-in for unbuilt screens |

To build (M2 in [PLAN.md](PLAN.md)): header capsule · list row (avatar, title, subtitle, trailing time / badge / action button) · segmented control (`@expo/ui`) · node bubble, own bubble, agent bubble · date pill · tool-call row and "Used N tools" group · steps summary · Allow card · file chip and image stack · link chip · Markdown renderer · code view · diff view · glance card (Pinned) · property row · board card (one tag) · context menu (`@expo/ui`) · empty, error and loading states · member cluster (crew avatars).

Put a component in `src/components/` only when two screens use it. A piece used by one screen lives next to that screen in `src/screens/<area>/`.

## Product rules (from design/README.md, locked)

1. **No editing of code files or agent artifacts** on the phone. Markdown, source, patches and agent output are view-only. **Pages and Boards may be edited.**
2. **PDFs, Office files, images and other documents are never opened inside the app.** They use the native menu (Quick Look, Open in Files, Save to Files, Share), in Node chats and in Files alike. Only code and Markdown / text get the in-app view-only sheet.
3. **The terminal** in an Agents thread appears only when Settings → AI → "Show terminal in threads" is on (off by default).
4. **Board cards show exactly one tag.**
5. **Node has no generic new-chat / node-picker home.** Tap a row to chat; **+** opens Create.
6. **Create offers Node and Crew only.** Room is out of v1.
7. In **Changes**, Accept, Reject and Commit & push are review actions, not editing.
8. **Metrics** shows each connected agent's limits, usage, reset times and one or two small charts, not the full web Metrics page.
9. **Files** is in v1, under More.
10. **No emoji in the app's own UI.** Do not render an emoji icon, including one the API sends (a page icon, a pinned card). This overrides emoji drawn on the mockups. Emoji inside a person's Node chat messages, and reactions, stay.

Colour rules: orange is only for send and stop; amber is only for "Needs you".

## Copy

- Short, plain sentences; British spelling, as in the design docs ("colour", "favourites").
- No em dashes or `--` in text the user sees (Ensemble's rule).
- Use the words on the mockups ("Needs you", "Waiting on you", "Hand off to an agent").

## Accessibility

- Every icon-only control has an `accessibilityLabel`.
- Text scales with Dynamic Type; layouts must survive the largest sizes (wrap, don't clip).
- Touch targets are at least 44 × 44 pt.
- Don't rely on colour alone: Needs you rows also say what is needed.
