# System design

This is the system design for the Ensemble phone app: one app that holds both **Ensemble** (Today, Agents, Needs me, Pages & Boards, More) and **Ensemble Node** (chats with nodes and crews). It is iPhone first, with iPad, Android phones and tablets built from the same code (§3, "iPad and tablets").

It is for the owner and friends, installed by hand. It is not going to the App Store or Google Play, and there is no update pipeline. See [RUNNING_ON_DEVICES.md](RUNNING_ON_DEVICES.md).

Related: [TECH_STACK.md](TECH_STACK.md) (why each library), [PLAN.md](PLAN.md) (milestones), [SCREENS.md](SCREENS.md) (every screen, its design and its API), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

## 1. The big picture

The phone is a thin client of the backend that already exists. There is **no new server**. Ensemble and Ensemble Node share one API (the hub API) on the owner's home server. The phone talks to that API, exactly as the two websites do.

```mermaid
flowchart LR
  subgraph Phone["Phone app (Expo / React Native)"]
    UI[Screens] --> Q[TanStack Query cache]
    Q --> C[API client: fetch + bearer key]
    L[Live events: SSE] --> Q
    K[(Keychain / Keystore: key)]
  end

  subgraph Home["Home server"]
    T[Cloudflare Tunnel] --> API["hub API (Fastify + Prisma)<br/>api.ensemblework.com<br/>/api/* and /api/node/*"]
    API --> PG[(Postgres 16)]
    API --> R[(Redis)]
    API --> RT["agent runtime<br/>(model providers)"]
  end

  subgraph PC["Paired computer"]
    CLI["Ensemble CLI (runner)"] --> AG["Claude Code · Codex ·<br/>Cursor · Copilot"]
  end

  C -- HTTPS JSON --> T
  L -- HTTPS text/event-stream --> T
  CLI <-- relay --> API

  W1["app.ensemblework.com<br/>(web, Vercel)"] --> T
  W2["node.ensemblework.com<br/>(web, Vercel)"] --> T
```

What runs where:

| Piece | Where | Repo |
| --- | --- | --- |
| Phone app | iPhone / Android | this repo, `ensemblework/ensemble-app` |
| Hub API (Ensemble **and** Node routes) | home server, systemd unit, port 14000, behind a Cloudflare Tunnel | `ensemblework/ensemble`, `apps/hub-api` |
| Postgres, Redis, `cloudflared` | home server, Docker | `ensemblework/ensemble`, `infra/deploy/home` |
| Agent runtime (model calls for the assistant and nodes) | home server, port 15055 | `ensemblework/ensemble`, `apps/agent-runtime` |
| Coding agents | the user's paired computer, run by the Ensemble CLI | `ensemblework/ensemble`, `apps/cli` |
| Web apps | Vercel | `apps/hub-web` (Ensemble), `ensemblework/ensemble-node` (Node) |

Design rules that follow from this:

