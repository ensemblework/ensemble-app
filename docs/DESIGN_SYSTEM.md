# Design system

The approved mockups in [`design/`](../design/README.md) are the source of truth for how the app looks. This file says how they map to code. When a mockup and a generic skill disagree (for example a skill says "use the system background colour"), **the mockup wins**.

## How to read a design

- Each screen is a PNG at 3× (393 × 852 pt). Open the PNG to see it.
- For exact numbers, open the matching HTML in `design/source/html/` in a browser: 1 CSS px = 1 pt in the app. `v3-*.html` are the Hub screens (Today, Agents, Needs me, Pages, More, Settings); `v5-*.html` are Node and Crew. `design/README.md` maps each PNG to its HTML and lists what is mock or inferred.
- Every screen with a tab bar uses the live Node tab: the Network icon (tinted like the others) and the amber dot. The mockups' coral face on that tab is replaced (DESIGN_SPEC §3.3).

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
| `colors.accent` | `#ff7a3d` orange | **Send and Stop only**, in Agents (Node chats use the chat tint for Send, and ink for Stop) |
| `colors.amber` | `#f5a524` | **"Needs you" only** (badges, banners, labels) |
| `colors.leadBg` / `leadText` | gold tint / `#e8c98a` | The "Lead" badge on a crew's lead node (not amber) |
| `colors.blue` / `green` / `red` / `purple` | status | Working, success / additions, overdue / deletions, done |
| `colors.bubbleOwn` / `bubbleOwnText` | peach tint | The gallery's own bubble. Node chats draw yours in the chat tint |
| `chatTint(face)`, `tintWash(tint)`, `colors.gold`, `colors.onTint` | node colour or Satin Gold `#D7B56F` | Node chats (`src/theme/tokens.ts`): the colour that means you. In a direct chat the node's own colour, in a crew Satin Gold. Your bubble is the tint at 22 % over black, Send is filled with it (`onTint` arrow). Node's unread counts are Satin Gold |
| `colors.bubbleNode` / `bubbleAgentOwn` | greys | Node bubbles; your bubbles in Agents threads |
| `radius` | 6 · 12 · 16 · 18 · 22 · capsule | Rounded corners (use `borderCurve: 'continuous'`) |
| `space.screen` | 20 | Side padding of every screen |
| `size.iconButton` / `composer` / `tabBar` | 44 / 52 / 66 | Glass buttons, composer, floating tab bar |
| `size.readable` / `form` | 720 / 540 | iPad and tablets: the widest column of text, lists and chats (`readableContent`); a form or a sheet the app draws (sign-in, `useSheetCard`) |
| `size.sidebar` / `sidebarWide` | 320 / 360 | iPad and tablets: the list beside its detail (`SplitView`), from 1000 pt wide the larger |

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
| `rowTitle` / `rowPreview` | 16.5 / 700, and 14 | List titles and the line under them |
| `nodeBubble` / `ownBubble` | 15.5 and 16 | Node bubbles, and your peach bubble |
| `code` | 12.5 monospace | The view-only code block |
| `markdownTitle` / `markdownHeading` | 27 / 19 | Headings in rendered Markdown |
| `reply` / `replyTitle` / `replyHeading` | 16.5 / 21 / 18.5 | An agent's reply on the whole canvas, and its headings |
| `tableCell` | 14.5 | A cell of a Markdown table |
| `emptyTitle` | 26 / 700 | Empty and error titles |

## Style by area