1. **No backend in this repo.** Any server change (new endpoint, new token scope, push) is a pull request to `ensemblework/ensemble` (`apps/hub-api`). The list of changes the phone needs is in [section 13](#13-server-changes-the-phone-needs).
2. **Same rules as the web.** The phone reads the same endpoints and obeys the same server rules (save conflicts, verified email to post, spaces). It never invents data the server doesn't have.
3. **Expo Go first.** Everything in the first version runs inside the Expo Go app, because the owner has no paid Apple Developer account. A feature that needs custom native code waits for a development build (see [section 12](#12-what-needs-a-development-build)).

## 2. Inside the app

```mermaid
flowchart TB
  R["src/app — routes only (Expo Router)"] --> S["src/screens — screen bodies"]
  S --> CMP["src/components — shared UI built on src/theme tokens"]
  S --> H["src/api/hub · src/api/node — query hooks + fetchers"]
  H --> CL["src/api/client.ts — apiFetch (bearer key, errors, zod)"]
  H --> M["src/mocks — design fixtures (mock mode)"]
  LE["src/api/live-events.ts + events/* — SSE → invalidate queries"] --> QC["src/api/query-client.ts"]
  H --> QC
  CL --> A["src/auth/auth-store.ts — key in SecureStore"]
```

- **Routes** (`src/app`) are thin: read URL params, render a screen.
- **Screens** (`src/screens/<area>`) own layout and call hooks.
- **Hooks** (`src/api/...`) are the only place that knows endpoints. Each module has a zod schema of the fields the app reads, a fetch function, a query-key factory and hooks. `src/api/hub/decisions.ts` is the reference.
- **Mock mode** (`EXPO_PUBLIC_USE_MOCKS=1`) makes every hook return the fixtures in `src/mocks`, so screens can be shown with no account and no server. It is off otherwise: a signed-in session reads the real API. Where an action changes what other screens count, a small in-memory store stands in for the server: Needs me (`src/api/hub/decisions-mock.ts`, which the mock `GET /api/shell` counts from, so the Agents badge and Today's banner drop with an answer), Today's pins (`mockTodayStore`), Node approval cards (`src/api/node/approvals-mock.ts`) and Node create (`src/api/node/nodes-mock.ts`).
- **Server state** lives in TanStack Query. **Client state** (drafts, UI toggles) lives in small Zustand stores or component state. There is no global Redux-style store.

## 3. Navigation

Five native tabs, each with its own stack, plus screens that open over the tabs from the root Stack (`src/app/_layout.tsx`). This follows `design/README.md` ("Tab structure and navigation").

```mermaid
flowchart LR
  Root["Root Stack (sign-in gate)"] --> Tabs
  Root --> ST["settings (push) → appearance · notifications · agents (push)"]
  Root --> NM["needs-me (push) → needs-me/[id] (push)"]
  Root --> PC["pair-computer (push)"]
  Root --> AC["account (sheet)"] --> SO["sign-out (sheet)"]
  Root --> FV["file/[id] (sheet, view only)"]
  Root --> NT["new-thread (page sheet)"]
  Root --> AS["assign (page sheet, ?taskId)"]
  Root --> CR["create (modal): Node / Crew"]
  Tabs --> Today --> |banner, bell| NM
  Tabs --> Agents --> Thread["agents/[threadId]"]
  Tabs --> Node --> Chat["node/[roomId]"] --> Profiles["node-profile · crew/[roomId]/…"]
  Tabs --> Pages --> Page["pages/[pageId]"] & Board["pages/board/[boardId]"] & Folder["pages/folder/[pageId]"] & Project["pages/project/[projectId]"]
  Tabs --> More --> Runs & Routines & Metrics & Recap & Files
```

### How screens open (the rules)

The app moves like iPhone Settings. Every screen follows one of these, and no screen is left without a way out.

| What it is | How it opens | The way out | Examples |
| --- | --- | --- | --- |
| **Drill-in**: going deeper into something (a row, a banner, Settings) | Slides in from the side (`presentation: 'card'`, the default push) | The native back button (chevron only, a glass circle on iOS 26) and the edge swipe | Settings and its pages, Needs me and a request, Pair a computer, a thread, a chat, a page, a profile, Runs, Files |
| **Quick sheet**: a short look, a short form or a choice over the current screen | Comes up from the bottom (`formSheet`), grabber shown; as tall as its content (`sheetAllowedDetents: 'fitToContents'`) when it is short, a fixed height when it holds a form or a long document | A **Close** (x) or **Cancel** button in the sheet, as well as the grabber and a swipe down | Account sheet, Sign out (content height); the view-only file sheet, the profile edit sheets (fixed height) |
| **Full sheet**: a longer form, or a review, over the current screen | A page sheet (`presentation: 'modal'`) | **Close** (x) at the top, as well as a swipe down | New thread (as a form sheet it drew empty on the iPhone), Assign to an agent (its two steps change in place; Back returns to the profiles), the trace sheet over a thread or chat (`TraceSheet`, a page-sheet `Modal`) |
| **Create**: several steps that end in something new | A modal (`presentation: 'modal'`) | **Close** or **Cancel** at the top; done ends it | Create (Node, Crew) |
| **Action menu**: pick one of a few actions | The native action sheet (`showActionSheet`) or a context menu | **Cancel** (the system adds it) | Move a board card, file actions |

- **Chevrons mean a push.** A row with a chevron slides a screen in. A row that opens the web shows the open-outside mark instead (`SettingRow external`); a choice in a list shows a tick (`SettingRow selected`); a row that only shows a value shows neither. Nothing that looks tappable does nothing.
- **Drill-ins use the native back button.** Don't draw a custom back `GlassButton` in `headerLeft`: the native one comes with the edge swipe. A drill-in that opens over the tabs is a direct child of the root Stack (no nested `_layout.tsx`), so its first screen has the native back button too; `pushOptions` in `src/components/tab-stack-options.ts` sets its header.
- **A sheet never leads to a drill-in inside it.** From the account sheet, Settings, Notifications and Pair a computer close the sheet and then push (`openFromSheet` in `src/screens/account/index.tsx`). A sheet may open a second sheet over it (Sign out over the account sheet).
- **The avatar is only on a tab's own screen.** Every tab's Stack uses `tabStackScreenOptions` (`src/components/tab-stack-options.ts`): its `index` screen gets the person's avatar (`AccountButton`) at the top left, and every deeper screen gets the native back button and no avatar. A screen never puts `AccountButton` in its own `headerLeft`.
- **No screen shows a route name.** Every Stack starts from `stackDefaults` (`title: ''`, `headerTitle: ''`): a screen sets its own title or header capsule, and while a capsule is loading the header stays empty instead of falling back to the file name ("[pageId]").
- **Header visibility is set in the layout, never from the screen.** `headerShown` goes in the `Stack.Screen` options of the `_layout.tsx` (`pushOptions`, `sheetOptions`); a screen may set its title, `headerLeft`/`headerRight` and toolbar items, but never toggles the header. Changing it from inside a modal remounts the screen and loses its state.
- **Deep links and reloads still have a way back.** The root stack anchors on `index` (which redirects to Today), so a screen opened by a link has something under it; close and back buttons fall back to Today (`src/utils/go-back.ts`) if nothing is.

### Tabs and links between areas

- **Needs me is not a tab.** It opens from the Agents badge / Needs you group, Today's banner and bell, and a Node chat.
- **What a node asks opens its chat in the app.** From Needs me, Open chat on a node's request or card goes to `/node/[roomId]` with `focus` set to the card (`openNodeChat` in `src/screens/needs-me/open-chat.ts`, `router.dismissTo` with the anchor), never to the website. Only a card that needs the web (a secret, a sign-in, an administrator password, captures) opens Ensemble Node on the web, from the chat, and says why.
- **Settings opens only from the account sheet** (the person's own avatar on Today, Agents, Node, Pages and More: their Ensemble picture, or their initials, `AccountButton`).
- **Node has no new-chat page.** Tapping a row opens that chat; **+** opens Create (Node or Crew; no Room in v1).
- Deep links use the `ensemble://` scheme. Ensemble already names records as `ensemble://task/<id>`; the app can route those later.

The tab bar is Expo Router's **native tabs**: on iOS 26 the system draws the floating liquid-glass bar the designs show, with the amber badge on Agents. Android gets a Material bottom bar. The Agents tab icon is Ensemble's own mark (a template image the bar tints, `scripts/export-agents-tab-icon.mjs`); the Node tab is the coral spark face. As in the designs, only each tab's own screen and the board show the bar (and the Pages tab's folders and projects, lists like it); a thread, a chat, a page, Runs, Routines, Metrics, Recap, Files, a profile and Search hide it (`src/app/(tabs)/_layout.tsx`), and a drill-in over the tabs covers it. Each tab's stack anchors on its own screen (`unstable_settings.anchor`), and a link from another area passes `withAnchor: true`, so back from a screen opened from elsewhere (Today's Runs, Needs me's Open thread) reaches that tab's root. From a screen over the tabs (Needs me), a link into a tab uses `router.dismissTo`, which goes back to the tabs first; `navigate` would push a second copy of the tabs over it. Something floating above the tab bar on a tab's root screen (the Agents composer) uses `useAboveTabBar` (`src/components/tab-bar-inset.ts`): on iOS a native tab's bottom safe area already covers the tab bar, on Android the tab's content already ends above it. Headers are native stack headers: on iOS 26 their bar buttons are the 44 pt glass circles from the mockups. Chat and thread titles use a custom header capsule component as the header title. On iOS the header is see-through and content scrolls under it (iOS insets scroll views by itself); on Android and in the web preview it is opaque and screens start below it, because neither has an automatic scroll-view inset (`tabStackOptions`). Content that pads itself below the header uses `useHeaderOverlap` (`src/components/header-overlap.ts`), which is 0 off iOS. Android shows modals and React Native `Modal` page sheets full screen, edge to edge: the root layout pads the modals (Create, New thread, Assign) by the status bar on Android, and each `Modal` page sheet pads its own top.

### iPad and tablets

One app and one code path for iPhone, iPad and Android tablets: the layout changes only with the **window's width** (`src/components/adaptive.ts`), never by device, so an iPad in Slide Over, on the narrow side of Split View or in a small Stage Manager window gets exactly the phone layout, and turning or resizing changes the layout live.

| Window width | Layout | Where |
| --- | --- | --- |
| Under 700 pt (every iPhone, Slide Over, Split View's narrow side) | The phone layout, as above | Everything |
| 700 pt and up (`breakpoints.split`: iPad mini in portrait and every bigger iPad window) | **List and detail** (Mail and Notes style) in Agents, Node, Pages and More: the list with the empty detail beside it; once something is open, the detail takes the whole width and the sidebar button brings the list back over it. Every other screen keeps a **readable width** (`size.readable`, 720 pt); menus open as popovers | `SplitView`, `readableContent`, `useSheetPlacement` |
| 1000 pt and up (`breakpoints.wide`: landscape, a 13 inch iPad in portrait) | The list stays **beside** the open detail (until the sidebar button hides it) and grows (`size.sidebarWide`, 360 pt, else 320); Today shows **two columns** | `useAdaptive().wide` |

**List beside its detail** (`src/components/split-view.tsx`). Agents, Node, Pages and More wrap their Stack in `SplitView`. At split width the tab's list is drawn in a column on the left, outside the Stack, and the Stack fills the rest:

- The Stack never moves in the tree, so resizing keeps what is open; the list column simply appears or goes. Narrower, the tab's own screen shows the list again and the open detail sits on it with a back button, as on a phone.
- How the list shows (`listMode`): with nothing open it is always docked beside the empty detail. Wide (from 1000 pt) it stays docked beside an open detail until the sidebar button hides it. Below that (iPad portrait) the detail takes the whole width as soon as it opens, as in Mail and Notes; the sidebar button lays the list over the detail, and a row, a tap beside it, Android's Back or VoiceOver's escape gesture puts it away. Over the detail the list is a modal for VoiceOver, which starts at its top. At split width the list stays mounted whichever way it shows (put away, it waits off screen, hidden from VoiceOver), so its scroll place, filters and search survive, and it is always the Stack's first sibling, so it never remounts. Screens that float over the list (Node's Search, `overlays`) don't count as an open detail.
- The tab's own screen (`index`) is the empty detail (`SplitPlaceholder`: "No chat open", "No thread open", "Nothing open"), with no bar. Its route file picks the placeholder or the list with `useAdaptive().split`.
- A row opens its detail **beside** the list through `useOpenDetail()` (Pages: `useDetailNav()`, and `useStructureActions` for what is made or opened from a menu): a push when nothing is open, a replace when a detail is open, and back to the tab's own screen first when a deeper screen (a profile over a chat) is open (`openAction`, decided from the navigation state at the tap, so two quick taps open one detail). On a phone the same call is a plain push.
- **Links from outside the list** (Today's board, task, Runs and Recap; New thread; Assign; Needs me's Open chat and Open thread; a new node or crew; a page or task card in a reply) go through `openInTab(href, phone)`. At split width it takes the tab's Stack back to its own screen first (through the Stack's own navigation, which the tab's `index` registers with `useTabStackHandle`, since `router.dismissTo` pops only the Stack in front), then runs `phone`, the caller's phone way (a push with the tab's own screen under it, or `dismissTo` from over the tabs). Node's Search does the same with a hit, so the chat it finds replaces the open one (on a phone it still takes Search's place). So a detail never lands over another detail: the list marks the right row and the detail has no Back to an old one. `src/components/split-view.test.tsx` checks this through the router. **Every future way in** (`ensemble://` links through `+native-intent`, push notifications, Handoff) must go through `openInTab` too: a URL redirect can't take a Stack back, so it would stack a detail.
- Deleting what is open beside the list closes it: a page, board or project from the Pages column (or a page it sits inside, `openDetailGoes`), a thread from the Agents column. `closeOpenDetail` reads the tab's Stack when the delete goes through and never switches tabs.
- The Agents column has no "Ask an agent…" launcher: the open thread has its composer, and + opens New thread. The open row is marked (`useIsOpenBeside`, `useSidebarSelection`), and rows in the column have no chevron, as in iPad Settings: they open beside, they don't push.
- The first detail swaps in place without a slide, has no back button and no edge swipe, and gets the sidebar button (`SidebarToggle`, `sidebar.left`) in its top left, which hides or shows the list for that tab (a page or a board can take the whole width; in portrait it brings the list over the detail). Deeper screens push as usual with the native back button. `useSplitStackOptions(tab)` sets this in the tab's layout; the first detail is read from the tabs' navigation state there, never from inside the Stack while it renders, and only at split width (on a phone the options never change with the Stack).
- The list's own top bar (`TabRootHeader`): on a phone it is the native header (avatar on the left, the list's buttons on the right), as before; in the column it is drawn in the column, under the window's top safe area, because the native header belongs to the detail.
- Screens in the Stack size themselves by the pane, not the window: `usePaneWidth()`.
- Native split view (`expo-router/unstable-split-view`, `UISplitViewController`) is not used: it must be the root navigator (it cannot sit inside the tabs), it is iOS only, and it is unstable in this SDK.

**The tab bar.** At split width it stays on every screen of a tab (on iPadOS it floats at the top, over the list and its detail, as in Apple's iPad apps); the phone rule of hiding it on deeper screens applies only under 700 pt.

**Readable width.** Lists, settings, cards and text never run the full width of a 13 inch screen. A scroll view adds `readableContent` (or `formContent`, 540 pt, for sign-in) to its `contentContainerStyle`, so the content is centred while the scroll view, its indicator and its swipe still span the screen; a FlashList pads its content with `readableInset(width, phonePadding)`. Chats and threads keep their messages and composer in the same column; the page editor's text, title and properties too. **Popovers.** On iPad a menu or a choice opens next to the control that asked for it, as Apple's popovers do, not at the bottom of the screen. The app's root notes every touch and `GlassButton` notes its own frame (`src/components/popover.ts`), so `MenuSheet`, `ChoiceSheet`, `PickerSheet`, `PageSheet` and Node's action sheet open as a 340 pt card under the control (above it when there is more room there), with a soft shadow, a clear backdrop and no Cancel: a tap outside closes them. The control is read once, when the sheet opens; turning the iPad or resizing it only keeps the popover inside the window. A button's measured frame counts only when it holds the point touched. A sheet with a text field (the name prompt, the model picker's search) passes `popover: false` and stays the centred card, which keeps above the keyboard. Opened with no tap just before, they keep an iPad form sheet's width, centred, at the bottom; so do the rename card and Node's Search (`useSheetCard`). On an iPad, Node's action sheet is this drawn card rather than iOS's action sheet: an iOS action sheet anchored to a touched view could crash if React Native drew that view without a native view of its own. The other iOS action sheet (Files' Sort) shows as iPadOS's centred popover. Native form and page sheets are sized by iPadOS.

**Room for drawing.** On iPad nothing sits where a writing hand rests: the page's Insert a block and Assign to an agent buttons move from the bottom right corner into the top bar at split width, the whiteboard hides Excalidraw's help button from that corner, and the list column is on the left. The sidebar button gives a page or a whiteboard the whole width. Apple Pencil writes on pages ("Pen ink on a page", below).

**The whiteboard** (Pages & Boards → Whiteboards, `src/screens/pages/whiteboard-screen.tsx`; only in a space with the `drawings` module, a preview module the web gates the same way, read from `GET /api/shell`'s `modules`) is Excalidraw 0.18.1, the web's own, in a DOM component (`src/dom/whiteboard/whiteboard-canvas.tsx`). Its fonts come from the app (`public/excalidraw-assets`, which Expo copies into the app and Metro serves in development), never from the network. Up to five people draw on a board at once: while the board's screen is in front (focused, and the app not in the background) it watches the board (`POST /api/whiteboards/:id/watch`, asking to edit from the first request, renewed every 15 s and at once on `whiteboard.live`; `src/api/hub/whiteboard-watch.ts`, in order through `presence.ts`'s `orderedSender`). Going away (another tab, a record opened from a link, the background) its last change is sent first and the place given back after; two screens of one board in one launch leave only when the last closes. With every place taken the board is read only with a line saying so and no Archive, while what was drawn waits in the outbox until a place is free (a refused save asks again, at most every 5 s). Native owns the board's ink, as the web's `DrawingSync` does (`src/api/hub/drawing-sync.ts`): it reads the board, keeps unsent changes in the outbox, sends them a quarter second later one request at a time, and catches up on `drawing.changed`. The canvas only shows what it is given and hands back what the person changed: copies from elsewhere replace the canvas's by id as given, except an element in the person's hands, and a refused edit of a stored element is put back as the server's copy (`src/dom/whiteboard/canvas-merge.ts`, the web's `canvas-types.ts`). In a pane 600 pt or wider (an iPad, also beside the list) it is the whole editor: Apple Pencil comes in as `pointerType: "pen"`, and the first pen stroke switches a board still on the selection tool to the pen (remembered on the device, so the next board opens with the pen and Excalidraw's pen mode, where a finger moves the board). Narrower (an iPhone, Slide Over) Excalidraw's own tools are hidden: the board opens to look at, and a native bar offers Look, Draw and Erase for a finger, with Undo and Redo (off in Look, where Excalidraw takes no undo). Excalidraw's menu holds only the shared background colour, as the web's does (none when read only), and Library is hidden. A link on the board, or in Excalidraw's dialogs, opens natively as it was written (`board-links.ts`: a whiteboard in the app, an Ensemble record where record links go, another Ensemble path on the web, `mailto:` in Mail, other sites in the browser); the web view never navigates. Pictures already on a board show (fetched with the key, three at a time); placing new ones stays on the web for now, and one pasted here is taken off with a note. Before the board is left (`usePreventRemove`), archived, or the app goes to the background, the canvas hands over its last change and says so (`settle` and `onSettled`), so it is in the outbox before anything else; it also hands over at once after Undo and Redo. The board's screen goes back only from the screen's edge on iPad and never by a swipe on a phone (a stroke can start at the edge).

**Live collaboration on the whiteboard** is the web's (`components/whiteboard/live.ts`), in `src/api/hub/whiteboard-live.ts`. The hub stream names this screen with the watch's client id (`{ client: PRESENCE_CLIENT }` in the ticket body), so the board's own frames reach it: `drawing.watchers` (who is on the board, drawing or watching, with the colour the board gave each person, and how many screens), `drawing.pointer` and `drawing.live` (a stroke in progress, a few points at a time). The watch answer and `drawing.watchers` keep `BoardWatch`'s people and screens; a place given or taken there counts at once. Other people's cursors (name and colour, the name in white or near black, whichever reads better) and strokes in progress are drawn on a layer over the canvas (`LiveLayer` in the DOM component), never added to the scene or saved. They go over to the canvas only once it is ready (its handle does not exist before, and calling it would throw), at most every 40 ms, and only what changed (`src/screens/pages/live-push.ts`): a stroke whole the first time, then its new points, and the keys of strokes gone; a web view reloaded by iOS gets everything again. The strokes sit in the scene's scroll and zoom, drawn with Excalidraw's own freehand outline (`src/dom/whiteboard/live-ink.ts`, `perfect-freehand` 1.2.0 with Excalidraw's settings, checked against the web's outline in tests), so a stroke looks the same before and after it lands; each leaves when its finished element arrives through the sync, or when its sender goes quiet (3 s; 6 s once finished), and a cursor that has not moved for a minute goes (a reloaded screen leaves one behind). A frame that does not follow on from what is here is dropped, and a stroke grows here to at most 4,000 points. A read-only screen (every place taken, an archived board) still sees everyone. This screen's own pointer and stroke go out only while it holds a place and another screen is on the board (`screens` above 1): the pointer at most every 80 ms (the latest position), the stroke about ten times a second from its first point, 600 points a frame at most and 4,000 a stroke (then only its end), one of each on its way at a time and given up after 5 s (`POST /api/whiteboards/:id/pointer`, `…/live`, each with the client id). The canvas reports them only then, twice as often, the stroke as the points since its last report, and not a finger moving the board in Look on a phone. A refused frame (409: the watch lapsed or the place went) asks for a place again, at most every 5 s; a 401 stops this screen's frames. VoiceOver hears when every place is taken and when one frees, and the header's title says who else is drawing ("Eda Stone is drawing"). Going away stops the frames at once and forgets what others were doing. A key acts only in its account's own spaces, so the phone cannot join boards in spaces shared with the person.

**The board** shows whole columns side by side (`boardColumnWidth`: as many 280 pt or wider columns as fit, sharing the pane exactly), all at full strength, and stops at its last column. Each has its own header (name and count) and the page dots go; the chips above mark every column in view. A card can be picked up in any column in view (not on a column's header) and dropped in any of them (`heldColumn`); resting at an edge turns the board by a column. With room for only one, it keeps the phone's 325 pt column with the next one peeking.

**Insets on the iPad.** Nothing in the iPad layout assumes a fixed top or bottom: screens take the system's insets (the native header and `contentInsetAdjustmentBehavior`, `useHeaderOverlap`, `useSafeAreaInsets`). On iOS, Expo Router gives each tab its own `SafeAreaProvider`, measured inside the tab, so the list column's own top bar (`TabRootHeader`) sits under whatever iPadOS reserves at the top of a tab: the 24 pt status bar and the floating tab bar's row. The home indicator (20 pt) pads the bottom of lists and composers.

**The web preview at iPad sizes.** The browser has no safe areas and no automatic scroll-view inset, and Expo Router's web tab bar floats 24 pt from the top over the header. So screenshots show what a device shows, the web preview draws the header opaque (as on Android) and takes a device's insets (`PreviewInsets`, `src/components/preview-insets.tsx`, web only): an iPad's status bar and home indicator from split width, an iPhone's below it, the content of each tab starting below the web tab bar, and 16 pt side insets for the margin iOS gives bar buttons. The iPhone and iPad builds never run this code.

**Rotation and multitasking.** `ios.supportsTablet` is on and `ios.requireFullScreen` must stay unset (false): with it, Expo writes all four `UISupportedInterfaceOrientations~ipad` and the app supports Split View and Stage Manager, which iPad multitasking needs. Expo Go is such an app too. While an app supports multitasking, iPadOS treats its orientation as a preference and ignores locks: an iPad turns every way, in Expo Go and in a native build, and the layout follows its window. `useTabletRotation` (`src/components/tablet-rotation.ts`, `expo-screen-orientation`) decides from the window, again whenever it changes: a shorter side of 600 pt or more may turn (`DEFAULT`), else upright (`PORTRAIT_UP`). That is what keeps phones upright, lets an Android tablet turn (its manifest says portrait), and turns a foldable back into an upright phone when it folds. Phones also stay in portrait through `orientation` in `app.json`.

**Pen ink on a page** (a page or a task's page, only in a space with the `drawings` module; build doc D2 in ensemblework/ensemble) is the web's own ink layer, hosted around the page editor's text as the web hosts it. The layer is not written here: `scripts/sync-ink.mjs` copies it from one commit of ensemblework/ensemble into `src/vendor/` (the ink layer and its stylesheet from `apps/hub-web/components/ink`, the web's undo claim, `packages/drawing/src`, and the page host's `anchors.ts`, `layout-pass.ts` and `ink-undo.ts`), changing only import specifiers (the web's block-id rules point at the app's `block-ids.ts`, kept in step with them), and records the commit and each file's hash in `src/vendor/SOURCE.json`. `pnpm check` runs `node scripts/sync-ink.mjs --check`: a vendored file edited here fails it, so a fix goes to the web first and comes back with a sync (`pnpm ink:sync <ensemble checkout>`; `--check --from <checkout>` also proves the copies match the commit). Lint and the tests leave `src/vendor` alone; it is typechecked with the app. The split is the whiteboard's: native keeps the page's ink (`DrawingSync`, now for any target: `{ kind: 'page' | 'task', id }` reaches `/api/drawings/:kind/:id`, the outbox key is the web's `canvasKey`, `page:<id>:0`, and a `drawing.changed` notice is matched by its document, or by the page it names before this phone has read one), and the editor's web view draws it (`src/dom/page-editor/page-ink.tsx`, a port of the web's `page-ink-layer.tsx`): marks on typed words anchor to the words and follow them through edits, splits and joins, other ink anchors to the block beside it and scales with the column, writing below the last block grows a writing space, ink whose block is gone is listed as lost (Show puts it back near where it was, Delete removes it), and ⌘Z from a keyboard after a stroke takes the stroke back. Native sends the editor the page's ink whole once its web view says it is ready (`onReady`: its handle exists only then) and again after a reload, then only what changed (`inkApply`, `inkDrop`); the editor hands back each change (`onInk`), the tool state (`onInkState`), and whether a stroke is in progress (`onInkBusy`). A pen writes with no mode switch; the header's Draw (`draw`) lets a finger draw too, and Done or Escape ends it. The tool row is native (the page's web view does not scroll, so a row inside it would scroll away; `page-ink-tools.tsx`): pen, highlighter, eraser and lasso, the colour and width of the pen or highlighter in hand (the web's palette, shown as the dark page draws it; with strokes selected they restyle those), Undo and Redo, and Done while Draw is on, every target 44 pt. It shows once a pen has touched the page or Draw is on and takes no room: on an iPad in the header's middle, on a phone at the bottom. Once it shows, the text gets room below it to write in (40% of the screen). The ink's colours follow the dark page (`data-theme="dark"`, as the web's dark theme). With drawings off the editor gets no `ink` prop: no sync, no read, no listener and no layout change, and a page without a pen looks as it did. **Before the device check** (milestone 0, the Pencil probe at `/dev/pencil-probe`) these are defaults, and the probe must confirm them: (1) Apple Pencil reaches the editor's web view as `pointerType: "pen"` with varying pressure (the layer decides pen from finger by that alone); (2) a pen drag over the text (and a finger's, while Draw is on) does not scroll the native page: native holds the page still while the editor says a stroke is in progress (`scrollEnabled` off while `onInkBusy`), which starts a moment after the pen touches down, so the probe must show the page does not move under the first points, else the editor's web view scrolls itself (the probe's second layout); (3) Scribble does not turn writing over the text into typed text while the layer blocks the stylus's touches; (4) a finger still scrolls the page and selects text while a pen is in use; (5) a pen tap on a link, a mention or a checkbox acts as a tap; (6) the palm resting on the screen never draws or scrolls.

## 4. Authentication

### What the server has today

From `apps/hub-api/src/lib/auth.ts`, `routes/auth.ts`, `routes/cli-auth.ts` and `node/routes.ts` in `ensemblework/ensemble`:

- The websites use an **HttpOnly session cookie** (domain `ensemblework.com`, 30 days). Sign-in is email/password or Google / GitHub / Microsoft OAuth, which only redirects back to the websites.
- The API also accepts **`Authorization: Bearer ens_…` keys**. A `full` key works on almost every route, Ensemble Node included (a few Node routes still need a browser session). Keys are made with `POST /api/tokens`, which only a browser session may call (Settings → Editors in the web app).
- The CLI's **device flow** (`/api/cli/auth/start` → approve on the web → `/api/cli/auth/token`) issues `bridge`, `device` or `transfer` keys for the CLI and desktop app, and since ensemblework/ensemble#489 a **`mobile`** key for the phone (Stage 2 below).
- Making keys and approving sign-ins need a browser session. Pairing a computer, listing paired computers and the Code relay (`/api/devices/:id/code`, used for New thread's folders and the thread terminal) need a browser session **or a `mobile` key**; other keys are refused.

### Stage 1: paste a key (the fallback)

The sign-in screen (`src/app/sign-in.tsx`) takes a full-access key made in the web app, checks it with `GET /api/shell`, and stores it with `expo-secure-store` (iOS Keychain, Android Keystore). The check parses `needsMe` and `user` (`id`, `email`, `name`) and refuses a body that does not match. Every request sends the key as a bearer key. A `401` signs the app out.

This works today for Today, Needs me, threads, Node, Pages, Boards, Runs, Routines, Metrics, Files and Settings. It does **not** work for New thread's folder list, the terminal, or pairing: those take a browser session or a phone (`mobile`) key, not a pasted `full` key.

### Stage 2: phone sign-in (server change S1, ensemblework/ensemble#489)

The phone uses the CLI's device flow with a `mobile` scope. There is no redirect back to the app: the app opens the approval page, then asks for the key every few seconds until the person approves.

```mermaid
sequenceDiagram
  participant P as Phone app
  participant B as In-app browser (expo-web-browser)
  participant API as hub API
  P->>API: POST /api/cli/auth/start {clientName: "Akash's iPhone", platform: "ios", version, scopes: ["mobile"]}
  API-->>P: {deviceCode, userCode, verificationUri, verificationUriComplete, expiresIn, interval}
  P->>B: open verificationUriComplete (app.ensemblework.com/link?code=…)
  B->>API: person signs in if needed and approves ("phone sign-in")
  loop every `interval` seconds until approved or expired
    P->>API: POST /api/cli/auth/token {deviceCode}
    API-->>P: 400 {error: "authorization_pending" | "slow_down"}
  end
  API-->>P: 200 {token: "ens_…", tokenId, scopes: ["mobile"], account: {email, name}, accountId, apiBase, appUrl}
  P->>B: close the browser
  P->>P: store token in Keychain
```

Rules from the server:

- `scopes` must be `["mobile"]` alone (mixing it with other scopes is a 400). `clientName` (1–80 characters) becomes the phone's name in Settings.
- Errors while polling are `400 {error}`: `authorization_pending` (keep waiting), `slow_down` (wait longer), `access_denied` (the person declined), `expired_token` (start again).
- The response says `scopes: ["mobile"]` (an array), not `scope`.
- A `mobile` key works like a `full` key, Ensemble Node included, but cannot make keys or approve other sign-ins. Its home is the account's own space; other spaces are reached with `x-ensemble-space`.
- **Sign out from the phone:** `POST /api/cli/logout` with the key revokes it. The person can also sign a phone out in the web app: Settings → Connections → Signed-in phones.

Built in `src/auth/` (`device-flow.ts` is the tested state machine, `use-device-sign-in.ts` runs it, `device-flow-api.ts` makes the calls) and `src/screens/sign-in/`. The key is written to the Keychain as soon as it arrives, then "Signed in" shows for a moment before the app opens. The store remembers whether the key came from the phone sign-in or was pasted. Sign out (`src/auth/sign-out.ts`) revokes a phone key with `POST /api/cli/logout`, then forgets the key, the query cache and downloaded files; a pasted key is only forgotten (it may be in use elsewhere, and the server would revoke it everywhere). If the revoke fails the key stays and the sheet offers "Sign out on this phone only". Every sign-out, a `401` included, clears the cache and downloaded files (`useForgetDataOnSignOut` in the root layout). "Paste a key" stays as the fallback.

### Stage 3: phone-only actions (server change S2, same pull request)

`mobile` keys may call `GET /api/devices` (computer picker), `POST /api/devices/pair` (Pair a computer), and the Code relay and terminal on paired computers (`/api/devices/:id/code`, `/api/devices/:id/terminal`: reviews, diff, accept/discard, commit, push). The Origin check now applies only to browser requests with a cookie. Other key types are still refused there.

**Pairing from the phone is allowed (owner's decision).** Accepted risk: a computer paired from a phone gets its own device key (which can read the account's AI provider keys while Settings → Models shares keys with computers) and stays paired after the phone signs out, until it is unpaired in Settings.

## 5. Data access

- **Transport:** HTTPS + JSON to `EXPO_PUBLIC_ENSEMBLE_API` (default `https://api.ensemblework.com`). `expo/fetch` is used everywhere (it supports streaming).
- **Errors:** the API answers `{error, code?}`. `apiFetch` throws `ApiError(status, message, code)`. Queries do not retry 4xx.
- **Validation:** each module validates the fields it reads with zod and keeps the rest (`.loose()`), so a new server field never breaks the app, and a missing one fails loudly in one place.
- **Types:** there is no published client. `@ensemble/shared-types` (zod) in `ensemblework/ensemble` and `apps/node-web/lib/types.ts` in `ensemblework/ensemble-node` are the references to copy fields from. Copy, don't import: they are private TypeScript-source packages.
- **Spaces:** a key can work in another space the account owns with the `x-ensemble-space` header (`apiFetch(..., { space })`).
- **Saves:** records with `_base` (tasks, people and others) get `409 SAVE_CONFLICT` when someone else changed them. Pages send the `revision` they were loaded at instead (`PUT /api/pages/:id` or `/api/tasks/:id/page` with `{revision, content}`) and get a 409 when it moved on. Either way the app keeps the user's draft and offers reload or overwrite (Keep mine).

## 6. Live updates

The web apps keep fresh with **server-sent events**, and so does the phone (`src/api/sse.ts`, `src/api/live-events.ts`):

| Stream | How to open | Events the phone uses |
| --- | --- | --- |
| Hub | `POST /api/events/ticket` (60 s ticket), then `GET /api/events?ticket=…` | `decision`, `permission`, `question`, `approval` (Needs me), `workspace` (`{id: jobId}`: a run or turn was queued, assigned, claimed, reported progress, steps or log, asked, finished or was steered; refreshes the Agents threads, Today's Agents at work and the board cards' agent at work), `agent` (`{paused}`: pause and resume), `task`, `page`, `board`, `labels`, `whiteboard` (a whiteboard made, renamed, archived or given a new list picture: refreshes the lists and the boards, not the pictures, which are keyed by the seq they show), `drawing.changed` (`{documentId, pageId, seq, clientId, kind, id, taskId}`: rows were written on a board's or a page's drawing; an open whiteboard or page fetches them, `src/api/hub/drawing-notices.ts`), `whiteboard.live` (`{id}`: someone opened or left a board; an open board asks who may draw), and, only to the screens watching a board, `drawing.watchers`, `drawing.pointer` and `drawing.live` (passed to the open board, refreshing nothing), `routine`, `notification`, `settings.changed`, `device`, plus `assistant.acted`, `undo.changed` and `reminder.due` |
| Node | `GET /api/node/events` (pings every 25 s) | `node.message`, `node.message.updated`, `node.frame` (streaming reply), `node.status` (`thinking`, `waiting` with `cardId`, `idle`), `node.room`, `node.needs`, `node.files`, `node.cards` |

Rules, as `src/api/live-events.ts` and `src/api/stream-reconnect.ts` do them:

- Each event **invalidates** the queries in `HUB_EVENTS` / `NODE_EVENTS`. Each area lists its own events in `src/api/events/<area>.ts` (`today-needs-me`, `agents`, `node-chats`, `node-create`, `pages`, `more-settings`); `live-events.ts` merges them, so an event several areas list refreshes each area's queries once. A known event with no screen yet (devices) is in a map and refreshes nothing. `ping` is ignored.
- Streaming frames (`node.frame`: `delta{text}`, `tool{call}`, `pending`, `status`, `refs`) are merged into a draft (`turn:<turnId>`) under the room's own drafts key, `nodeKeys.drafts(roomId)`, apart from the messages, so a refetch of the messages cannot drop a reply mid-sentence. They do not invalidate. A draft ends when its node posts the reply (`node.message` of kind text from that node with the same `data.turnId`), or shortly after the node goes idle (`node.status`). Frames with a `threadRootId` are left for a thread view (`src/api/node/frames.ts`).
- `node.message` and `node.message.updated` carry the whole message: they are merged into the room's loaded messages (by id, or by `clientId` for a message this phone sent), and refresh only the chats list and what waits for you.
- `node.status` says what each node does in a room, kept beside the drafts (`nodeKeys.live(roomId)`, `src/api/node/frames.ts`): `thinking` shows a working row at once (its face moving and a working phrase, as Ensemble Node's `WorkingStatus`), which its draft replaces when frames arrive; `waiting` (with `cardId`) shows "Waiting for your answer", which scrolls to the card, and stays until the node's status changes or the card is answered (a frame meanwhile, such as a parallel tool call finishing, does not end it, as on Ensemble Node's web); `idle` or its reply landing ends it. Otherwise a frame means it is thinking. A working row nothing renewed for ten minutes goes, and every opening of the Node stream forgets them all, since events missed meanwhile are not replayed.
- An ask answered anywhere leaves Needs me at once and every chat card shows it: `decision` and `approval` on the hub stream (Needs me, the count, the Agents thread, what waits in the Node chats), `node.message.updated` and `node.needs` on the Node stream. Both streams are open whenever the app is signed in and in front, so they are open while Needs me is.
- Streams reconnect with backoff (2 s, then 4 s, capping at 30 s). The first open does not refetch. Every later open does, because events missed while disconnected are not replayed; an open whiteboard catches up on its ink then too.
- `drawing.changed` carries no elements: `live-events.ts` passes it to the open whiteboards (`noticeDrawings`), and each fetches what was written after the seq it has (`?since=`), skipping its own writes (`clientId`) and other boards.
- Streams run while the app is signed in and not in the background (iOS `inactive` moments such as Control Centre or Face ID keep them open). On return from the background the app refetches active queries and opens the streams again. iOS does not keep connections open in the background. On native, TanStack's focus manager follows `AppState`, so polling pauses in the background too.
- Needs me also polls every 30 s: `useShell` (the Agents badge and Today's banner), `usePendingDecisions` and `useNodeCards`.

### Presence: asks wait in the chat you are looking at

An ask (a question or permission waiting on the person) always shows in its chat, and goes to Needs me a minute later if nobody answered, or at once when the person is not in that chat. The server knows the person is in a chat because the phone says so (`usePresence`, `src/api/presence.ts`): while an Agents thread (`POST /api/agent/threads/:id/watch`) or a Node chat (`POST /api/node/rooms/:id/watch`, S13) is the focused screen and `AppState` is `active`, the phone sends `{open: true, client}` at once and every 15 s (the server keeps the mark 40 s), and `{open: false, client}` on blur, background, `inactive` (Control Centre, the app switcher), leaving and unmount. Marks are per client: `client` is a random id made once per app launch (`PRESENCE_CLIENT`), so the phone closing a chat never clears the web's mark for the same chat, and the reverse. One conversation's opens and closes go in order, each after the one before has finished or been given up after 10 s (`orderedSender`), and the close when the app leaves `active` (on iOS it passes through `inactive` on its way to the background) does not wait behind them: the opens still waiting are dropped and the request on its way is stopped, so the close goes out as soon as that one settles, and an open after it (a quick return from Control Centre) waits for it. Stopping a request does not undo it if the server already received it; the close, sent after it, then takes its place. Best effort: errors and a 404 from an older server are ignored. Answered in either place, the ask is settled once on the server and leaves the other.
- The API fans events out in one process (`src/lib/sse.ts`), and the Cloudflare Tunnel already carries the web's streams, so the phone needs no proxy change.

## 7. Caching, drafts and offline

- **v1:** in-memory query cache (`staleTime` 30 s). Pull to refresh on lists.
- **Later (M8):** persist the query cache with `expo-sqlite`'s key-value store so the app opens instantly with the last data, then refreshes.
- **Drafts:** composer text per thread or room, and page edits, are kept locally until sent or saved. A failed send keeps the draft and shows a retry.
- **Opening a page** (`src/screens/pages/page-screen.tsx`): what is already cached shows at once (the title from the page list), the rest as skeletons; `usePrefetchPage` starts the page's queries on press-in. The editor's web view gets the content once per version: Expo's DOM wrapper sends every prop through `injectJavaScript` on each of its renders (three or four while the web view starts), so the content is left out once the editor has loaded it (`page-editor-host.tsx`). Still slow, for the performance pass: every web view parses the editor's bundle again (in Expo Go the unminified bundle comes from Metro over the network; a release build embeds the minified one); the phone's own save comes back as a `page` live event that refetches the whole page and the page list (the event carries `revision`, so the phone could skip an echo it already has, which `src/api/live-events.ts` cannot express yet); images go through the bridge as base64 encoded in JavaScript (`fetchPageImage`); and nothing is kept between launches (the M8 persisted cache).
- **No offline writes queue,** except a whiteboard's ink. Actions (Allow, Send, Save) need a connection and say so when there is none. Strokes go to an outbox first (`src/api/hub/drawing-outbox.ts`, expo-sqlite's key-value store, a row per element under the server and the account, so a stroke rewrites only its own rows), so a closed app, iOS ending it, or no signal loses nothing: the board says "Saved on this device" and sends them when it can, as the web's IndexedDB outbox does. Each element is cleaned as the server keeps it before it goes in (`drawing-tidy.ts`, the server's `sanitizeForSave`), except that Ensemble's own `customData.ensemble` stays whole: what Ensemble set on an agent's writing (`by`, `change`, `text`) must come back exactly as stored, or moving or recolouring it from the phone would be refused. An entry older than 30 days is no longer replayed. Signing in again to the same account sends what waited (a 401 sign-out keeps it); a deliberate Sign out forgets every unsent change on the phone with the rest of the account's data.

## 8. Feature by feature

| Area | Reads | Writes | Notes |
| --- | --- | --- | --- |
| Today | `GET /api/today/home` (tasks and reminders), `GET /api/brief/today`, `GET /api/shell`, `GET /api/workspace?live=1` | `PATCH /api/tasks/:id` (triage: Add to board, Later; Pin to Today: `todayFocus` keep) | Glance, pinned (`todayFocus` keep), brief, focus, triage, reminders and the week are derived on the phone. Pinned tiles and Focus rows open the task's page. The agents chip counts open tasks owned by an agent; Agents at work counts live runs. No emoji icons. Banner count is `shell.needsMe` |
| Agents home | `GET /api/agent/threads` (and `?bin=1`), `GET /api/agent/projects`, `GET /api/decisions?surface=hub`, `GET /api/devices` (S2) | `POST /api/decisions/:id/decide`, `PATCH /api/tasks/:id {title \| projectId}`, `DELETE /api/tasks/:id` (to the Bin), `POST /api/agent/threads/:id/restore`, `DELETE /api/agent/threads/:id` (for good), `POST /api/agent/jobs/:id/stop` | Grouped as the web's Code tab: Pinned, projects, folders, No folder; sub-threads under their lead. Filters All / Working / Unread / Bin. Pins and seen turns are kept on the phone (the web keeps its own in the browser). Composer opens New thread |
| Thread | `GET /api/agent/threads/:id` (`turns`, `asks`), `GET /api/runs/:runId` (a live turn's steps, every 1.5 s), `GET /api/agent/jobs/:id/files`, `workspace` events | `POST /api/agent/assign` (next turn, `continueFromJobId`), `POST /api/agent/threads/:id/steer` (while a turn works), `POST /api/agent/jobs/:id/stop`, decide, `POST /api/agent/threads/:id/watch {open, client}` (every 15 s while in front) | Trace rows (one per run of thinking and tool calls; a finished turn's "Worked for" row reads `GET /api/runs/:id` when opened) and the trace sheet, Allow card and questions answered in place (options, a typed answer, Skip), changed files (view only), ••• rename, pin, stop, terminal (setting), delete. An answer shows the agent working again at once |
| Terminal | `GET /api/agent/jobs/:id/logs` (the agent's output); `POST /api/devices/:id/terminal` `run` / `kill`, `GET /api/devices/:id/terminal/output` (S2) | — | Only when Settings → "Show terminal in threads" is on. One command line at a time, in the thread's folder |
| New thread | `GET /api/devices` (agents and models in `capabilities`), `POST /api/devices/:id/code` → `GET /api/code/repos` | `POST /api/agent/threads`, `POST /api/documents` (images, tagged with the thread), `POST /api/agent/assign` | If the first message cannot start, the empty thread is deleted again (`DELETE /api/tasks/:id`), as on the web |
| Needs me | `GET /api/decisions?surface=hub`, `GET /api/node/approvals`, `GET /api/tasks?needsMe=true`, `GET /api/routines` + conversation messages (held writes) | `POST /api/decisions/:id/decide {decision, scope, reason, confirmed}`, `POST /api/node/approvals/:id {decision}`, `POST /api/assistant/apply` | `scope`: once / session (always is web only). A paired computer's request is once only. A node's computer question (`toolName: "Computer tools"`) is allowed once with its option as `reason`, or denied. Node cards with two answers are answered here; the rest, and Open chat on any node's request, open the Node chat in the app (S13) |
| Node chats | `GET /api/node/bootstrap` | — | Rooms: `dm`, `crew` (`room` is out of v1) |
| Node chat | `GET /api/node/rooms/:id/messages` | send (`clientId`, `replyToId`, `files`), read, stop, reactions (8 emoji), pins, delete own, `POST /api/node/approvals/:messageId {decision}` (answer a card), `POST /api/decisions/:id/decide` (a computer's or a run's question), `POST /api/node/rooms/:id/watch {open, client}` (S13) | Posting needs a verified email. Cards answered in the chat: tools, posts, sessions, node and crew proposals, crew adds, plan decisions, disclosures, a computer's question, a run's question. A secret, a sign-in, an administrator password, captures and a request to someone else's crew open on the web, and say why |
| Search | `GET /api/node/search` | — | |
| Create node / crew | bootstrap (templates, models) | `POST /api/node/nodes`, `POST /api/node/crews` | See open issue: avatar values |
| Crew settings | bootstrap | `PATCH /api/node/rooms/:id`, add/remove members, export, delete | |
| Pages | `GET /api/pages?all=true`, `GET /api/pages/:id`, `GET /api/tasks/:id/page`, `GET /api/tasks/:id`, `GET /api/labels?task=` or `?page=`, `GET /api/entities` (what `@` lists), `GET /api/node/assignable` and `GET /api/node/tasks/:id/work` (Node owners), `GET /api/boards` (Move to board) | `PUT /api/pages/:id` or `/api/tasks/:id/page` with `{revision, content}`, `POST /api/pages` (`{parentId}` or `{parentTaskId}` for `/` Page), `PATCH` the title, `POST /api/tasks/:id/move {status}`, `PATCH /api/tasks/:id {owner \| assigneeNodeId \| assigneeRoomId, priority, due, labels, todayFocus}`, `PATCH /api/pages/:id {labels}`, `POST /api/labels {board, name}`, `POST /api/pages/:id/duplicate`, `PUT /api/pages/:kind/:id/board {boardId, columnId}`, `DELETE /api/tasks/:id` or `POST /api/pages/delete-many` then `POST /api/undo` (Delete with Undo). A task is handed to an agent from Assign (`/assign`) | TipTap / ProseMirror JSON in the web's schema (`src/dom/page-editor/page-schema.json`, a copy of `packages/shared-types/src/page-schema.json`); unknown nodes are kept. Every top-level block has a `blockId` (what ink anchors to) and a paragraph may have a writing `space`; the editor keeps the web's rules (`block-ids.ts`: a block made or split here gets an id, a copied id is renamed, Enter at the start of a line leaves the id with the words, and Undo of a split gives the joined line its id and a space its room back; naming a block that had no id is not an undo step; a block keeps its id through every block style and Ctrl+Alt+0, and a block made anew from another (a line turned into a list or quote, a list lifted into lines, a Markdown shortcut at a line start) keeps that block's id, as on the web, but only when the old block's content came through the change, read from its steps (a deleted block's id never passes to the line in its place); naming is invisible to the undo history, so Undo never misplaces its steps around it; Undo and Redo fail softly, `soft-history.ts`: an event whose steps no longer apply is dropped instead of throwing, from the toolbar and the keyboard's own Undo alike), and a space shows as blank room as tall as its height in column widths. Pen ink (with the `drawings` module): `GET`/`POST /api/drawings/page/:id` or `/api/drawings/task/:id` (a task's page by the task's id), `GET …/pages/:pageId`, `POST …/pages/:pageId/elements`, `GET …/elements?since=`, and its `drawing.changed` notices ("Pen ink on a page", §3). `@` and `/` use the web's TipTap suggestion plugin; the list is native, above the keyboard. The editor's web view mounts one task after the screen (`page-editor-host.tsx`): Expo's DOM wrapper calls into the web view from a `useEffect`, which React runs before the native view exists when the mount is synchronous ("Unable to find the 'DomWebView' view with tag") |
| Whiteboards | `GET /api/whiteboards` (and `?archived=1`), `GET /api/whiteboards/:id`, `GET /api/whiteboards/:id/thumbnail`, `GET /api/whiteboards/:id/files/:fileId` (pictures on a board), `GET /api/drawings/whiteboard/:id`, `GET /api/drawings/whiteboard/:id/pages/:pageId`, `GET …/pages/:pageId/elements?since=`; `whiteboard`, `drawing.changed`, `whiteboard.live`, `drawing.watchers`, `drawing.pointer` and `drawing.live` events | `POST /api/whiteboards {title}`, `PATCH /api/whiteboards/:id {title \| archived \| background}`, `POST …/pages/:pageId/elements {clientId, elements, lastInput}`, `PUT /api/whiteboards/:id/thumbnail {seq, data}` (a 480 px JPEG of the board), `POST /api/whiteboards/:id/watch {client, open, edit}`, `POST …/pointer {client, pointer}` and `…/live {client, stroke, pointer}` (only while another screen is on the board) | S14 to S16. Pictures (data URIs) and the list picture go through the bridge as base64. Archiving from the board saves its last marks first |
| Board | Ensemble board: `GET /api/tasks?board=default`; custom boards: `GET /api/boards`, `GET /api/boards/:id`; `GET /api/labels?board=`; `GET /api/workspace?live=1` (agents at work) | Ensemble board: `POST /api/tasks/:id/move {status, beforeId, afterId}`; custom boards: `PUT /api/pages/:kind/:id/board {boardId, columnId, beforeId, afterId}` | One tag per card |
| Runs | `GET /api/runs?take&skip`, `GET /api/runs/:id`, `GET /api/agent/jobs/:id/logs`, `GET /api/routines` (latest routine runs) | `POST /api/agent/jobs/:id/stop` (there is no run stop) | Routine runs are not in `/api/runs`; the list has no `+/−` counts |
| Routines | `GET /api/routines` (no detail route); the routine's held writes from the Needs me Apply queue | `POST /api/routines/:id/run`, `PATCH /api/routines/:id {status}`, Apply through `useApply` | The limit (50) is not in the response. New and edit on the web |
| Metrics | `GET /api/subscriptions/usage`, `GET /api/metrics/summary?days=7&tz=` | — | Limits, usage, resets, one chart (credits per day). Usage comes only from online computers |
| Weekly recap | `GET /api/recap/week` | — | Optional in v1. No week number, PR count or shipped-PR list on the server |
| Files | `GET /api/documents`, `GET /api/documents/:id`, `GET /api/documents/:id/text?offset&limit`, `GET /api/documents/:id/original` | `POST /api/documents` (base64 JSON, 25 MiB hosted) | See section 10. No "made by an agent" origin on a file |
| Settings | `GET /api/settings` | `PATCH /api/settings` (deep-merged) | No plan field anywhere. There is no `GET /api/preferences/:key` (only the list and `PUT`); no phone row needs preferences |
| Pair a computer | `GET /api/devices` (S2) | `POST /api/devices/pair` (S2) | 10-minute code shown on the phone |

Every screen has four states: loading, error (with retry), empty, content. Never show "empty" while the first load is still running.

## 9. Chat rendering (Agents threads and Node chats)

- **List:** `@shopify/flash-list` v2, anchored to the bottom, with a "jump to latest" button (the ↓ in the mockups).
- **Send:** optimistic. The message appears at once with a `clientId`; the server echo replaces it.
- **Streaming:** `node.status` `thinking` shows the node working before its first words; `node.frame` deltas append to the in-progress reply; tool frames update its trace row ("Reading a web page" while it runs); the final `node.message` replaces the draft. A node waiting on a card shows "Waiting for your answer" until the card is answered.
- **Traces:** one short row per run of thinking and tool calls, in Agents threads and Node chats alike (`TraceRow`), opening a timeline in a sheet (`TraceSheet`). `src/components/trace-model.ts` turns raw tool names and inputs from every agent (Claude Code, Codex, Cursor, Copilot, Gemini and other ACP agents) and Node's own tools into a few plain words, and takes an agent program's own lines ("Info: …") out of a reply.
- **Sideways scrolling:** chat screens go back only from the screen's edge (`fullScreenGestureEnabled: false` on `[threadId]` and `[roomId]`): on iOS 26 a swipe anywhere goes back by default, which took the swipe of a table, code block or image strip.
- **Markdown:** Node bodies are a Markdown subset (`apps/node-web/lib/markdown.ts`). Render with `marked`'s lexer and our own React Native components, so links become the globe link chips, code becomes mono blocks, and lists match the design. Agent output in threads uses the same renderer.
- **Message actions:** long-press opens the message menu drawn from the mockups (`@expo/ui`'s context menu would put a SwiftUI host around every bubble of a virtualised list): React, Reply, Copy, Pin, Trace, and Delete on your own messages. Pinned messages are listed on the node or crew profile.
- **Keyboard:** `react-native-keyboard-controller` keeps the composer above the keyboard.

## 10. Files and documents

Product rule from the design: **PDFs, Office files and images are never opened inside the app.** Only Markdown, text and code get the in-app view-only sheet (`/file/[id]`).

| File | In Expo Go (v1) | With a development build |
| --- | --- | --- |
| Markdown, text, code | View-only sheet: rendered Markdown, or highlighted code (`prism-react-renderer`), Share button | same |
| PDF, Word, PowerPoint, Excel, images | Download to the cache (`expo-file-system`), then the native sheet: **Quick Look** (`File.preview` in expo-file-system, which Expo Go has), **Save to Files** (`Directory.pickDirectoryAsync`, then copy), **Share…** (`expo-sharing`, which offers Open in) | Add **Open in Files** (not possible without native code) |

Only the sender can download a Node attachment; others see the name only. Uploads are JSON with base64 (`POST /api/documents`), up to 8 files per Node message.

## 11. Node faces

Nodes have character faces. The web draws them on a 2D canvas in `apps/node-web/lib/node-face.js` (ensemble-node). The phone ports that file to **Skia** (`@shopify/react-native-skia`, in Expo Go): `src/components/node-face-model.ts` holds the maths and `src/components/node-face-paint.ts` draws it, so a stored node looks the same as on the web.

The face draws nine picker shapes (orb, square, spark, hex, leaf, compass, pebble, bloom, gumdrop), eyes `dot`, `happy` and `sleepy`, and the eight named colours (Gold `#D7B56F`, Blue `#7FB3D5`, Coral `#E07A5F`, Sage `#81B29A`, Lavender `#B39DDB`, Sand `#F2CC8F`, Teal `#5FB4A2`, Pink `#E8A3B5`). Any other `#RRGGBB` is drawn too. The Create and Edit node pickers offer all of these (server change S4, section 13). Legacy stored values still render: `puff` as bloom, `capsule` as pebble, `line` as sleepy, and `wide`, `star` and `soft` as dot. States are idle, thinking, working, error and sleeping.

The Node tab icon is a static PNG of the coral spark face (`assets/images/node-tab.png`, 27 pt with `@2x` and `@3x` files), from `scripts/export-node-tab-icon.mjs`. The amber attention dot is a badge, not part of that PNG.

On the phone the face is a Skia canvas. The browser preview draws the same painter into a CPU surface and shows the PNG, because one WebGL canvas per face runs out of contexts. Metro serves CanvasKit at `/canvaskit.wasm` for that preview only. The sleeping "z" is a system glyph on the phone and a drawn letter in the browser, where CanvasKit has no font matcher.

## 12. What needs a development build

Expo Go runs only the native modules it ships with. These features need custom native code, so they wait for a development build (for the iPhone, built on the Mac with Xcode and a free Apple ID; for Android, a free EAS build):

- **Push notifications.** Android works with an EAS build and free FCM credentials. iPhone needs APNs, which needs a paid Apple Developer account; that is not planned, so the iPhone has no push.
- **Voice input** for the mic button (speech recognition module). Until then the mic is hidden or uses the keyboard's own dictation.

Everything else in [SCREENS.md](SCREENS.md) is built inside Expo Go.

## 13. Server changes the phone needs

All of these are pull requests to `ensemblework/ensemble` (`apps/hub-api`), following that repo's rules (docs in the same PR, a fresh review before merge).

| # | Change | Needed for |
| --- | --- | --- |
| S1 | ✅ ensemblework/ensemble#489: `mobile` scope on the device flow (`/api/cli/auth/*`), treated as `full` except minting keys and approving sign-ins; accepted by `nodeAccount()`; listed and revocable in Settings | Proper phone sign-in |
| S2 | ✅ ensemblework/ensemble#489: `mobile` keys on the Code relay and terminal (`/api/devices/:id/code\|terminal`), `GET /api/devices`, `POST /api/devices/pair`; Origin check only for cookie requests | Terminal, computer picker, New thread's folders, Pair a computer |
| S3 | Push: store Expo push tokens (`POST/DELETE /api/push/devices`), send through the Expo Push Service on Needs me, failed runs and finished work | Android notifications (after a development build) |
| S4 | ✅ ensemblework/ensemble#496: the server accepts the picker shapes (orb, square, spark, hex, leaf, compass, pebble, bloom, gumdrop) plus legacy `puff` and `capsule`, eyes `dot`, `happy` and `sleepy` plus legacy `line`, `wide`, `star` and `soft`, and any `#RRGGBB`. The app's Create and Edit node pickers offer the full set (`src/api/node/nodes-look.ts`) | Create node with the new looks |
| S5 | Only if measured slow: small combined endpoints (for example Agents home in one call) | Speed on mobile networks |
| S6 | Optional: list the routine writes held for Apply in one call, count them in `shell.needsMe`, and let the person dismiss one. Today the phone reads each routine's conversation and hides a dismissed one on the phone only | Needs me Apply, a badge that includes it |
| S7 | `GET /api/pages?all=true`: give a page nested inside a task's page its parent task's id (today `parentId` is the task page's own row id, which the list does not contain) | Pages nested under a task show under it in the Pages tree, not at the top |
| S8 | `GET /api/agent/threads`: the last turn's `progress`, its pull request number and its checks state, so a row can say "ensemble · Reading docs/16_CODE_TAB.md" or "Checks passed · +312 −48" with the `#271` chip, as the Agents mockup draws. Today a row says the folder and the status ("ensemble · Working") | Agents home rows |
| S9 | Keep a copy of the images (and other binary files) a turn leaves, or let a paired computer send them on request, so the thread's image stack and PDF chips can open in the share sheet. Today `GET /api/agent/jobs/:id/file` has text only, so the stack is drawn and binary chips show their name | Finished thread files |
| S10 | Agent engines on the computer join a turn's separate messages with no space (`reply += text` in `apps/hub-api/src/workspace/engines/{copilot,cursor,acp}.ts`), so a reply reads "…and tests.I have the map…". Put a blank line between two messages that a tool call or a thought came between. Until then the phone starts a new paragraph where a sentence runs straight into the next one's capital (`separateGluedMessages`) | Agent replies read as separate paragraphs |
| S11 | A plain route to move a page into another page (`PATCH /api/pages/:id {parentId}` or `parentTaskId`) that returns its `undoEntryId`, as delete does. Today the phone runs the bridge's `hub_move_page` (`POST /api/bridge/act/hub_move_page`, allowed for a `mobile` key), which records an Undo but does not say which, so a move has no Undo in the snackbar | Undo after moving a page |
| S12 | `POST /api/boards/:id/pages`: take an optional `title`, as `POST /api/pages` does. Today the board's + makes the card Untitled and renames it in a second call; if that call fails the card stays Untitled (the phone says so) | A board's + in one step |
| S13 | One ask flow, chat first (live once Ensemble merges it): `POST /api/node/rooms/:id/watch {open, client}` → `{watching}` (a person member of the room; session, full or `mobile` key; a mark per client, 40 s; `client` on `POST /api/agent/threads/:id/watch` too, so the phone and the web never clear each other's mark), so a node's ask waits a minute (`ASK_HOLD_MS`, also the Agents thread's hold) in the chat the person is looking at before Needs me and its notification. `GET /api/decisions?surface=hub` also lists a node's computer questions once surfaced, with `origin.node {slug, name, roomId, room, url}` and `origin.computer`. `GET /api/node/approvals` lists every owner-only node card once surfaced (not `computer` or `run_decision`: their decision is listed), each with `node`, `room` and `url`, and `GET /api/shell` counts those rows. Answering in either place settles both (`approval`, `decision`, `node.message.updated`). Until it is live the phone's watch calls answer 404 and are ignored, Needs me shows only the rows the server sends, and every card is still answered in its chat | Asks answered where they are; Needs me in step with the chats |
| S14 | ✅ Works today; ensemblework/ensemble#526 holds it with a test: the whiteboard routes take the `mobile` key as they take the signed-in page. `GET`/`POST /api/whiteboards` (and `?archived=1`), `GET`/`PATCH /api/whiteboards/:id` (`title`, `archived`, `background`), `POST /api/whiteboards/:id/watch` (a screen holds one of the board's five editor places to draw), `GET`/`PUT /api/whiteboards/:id/thumbnail` (WebP or JPEG; the phone sends JPEG, as iPad Safari does), `GET`/`PUT /api/whiteboards/:id/files/:fileId`. Another account's phone reaches none of it (404) | Whiteboards list, rename, archive, list pictures, pictures on a board |
| S15 | ✅ Works today, same pull request: the drawing routes for kind `whiteboard`: `GET`/`POST /api/drawings/whiteboard/:id`, `GET …/pages/:pageId`, `POST …/pages/:pageId/elements`, `GET …/pages/:pageId/elements?since=` | The whiteboard's ink: read, write, catch up |
| S16 | ✅ Works today, same pull request: `POST /api/events/ticket` with the key, and the `whiteboard` and `drawing.changed` notices reach the key owner's stream | The list and an open board stay live |
| S18 | ✅ Works today; ensemblework/ensemble#541 holds it with a test: the `mobile` key on the drawing routes of a page, a task's page, a project page and meeting notes (open, element writes with block and word anchors, the page read, catch-up, `drawing.changed`), and another account's key reaches none of it | Pen ink on a page |
| S17 | ✅ Works today (ensemblework/ensemble#527): the ticket takes `{ client }` (or the stream `?client=`), so `drawing.watchers`, `drawing.pointer` and `drawing.live` reach the screen watching a board; `POST /api/whiteboards/:id/pointer` and `…/live` take the `mobile` key from a screen that watches the board and holds a place (409 otherwise) | Other people's cursors and strokes in progress on the phone, and the phone's on the web |

## 14. Security

- The key lives only in the Keychain / Keystore (`expo-secure-store`). Never in AsyncStorage, SQLite, logs or analytics.
- `EXPO_PUBLIC_*` values are compiled into the app and readable by anyone with it. They hold URLs and flags only.
- HTTPS only for real data. A local API over plain HTTP is for development (`EXPO_PUBLIC_ENSEMBLE_API=http://<computer LAN IP>:4000`).
- Keys are revoked from the web app's Settings. A `401` signs the phone out at once.
- The repo is public: no secrets, `.env*` files, signing files or account data are committed (`.gitignore` covers them).

## 15. Environments

| Name | API | Use |
| --- | --- | --- |
| Mock | none (`EXPO_PUBLIC_USE_MOCKS=1`) | Expo Go with no account. Off unless that flag is set |
| Production | `https://api.ensemblework.com` | Daily use |
| Testing | `https://api-test.ensemblework.com` | Server changes before production (currently paused) |
| Local | `http://<LAN IP>:4000` | Working on the API and app together |

## 16. Risks and open questions

- **Expo Go follows the newest SDK.** The App Store's Expo Go runs only the latest Expo SDK. When Expo ships the next SDK, this app must upgrade before it opens in the updated Expo Go (use the `expo-upgrade` skill). A development build removes this tie.
- **Free plans only (decided).** No paid Apple or Expo plan: no EAS iPhone builds, no iPhone push, no Expo cloud simulators. The iPhone uses Expo Go, or the Mac with Xcode and a free Apple ID (re-sign every 7 days). See [RUNNING_ON_DEVICES.md](RUNNING_ON_DEVICES.md).
- **Pen ink on a page on a real device.** Built and checked in the web preview (393 × 852, 1024 × 1366) with a synthesised pen and the mouse, in tests, and in a round against a local server (ink drawn on a page in the app shows on the web and the reverse). Milestone 0's answers come first (the six defaults at the end of "Pen ink on a page", §3, through the Pencil probe). Then, on the owner's iPad in Expo Go: (a) writing beside text, circling and underlining words, and writing below the last block feel immediate and look as on the web; (b) a mark stays on its words after typing before them, splitting the paragraph and joining it back; (c) the tool row in the header: tools, colours, widths, Undo and Redo, and the lasso's move and Delete; (d) Draw with a finger on the iPhone, Done; (e) a page with ink offline, then online ("Ink saved on this device", then nothing); (f) a page without a pen looks and scrolls as before, and with drawings off nothing of ink shows.
- **iPad on a real device.** The iPad layout was built and checked in the web preview at iPad sizes and through the router in tests. To confirm on a real iPad in Expo Go: (a) iPadOS's floating tab bar against the list column's own top bar (from 744 to 1024 pt the centred bar spans the column's buttons unless UIKit puts it in the tab's top safe area) and the detail's native header; (b) the sidebar button as the native header's left item with no back button; (c) a row replacing the open detail without a slide or a back button for a frame; (d) the account and Sign out sheets (`fitToContents`) and the Node edit sheets (fixed detents) as iPad form sheets; (e) turning the iPad keeps the page editor's text and the chat's scroll place; (f) Split View at a third and then two thirds keeps the open detail. Also: a one-frame flash of the empty detail between `openInTab`'s pop and push in the tab in front (Expo Router applies `router.*` a render later than a Stack's own `dispatch`).
- **The whiteboard on a real device.** Built and checked in the web preview (393 × 852, 1024 × 1366, 1366 × 1024), and in one round against a local server (a fixture API on PGlite and the web's production build: a pen stroke from the app shows in the web's whiteboard and a web stroke shows in the app, through the strict validator, editor places and `drawing.changed`), with a synthesised pen (Chrome's `pointerType: "pen"`) and in tests. To confirm on the owner's iPad and iPhone in Expo Go: (a) Apple Pencil reaches the canvas as `pen` in the web view, draws at once, and the first stroke switches to the pen tool; (b) pen mode: a finger moves and pinches the board while the pen draws, and the palm does not draw; (c) the fonts (Excalifont and the rest) load from Metro, not the internet (try in flight mode once the bundle is loaded); (d) a stroke made on the iPad shows on the web within a second or two and the reverse, and a stroke made offline is sent when the connection is back ("Saved on this device", then "Saved"); (e) on the iPhone, Look pans and pinches, Draw and Erase work with a finger, Undo and Redo work; (f) the list picture appears for a board drawn here; (g) a large board (a few thousand strokes) opens and draws smoothly in the web view; (h) drawing offline for a while stays smooth and is all sent when back (the outbox is a row per element); (i) the back swipe never takes a stroke, and Excalidraw's menu holds only the background colour; (j) with the board open on the web by someone else, their cursor (name and colour) and their stroke as it is drawn show on the iPad and the iPhone, and the iPad's Apple Pencil stroke shows on the web as it is drawn, without the web view slowing down.
- **Ways in that are still to come** (`ensemble://` links, push notifications) must open a detail through `openInTab` (§3, "iPad and tablets"), or they will stack a detail over an open one on iPad. `sidebarAdaptable` (the tab bar that turns into a sidebar on iPad) is not used: each tab already has its own list column.
- **"Work here"** in the crew header has no design yet; **Room** is out of v1; the Node **Library** row in profiles has no server feature.
- **Node profile rows** are inferred in the design; check them against live node settings before building.
- **pnpm on EAS:** `eas.json` pins pnpm (`"pnpm": "12.14.0"`, the same version as `packageManager` in `package.json`); change both together. Don't turn on `corepack` in `eas.json`: EAS then fails to install its own pnpm over corepack's (`EEXIST`).
- **Android builds on EAS's free machine** (4 vCPUs, about 16 GB) run out of memory when Gradle compiles several C++ libraries at once ("Gradle build daemon disappeared unexpectedly"). `plugins/android-build-memory.js` sets `org.gradle.workers.max=1` and a smaller Kotlin compiler; the `development` profile builds `arm64-v8a` only.