| Area | Follows | Signature pieces |
| --- | --- | --- |
| Node and Crew | Grok Bot iPhone app | Floating glass round buttons, floating header capsule (avatar + name + @handle), rounded bubbles (peach for you), file chips, capsule composer with + / mic / orange send, search as a round button in the top bar (the owner moved it from the mockup's floating capsule) |
| Agents | Cursor (list), Orca (grouped lists, new-thread sheet, glance cards), the web Code tab (projects and folders, Bin), and the Claude and ChatGPT iPhone apps (everything in the chat: replies on the whole canvas, trace rows and the trace sheet) | Rows with the agent's logo + status dot, each group's rows on one raised card (`CardCell`: `s1`, a hairline from the text's edge between rows, Needs you's card edged in amber), search and New thread in one glass capsule (`GlassButtonGroup`), Allow card, replies on the whole canvas (no bubble) with one short trace row per run of thinking and tool calls ("Worked for 2m 38s ›") |
| Pages & Boards | Notion iOS app | Page tree with monochrome line icons, property rows, one board column per swipe |
| Today, More, Settings | Ensemble web, laid out for a phone | Glance chips, amber banner, grouped lists |

## Components

Built (in `src/components/`):

| Component | File | Notes |
| --- | --- | --- |
| `AppText` | `app-text.tsx` | Text with a type variant |
| `Icon` | `icon.tsx` | One Lucide icon on every platform ("Icons" below). The map holds every icon the app draws, grouped by area, each with an SF Symbol and a Material name for native menus; add a missing one at the end of your area's group |
| `GlassSurface` | `glass-surface.tsx` | Liquid glass on iOS 26, blur on older iOS, translucent fill on Android |
| `GlassButtonGroup` | `glass-button.tsx` | Two or three header buttons in one 44 pt glass capsule (Agents home: search and New thread), each with its own label, haptic and popover anchor |
| `GlassButton` | `glass-button.tsx` | 44 pt round glass icon button with haptics. Dims while held; on Android it also ripples inside its circle |
| `Avatar` | `avatar.tsx` | A person: their Ensemble picture (`avatar` id, drawn by `PersonaAvatar`, `persona-avatar.tsx`), else their initials on orange ("AS", Ensemble's rule in `src/utils/person-avatar.ts`); or an agent (`kind="agent"`), which draws the agent's real logo through `AgentLogo` (never letters; `routine` is the routine mark, Repeat). Optional status dot |
| `AccountButton` | `account-button.tsx` | The signed-in person's avatar at the top left of each tab's own screen (`useMe()`); opens the account sheet. The tab stacks put it there (`tabStackScreenOptions`); a deeper screen has the native back button instead |
| `AgentLogo`, `AgentGlyph` | `agent-logo.tsx` | A coding agent's real logo (Claude, OpenAI for Codex, Cursor, Copilot, Gemini, Grok, OpenCode, Qwen, Kimi, Mistral, Google for Antigravity, Ensemble), white on a dark disc as the web masks them, with the status dot; letters for an agent with no mark. The marks are copied from the web app (`agent-logo-marks.ts`, generated). Use it instead of `Avatar`'s agent monograms |
| `CopyButton`, `useCopy` | `copy-button.tsx` | Copy with a light tap and "Copied" for a moment (code blocks, tables, a reply) |
| `Badge` | `badge.tsx` | Amber count / dot (Needs you) or orange (unread) |
| `Chip` | `chip.tsx` | Glance chips and filter pills. `dot` puts a small coloured dot in front (Today's glance) |
| `SectionHeader` | `section-header.tsx` | Uppercase label + right link. `icon` and `iconColor` add a small line icon before the label (Today's sections) |
| `Composer` | `composer.tsx` | Capsule composer: + / text / mic / send or stop. Optional controlled `value`, `canSendEmpty` (attachments ready) and `idleIcon` (`send` draws the dimmed arrow). `variant="node"` is a Node chat's (DESIGN_SPEC §7): one pill holding `header` (the reply quote, attachment tiles) over the row, 36 pt buttons, Send in the chat `tint`, Stop in ink with a square, 15 / 22 text up to six lines; with `accessory` (the model chip) the words take the first line and +, the chip and Send sit under them |
| `LinkList` | `link-list.tsx` | Grouped navigation rows |
| `NodeFace` | `node-face.tsx` | Skia port of the web face. Nine picker shapes (including gumdrop), eight named colours plus any `#RRGGBB`, eyes dot / happy / sleepy, and the legacy fallbacks (`puff`, `capsule`, `line`, `wide`, `star`, `soft`). States: idle, thinking, working, error, sleeping. `size` is the whole frame: the body fills about 0.56 of it (the web face's camera), where the mockups' placeholder blobs fill about 0.88. `MemberCluster` compensates; a list row or header may need a larger `size` to match a mockup. |
| `HeaderCapsule` | `header-capsule.tsx` | Thread capsule (name + status dot) and Node chat capsule (name + handle). `leading` replaces the face (a crew's `MemberCluster`) |
| `ListRow` | `list-row.tsx` | Avatar, title, subtitle, trailing time, badge or action. `badgeTone="accent"` for Node unread counts |
| `SegmentedControl` | `segmented-control.tsx` | Glass (36 pt) and solid (44 pt), matched to the mockup rather than the system control |
| `OwnBubble`, `NodeBubble`, `AgentBubble` | `chat-bubble.tsx` | Peach own bubble, node bubble, agent thread bubbles |
| `ToolCallRow`, `UsedTools` | `tool-call-row.tsx` | One tool line with the wrench, and "Used N tools" (in the gallery only: chats use `TraceRow`) |
| `StepsSummary` | `steps-summary.tsx` | List glyph, step count, detail, disclosure chevron, and the step still running (in the gallery only: chats use `TraceRow`) |
| `TraceRow` | `trace-row.tsx` | One short row per run of thinking and tool calls, as the Claude iPhone app: a fitting line icon (a spinner while it runs; thinking is a 6 pt dot), muted words ("Read 5 files", "Searched the web", "Worked for 2m 38s"), a red failed count, a chevron. Agents threads (Node chats fold a reply's steps into one "6 steps ›" row above it) |
| `TraceSheet` | `trace-sheet.tsx` | The run as a vertical timeline in a page sheet with Close: thoughts as bullet lines, each tool call as icon + short title + one line of detail (tap a long one to read it all), notes, a footer line. Loading, error, empty |
| `trace-model` | `trace-model.ts` | Pure: raw tool names and inputs from every agent and Node's own tools in plain words (`describeTool`), a row's words (`traceLabel`), the sheet's rows (`traceRows`), and an agent program's own lines ("Info: …") taken out of a reply (`splitSystemLines`). Unit tested |
| `KeyboardRoom` | `keyboard-room.tsx` | A full-screen chat's body kept above the keyboard frame by frame (`react-native-keyboard-controller`'s animation); what `KeyboardAvoidingView` did, without its Reanimated warning |
| `AllowCard` | `allow-card.tsx` | The ask mark (`ShieldCheck`, muted), command, working directory, Don't allow / Allow |
| `FileChip` | `file-chip.tsx` | File and PDF chips. Opens through the system share sheet, not in the app. `variant="pill"`: a Node chat's 36 pt capsule (paperclip, name, size) |
| `FileChangesCard` | `file-changes-card.tsx` | What a node's turn edited, created or deleted on your computer (`kind: files`): "3 files changed", "+12 −4" when the computer counts, the computer; each file with its mark (`fileEdited`, `fileCreated`, `fileDeleted`), name, folder, New or Deleted and its counts, six at first. View only. Pure parts tested |
| `LinkChip` | `link-chip.tsx` | Inline link |
| `DatePill` | `date-pill.tsx` | Day marker between messages |
| `GlanceCard` | `glance-card.tsx` | Pinned tile with a line icon. `accent` sets the icon in a soft tinted well (Today, which gives a task without an icon the `checkbox` icon) |
| `BoardCard` | `board-card.tsx` | One card, at most one tag (none when the item has no label). Footer is an avatar, a status line and a date, or a plain caption. Pressed, it lightens. `lifted` is the copy that follows the finger while a card is dragged; `accessibilityActions` carry the board's Move actions for VoiceOver |
| `PropertyRow` | `property-row.tsx` | Page property: icon, label, value or one tag |
| `Tag` | `tag.tsx` | The single tag used by board cards and properties. Purple, blue or green; never amber |
| `EmptyState` | `empty-state.tsx` | Clear state, with a line icon |
| `ErrorState` | `error-state.tsx` | Couldn't load, with Try again |
| `LoadingSkeleton`, `LoadingRows` | `loading-skeleton.tsx` | Pulsing blocks |
| `MarkdownView` | `markdown-view.tsx` | `marked` lexer to components: headings, paragraphs, lists (ordered, nested, tasks; the marker sits in the item's padding so text wraps like a paragraph), quotes, rules, code (`CodeView` in a 12 pt frame with its language and Copy, no Copy while streaming, a diff's added and removed lines washed green and red, scrolls sideways), tables (`markdown-table.tsx`, DESIGN_SPEC §6.2: the header row on the raised grey, columns sized to their text and fitted to the width when their words fit, cells wrap, otherwise sideways scroll; the first 12 rows, then Show all; under it Copy, as Markdown or as CSV, and Full screen, where the header row stays), images (`markdown-image.tsx`: inline at their shape, full screen with pinch to zoom and Share; a path on the agent's computer says so), and Ensemble records (`record-card.tsx`: a page, task or file link shows its title, never its address, and a card after the block; pages and tasks open in Pages, files in the file viewer). Page highlights (`==words==`, `<mark data-color="green">`) draw on the page's tints. Text, links and inline code always wrap. View only. `variant`: `document`, `chat` (the node bubble's size; short links keep the link chip) or `reply` (an agent's answer on the whole canvas). `renderLink` draws a link another way (Node chats: @mention chips, underlined issue numbers); `recordCards={false}` turns the cards off; `streaming` (text still arriving) shows no cards and looks up no titles until it is complete. Pure parts in `markdown-model.ts` |
| `CodeView` | `code-view.tsx` | `prism-react-renderer`. View only. Shell and diff have no grammar and show as plain mono. Optional `header` (language and Copy), `lineNumbers={false}` and `overflow="scroll"` (lines stay whole and scroll sideways), as a code block in a reply. A whole file needs a virtualised list of lines |
| `MemberCluster` | `member-cluster.tsx` | A crew's avatar: up to four member faces in the corners of a square (58/39 in Chats, 40/24 in the crew chat header, 120/68 on the crew profile) |
| `ImageStack`, `ImageGrid` | `image-stack.tsx` | Photos in an Agents thread: up to three cards fanned out, the count and a caption beside them. `ImageGrid`, a Node chat's pictures (DESIGN_SPEC §6.3): one at its shape (at most 260 pt), two to four as 120 pt squares, "+N" past four. Tapping hands the pictures to the system, never an in-app viewer |
| `ScreenPlaceholder` | `screen-placeholder.tsx` | Stand-in for unbuilt screens |
| `haptics`, `withToggleHaptic` | `src/utils/haptics.ts` | Every haptic in the app: `tap`, `select`, `tick` (a gesture far enough to act), `lift`, `drop`, `toggleOn`, `toggleOff`, `success`, `warning`, `error`. The iPhone plays the Taptic Engine's feedback; Android plays the system's own haptic constants (`performAndroidHapticsAsync`), crisp clicks rather than a vibration. `withToggleHaptic` gives an Android switch its click (the iPhone's switch has its own) |
| `SwipeRow` | `src/screens/agents/home-rows.tsx` | Agents home's thread rows swipe as Mail's do: right to Pin or Unpin, left to Delete, or Stop while the agent works; a tick when far enough to stay open |
| `withHaptic` | `haptic-press.ts` | Wraps a press handler with a subtle haptic (`tap`, or `select` for a choice); undefined stays undefined |
| `usePullRefresh` | `pull-refresh.ts` | Pull to refresh: the spinner only for the pull, a soft tick when the data is in. `refreshControl={<RefreshControl {...pull} />}` |
| Stack options | `tab-stack-options.ts` | `stackDefaults` (empty title, so no screen ever shows a route name such as "[pageId]"), `tabStackScreenOptions` (every tab's Stack: the avatar on the tab's own screen, the native back button deeper), `pushOptions`, `sheetOptions` |
| `headerRightButtons`, `headerLeftButtons` | `header-buttons.ts` | The buttons at a screen's top right and the avatar or sidebar button at its top left. Use them, never `headerRight` or `headerLeft` alone: on iOS 26 a custom bar view gets a shared glass capsule of its own, and our buttons already draw their glass circle, so the two overlapped (a circle in a capsule, two buttons in one pill). They pass the view as one custom item with `hidesSharedBackground`; Android and the web keep `headerRight` |
| `headerTitleWidth`, `useHeaderTitleWidth` | `header-title-width.ts` | The widest a custom header title (`HeaderCapsule`, a whiteboard's or diagram's two-line title) may be so it clears the back button and the screen's buttons at the right on a phone. `HeaderCapsule` takes `rightButtons` (1 by default) |
| `pressFeedback`, `roundRipple` | `press-feedback.ts` | How a button, row, card or chip answers a touch: it dims while held (`style={(state) => [base, pressFeedback(state)]}`). Every shared component uses it, so no tap goes without a sign. Rows are the exception: a pressed row (`ListRow`, an Agents thread row, a Chats row) lights up on `s1` a little past its text and scales to 0.985 `roundRipple` is the Android ripple of the round glass buttons |
| `ChoiceSheet`, `ChoiceRow` | `choice-sheet.tsx` | A card over the screen to pick or tune one thing (title, optional subtitle and header, Cancel or Done), and its rows (mark, title, detail, tick). Works on iOS, Android and the web preview |
| `ModelPickerSheet`, `ModelField` | `model-picker.tsx` | Who does the work. Each agent once, as a header with its real logo, name and sign-in; under it its models titled by the model's own name, with the agent's name, context size, thinking levels and cost as the subtitle. Optional Auto row (the task's tier) and search. `ModelField` shows the choice (logo, model name, "Copilot · your plan · medium cost"). Rows come from `agentOptions` (`src/api/hub/models-view.ts`) |
| `EffortPicker`, `EffortSheet`, `EffortField` | `effort-picker.tsx` | The model's thinking level (Auto and the levels it takes), context window ("200K", "922K") and fast mode, as the web's thinking picker; the field reads "Extra high · 922K". Nothing the model does not take is offered (`hasTuning`) |
| `ModelChip` | `model-chip.tsx` | Read-only: the model a run used, with its thinking and context size ("Opus 5.5 · High · 1M"), named from what the computer reported. Props: `engine`, `model`, `effort`, `context`, `deviceId`, `logo` |
| `FolderBrowserSheet` | `folder-browser.tsx` | Browse a paired computer's folders through the Code relay (places, path, sub-folders, New folder), trust a folder outside the workspace, start a git repository, or share it for runs (`share`). Falls back to the known folders on an older computer |
| `useAdaptive`, `readableInset`, `useSheetCard` | `adaptive.ts` | iPad and tablets: the window's layout class (`split` from 700 pt, `wide` from 1000 pt, the list's width), side padding that centres a readable column in a list, and a sheet card at a form sheet's width. One code path: phones get `null` and their own padding. See SYSTEM_DESIGN.md §3 |
| `SplitView`, `TabRootHeader`, `SplitPlaceholder`, `SidebarToggle` | `split-view.tsx` | iPad list and detail (Mail and Notes style) for Agents, Node, Pages and More. `useOpenDetail`, `useDetailNav`, `useIsOpenBeside` open a row beside the list and mark it; `openInTab` opens a detail from outside the list (Today, Needs me, a sheet, Node's Search; future links and notifications too) without stacking it over another, through the Stack each tab's `index` registers (`useTabStackHandle`); `closeOpenDetail` closes a deleted one; `usePaneWidth` is the width a screen in the Stack has; `useSplitStackOptions` sets the Stack's options. Path helpers and `openAction` in `split-paths.ts`; tests in `split-view.test.tsx` (through the router) and `split-paths.test.ts` |
| `useSheetPlacement`, `noteTouch`, `noteAnchor` | `popover.ts` | iPad popovers: a sheet the app draws opens as a 340 pt card by the control just tapped (the root notes touches, `GlassButton` its frame), else a form sheet's width; `null`s on a phone. A sheet with a text field passes `{ popover: false }` (`ChoiceSheet` and `PageSheet` take `popover={false}`) |
| `readableContent`, `formContent` | `readable-column.ts` | Add to a scroll view's `contentContainerStyle`: centred at `size.readable` (or `size.form`) on a wide window, unchanged on a phone |
| `PreviewInsets` | `preview-insets.tsx` | Web preview only: a device's status bar, home indicator and bar-button margins, and the tabs' content below the web tab bar, so screenshots match the iPhone and iPad (SYSTEM_DESIGN.md §3). Does nothing on iOS and Android |
| `useTabletRotation` | `tablet-rotation.ts` | Upright for a phone-sized window, every way for a tablet-sized one (shorter side 600 pt), decided again when the window changes |

## Icons

One family everywhere: **Lucide** (`lucide-react-native`), the set Ensemble Hub and the Node website draw with (`lucide-react`), so one concept has one glyph on the web, the iPhone and Android. Screens use `<Icon name=…>`; `src/components/icon.tsx` imports each Lucide icon from its own module (never the index, which would bundle them all) and draws it with a 1.8 stroke (Hub's). The map's `sf` and `md` names are only for chrome the OS draws: native menus (`symbolName`) and the tab bar.

| Context | Size |
| --- | --- |
| Inline with 12–13 pt text (steps, labels, chips) | 15 |
| Icon buttons, rows, menu items | 20 |
| Composer attach and send | 20 |
| Stop square (filled) | 13 |
| Glass header buttons | 22 |
| Empty and error states | 28 |

Idle icons are `mu` (the `Icon` default), active ones `tx`. Green and red only on state marks (a copied tick, a failed step), and as soft accents (Today, Settings rows: "Soft accents" below). Icons are never gold or amber; the needs-you dot is a dot, not an icon. Only Stop and a favourite's star are filled.

Brand marks are not icons: a node is its face (`NodeFace`), Ensemble's own agent work and the assistant are Ensemble's knot (`Icon name="ensemble"` where a row takes an icon name, else `AgentGlyph engine="ensemble"`), a model or coding agent is its vendor's logo (`AgentGlyph`, `modelEngine` for a chat model). No sparkles, robots, brains, wands or lightning. The concept-to-icon table is DESIGN_SPEC §3.2 (ensemblework/ensemble-node `private/ui-overhaul`); the ones the app uses most: Send `send` (ArrowUp), Stop `stop` (Square, filled), Attach `add` (Plus), attached file `paperclip`, ask `ask` (ShieldCheck), error `error` (CircleAlert), warning `alert` (TriangleAlert), Retry `retry` (RefreshCw), a reply's steps `steps` (ListTree), a tool `wrench`, a command `terminal` (SquareTerminal), a computer `computer` (Monitor), file edited / created / deleted `fileEdited` / `fileCreated` / `fileDeleted`, open elsewhere `openExternal` (ArrowUpRight), thinking level `thinking` (Gauge), Routines `routine` (Repeat), Unpin `unpin` (PinOff), Nodes `network`. Thinking in a trace is a 6 pt muted dot, not an icon.

### Haptics

Subtle haptics come from `haptics` in `src/utils/haptics.ts`, and the shared pieces already fire them, so a screen that uses them gets them for free: `GlassButton`, `ListRow` (row and action), `LinkList`, `Chip`, `SegmentedControl` (only when the choice changes), `Composer` (+, send, stop), `GlanceCard`, `BoardCard`, `HeaderCapsule`, `FileChip`, `LinkChip`, `ImageStack`, `AllowCard`, `SectionHeader`'s link, `EmptyState` and `ErrorState` actions, `AccountButton`, the settings switch and rows, a tab press (`src/app/(tabs)/_layout.tsx`) and a finished pull to refresh (`usePullRefresh`). A screen adds `haptics.success()`, `warning()` or `error()` for the result of an action that matters (answered, applied, pinned; refused; failed), and never fires twice for one press.

The development gallery (`src/app/dev/gallery.tsx`, hidden in a release build) shows each of these.

The **context menu** is used directly in each screen, not a wrapper here. Node chats draws the mockup's message menu on every platform (`src/screens/node-chats/message-menu.tsx`, over a blur on the iPhone). A `Host` or `RNHostView` with `matchContents` gets its height from SwiftUI a few frames after layout, so never put one around a row of a virtualised list (FlashList, FlatList), whose rows are placed by their measured heights: use a drawn menu there. A fixed-size trigger (a 44 pt ••• button) or a row in a plain `ScrollView` is fine. The segmented control is custom: `@expo/ui`'s system control does not match the glass sizes in the mockups.

**Node settings** (`src/screens/node-profiles/`) show the same rows as Ensemble Node on the web, in the same order, with the same labels, icons and values: a node's Profile, Instructions, Model, Thinking, Permissions, Routines, Captures, Memory, Pinned messages, then Pause or Resume, Export chat and Delete node; a crew's Name, Members, Group answers, Routines, Pinned messages, then Export chat and Delete crew. Rows are `ProfileRow` in `RowGroup`s (a line icon, or a model's vendor mark, at 20 pt in muted grey; the value in muted grey; a chevron only when the row opens a page); the pages they open use `ProfilePage`, sentence-case `GroupTitle`s (no uppercase labels in Node), `ChoiceRow` for a choice with a line on what it does, and `GroupNote` under a group. A setting saves as it changes and goes back with the reason if refused; nothing waits on a Save button except the forms in sheets.

Put a component in `src/components/` only when two screens use it. A piece used by one screen lives next to that screen in `src/screens/<area>/`.

## Product rules (from design/README.md, locked)

1. **No editing of code files or agent artifacts** on the phone. Markdown, source, patches and agent output are view-only. **Pages and Boards may be edited.**
2. **PDFs, Office files, images and other documents are never opened inside the app.** They use the native menu (Quick Look, Open in Files, Save to Files, Share), in Node chats and in Files alike. The one exception is annotation on a tablet: Annotate, first in a PDF's, a PowerPoint deck's or a picture's menu there, opens it with pen ink on it (no design file: the pages are paper on the dark screen, the tool row is the page ink's). Only code and Markdown / text get the in-app view-only sheet. An image written inside Markdown (an agent's reply, a page, a chat message) is part of that text: it shows inline and opens full screen to look at, where Share hands it to the system.
3. **The terminal** in an Agents thread appears only when Settings → AI → "Show terminal in threads" is on (off by default).
4. **Board cards show exactly one tag.**
5. **Node has no generic new-chat / node-picker home.** Tap a row to chat; **+** opens Create.
6. **Create offers Node and Crew only.** Room is out of v1.
7. A thread shows what a turn changed, view only (the owner asked for everything in the chat, with no Changes review): reviewing, accepting and committing changes happen on the computer or the web.
8. **Metrics** shows each connected agent's limits, usage, reset times and one or two small charts, not the full web Metrics page.
9. **Files** is in v1, under More.
10. **No emoji in the app's own UI.** Page icons, pinned tiles, list rows, headings and empty states use a monochrome line icon from `Icon`, or no icon, as the mockups now show. That includes emoji icons the API sends (a page icon, a pinned card). Emoji typed in a Node chat message, and message reactions, still render: that is the person's content, not the app's chrome.

Colour rules: orange is only for send and stop in Agents; a Node chat's colour is its chat tint; amber is only for "Needs you".

### Soft accents

The app's soft accents are `tones` in `src/theme/tones.ts`: blue, purple, green and red, each a colour for a small icon, dot or label and its wash for the well or pill behind it, plus a grey. Never amber or orange.

- **Settings rows** (`SettingRow`, `src/screens/settings/rows.tsx`: Settings, its pages, the account sheet and Sign out): each icon sits in a 28 pt tinted well, as in iPad and Android settings, coloured by the row's `accent` (grey without one, red for a destructive row); a brand mark gets the same column without a well, and hairlines start at the label.

Today is a glance, so each part carries a small, soft mark of colour (`src/screens/today/tones.ts`, the app's tones with a quieter grey): a line icon before each section label, icons in tinted wells (`blueSoft`, `purpleSoft`, `greenTint`, `redSoft`), a dot on each glance chip, and tags on Focus rows. Blue, purple, green and red only, never amber or orange (the Needs you banner keeps its amber dot on an `amberGlow` wash). Colour never stands alone: every mark sits beside words that say the same thing.

- **Morning brief** (`brief.tsx`, `brief-model.ts`): the brief routine's Markdown, set as a lead (the next action, with a faint blue edge, brighter text) and short sections. A heading, or a line that is only bold words, starts a section; its title gets an icon and colour from its words (focus blue, meetings purple, waiting or blocked red, deadlines green, others in turn), and its bullets take that colour. Bold words are brighter, inline code sits on a chip, links are blue and open in the in-app browser. A first heading that only names the brief is dropped. A long brief shows its first seven blocks, then Show full brief.
- **Focus now** (`focus.tsx`, `focus-model.ts`): each row's place in a ring (red when overdue, blue when due today), the title, and its due day and priority as tags (overdue red, due today blue, high purple, others grey).
- **Your week**: the bars are green (today solid, earlier days soft), with the streak as a green tag.

### Pages' kinds

The Pages tab tells its four kinds apart by a soft colour each (`src/screens/pages/kinds.tsx`): pages blue (`blueSoft`), boards purple (`purpleSoft`), projects green (`greenTint`), whiteboards teal (`teal`, `tealSoft`). The colour marks the kind's tile (an icon in a tinted circle, the count, the name; the chosen tile takes the wash and a faint edge in its colour, `blueEdge` and its siblings), the New button under the tiles, board and project icons in the lists, and the row open beside the list. Page icons stay grey, so a long tree stays calm. Never amber or orange.
### More's accents

More uses Today's soft colours (`src/screens/today/tones.ts`), so the two tabs feel like one app. Each row's icon sits in a tinted well (Runs and Files blue, Routines and Weekly recap purple, Metrics and Whiteboards green), three glance tiles sit under the title (a soft dot each; Running gets a blue wash while something runs), and the Runs row ends in one small tag for what needs a look first: amber for waiting on you (amber stays "Needs you" only), red for stopped today, blue for running. Routine cards get a purple routine mark and a dot before the last run line.

Sections fold (`fold-section.tsx`): the label row is the button (44 pt at least), with the section's line icon in its colour, the title, a count on the right and a chevron that turns as it opens. A folded section shows a one-line summary under its label, and the body fades in and out (no motion with Reduce Motion). More's sections and Files' groups stay as they were left on this device (`fold-store.ts`); Runs' days fold for the visit only. A search always shows every match.

## Copy

- Short, plain sentences; British spelling, as in the design docs ("colour", "favourites").
- No em dashes or `--` in text the user sees (Ensemble's rule).
- Use the words on the mockups ("Needs you", "Waiting on you", "Hand off to an agent").

## Accessibility

- Every icon-only control has an `accessibilityLabel`.
- Text scales with Dynamic Type; layouts must survive the largest sizes (wrap, don't clip).
- Touch targets are at least 44 × 44 pt.
- Don't rely on colour alone: Needs you rows also say what is needed.
