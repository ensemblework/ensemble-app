# Work split (parallel building)

How several agent sessions build the app at the same time without stepping on each other. Each **area** below is built by one session, in its own git worktree and branch, and lands as its own pull request to `main`.

## Start: your own worktree

Every session starts in `/home/akash/codes`, which other sessions share. Never edit `/home/akash/codes/ensemble-app` itself (another session's checkout) or another session's worktree. Create your area's worktree (use the area's short name from the table below) and work only there:

```bash
git -C /home/akash/codes/ensemble-app fetch origin
```

```bash
git -C /home/akash/codes/ensemble-app worktree add --no-track -b area/<area> /home/akash/codes/ensemble-app/.claude/worktrees/<area> origin/main
```

```bash
cd /home/akash/codes/ensemble-app/.claude/worktrees/<area> && pnpm install
```

Push with `git push -u origin area/<area>`. If your worktree was made from an older `main`, rebase it onto `origin/main` before you build on the shared files. When the pull request has merged, remove it: `git -C /home/akash/codes/ensemble-app worktree remove /home/akash/codes/ensemble-app/.claude/worktrees/<area>`.

## Areas and the files each one owns

`{a,b}*` means every file whose name starts with `a` or `b` (tests included).

| Area (short name) | Screens (see SCREENS.md) | Owns |
| --- | --- | --- |
| **Today + Needs me** (`today-needs-me`) | Today (all sections), Needs me list, detail, all-clear | `src/app/(tabs)/today/**`, `src/app/needs-me/**`, `src/screens/today/**`, `src/screens/needs-me/**`, `src/api/hub/{today,decisions,shell}*.ts` (`today.ts`, `today-view.ts`, `decisions.ts`, `shell.ts`), `src/api/events/today-needs-me.ts`, `src/mocks/{today,needs-me}.ts` |
| **Agents** (`agents`) | Agents home, thread (live, finished), terminal, New thread | `src/app/(tabs)/agents/**`, `src/app/new-thread.tsx`, `src/screens/agents/**`, `src/api/hub/{threads,devices,code}*.ts`, `src/api/events/agents.ts`, `src/mocks/agents.ts` |
| **Node chats** (`node-chats`) | Chats, Search, node chat, crew chat (streaming, tools, files, menus, reply) | `src/app/(tabs)/node/{index,search,[roomId]}.tsx`, `src/screens/node-chats/**`, `src/api/node/{bootstrap,messages,search,frames,approvals,card-answers,presence}*.ts`, `src/api/events/node-chats.ts`, `src/mocks/node.ts` |
| **Node create + profiles** (`node-create`) | Create (Node, Crew), node profile, crew profile, edit, members | `src/app/create/**`, `src/app/(tabs)/node/{node-profile,crew}/**`, `src/screens/node-create/**`, `src/screens/node-profiles/**`, `src/api/node/{nodes,crews}*.ts`, `src/api/events/node-create.ts`, `src/mocks/node-create.ts` |
| **Pages & Boards** (`pages`) | Pages list, page (editor), board, whiteboard | `src/app/(tabs)/pages/**`, `src/screens/pages/**`, `src/dom/**` (the TipTap and Excalidraw DOM components), `src/api/hub/{pages,boards,labels,handoff,whiteboards,drawing}*.ts`, `src/api/events/pages.ts`, `src/mocks/{pages,page-editor,whiteboards}.ts`, `public/excalidraw-assets/**`, `scripts/excalidraw-assets.mjs`, `src/vendor/**` and `scripts/sync-ink.mjs` (the web's ink layer, synced, never edited) |
| **More + Settings + account** (`more-settings`) | More, Runs, Routines, Metrics, Weekly recap, Files, file viewer, Settings, account sheet, sign-in (phone flow), sign-out, pair a computer | `src/app/(tabs)/more/**`, `src/app/{settings,account,sign-in,sign-out,pair-computer}.tsx`, `src/app/file/**`, `src/screens/{more,settings,account,sign-in}/**`, `src/auth/**`, `src/api/hub/{runs,routines,metrics,recap,documents,settings,pairing}*.ts`, `src/api/events/more-settings.ts`, `src/mocks/{more,settings}.ts` |

Phone-only settings: `src/stores/phone-settings.ts` (saved on the phone; `showTerminalInThreads` for now). More + Settings writes it from the Settings screen and owns it; Agents reads it for the thread's Terminal tab.

Paired computers: the Agents area owns `src/api/hub/devices.ts` (the computer picker, `GET /api/devices`; `useDevices` is already on main). More + Settings imports it for the sign-out list and puts the pairing call (`POST /api/devices/pair`) in its own `src/api/hub/pairing.ts`.

## Shared files: small, additive edits only

- `src/components/*`: the design system (catalogue in DESIGN_SYSTEM.md, every piece shown in `/dev/gallery`). Fix a bug or add an optional prop if you must; don't restyle or rename. A **new** shared component gets a new file and a section at the end of `src/screens/dev/gallery.tsx`. If it might clash with another area, keep it in your own `src/screens/<area>/` folder first.
- `src/components/icon.tsx`: every icon the mockups show is already in the map, grouped by area. If you still need one, add it at the end of your area's group.
- `src/api/live-events.ts` only merges the area maps and handles `node.frame`. Add your events, and the queries they refresh, in your own `src/api/events/<area>.ts`. Several areas may list the same event; their query lists are merged.
- The hub's `changed` frame names written models, not events: list the models whose writes your screens show, and the queries they refresh, in your area file's `models` map (groups in `src/api/events/models.ts`).
- `src/api/{client,config,sse,stream-reconnect,query-client}.ts` `src/api/events/types.ts` and `src/api/events/models.ts`: shared plumbing. Change only to fix a bug, and say so in the PR.
- Layouts: `src/app/_layout.tsx` (modals and sheets of every area), `src/app/(tabs)/_layout.tsx` (tabs and their badges) and `src/app/(tabs)/node/_layout.tsx` (Node chats and Node create). Change only the lines for your own routes or your own tab badge.
- iPad and tablets (SYSTEM_DESIGN.md §3, "iPad and tablets"): `src/components/{adaptive,split-view,split-paths,readable-column,popover,preview-insets,tablet-rotation}.*` are shared. The Agents, Node, Pages and More layouts wrap their Stack in `SplitView`, and their `index` route shows `SplitPlaceholder` at split width and registers the Stack (`useTabStackHandle`). In your area: a list that can sit beside its detail opens rows with `useOpenDetail()` (not `router.push`) and draws its top bar with `TabRootHeader`; a link into Agents, Node, Pages or More from anywhere else (including deep links and notifications, when they come) goes through `openInTab(href, phone)`; a menu or picker you draw yourself takes `useSheetPlacement(visible)` (a popover on iPad), and one with a text field `useSheetPlacement(visible, { popover: false })`; a scrolling screen adds `readableContent` to its `contentContainerStyle` (a FlashList pads with `readableInset`); a screen in a split tab's Stack sizes itself with `usePaneWidth()`, not the window; a card you draw yourself that is a form, not a menu, takes `useSheetCard()`. Keep the bottom right corner of the page editor free on iPad (Apple Pencil).
- `src/theme/*`: add a token only if the mockup needs one that doesn't exist; never change existing values.
- `docs/SCREENS.md`: change only your area's rows.
- `package.json` and `pnpm-lock.yaml`: new libraries only with `npx expo install`, and only if they run in Expo Go. If the lockfile conflicts on rebase, take `origin/main`'s and run `pnpm install` again.

Before opening the PR: `git fetch origin && git rebase origin/main`, fix conflicts, run the checks again.

## Shared pieces still to build

Built and in `/dev/gallery`: everything in DESIGN_SYSTEM.md's component table, including `MemberCluster` (crew avatars for Node chats and Node create). Still to build, each by one area:

| Piece | Built by | Where |
| --- | --- | --- |
| Image stack (photos in a chat) | Node chats (built) | `src/components/image-stack.tsx` |
| Context menu (message menu, member menu) | Each area that needs one | `@expo/ui`'s menu, used directly in the screen; no shared wrapper |
| Drafts of a streaming reply under their own query key | Node chats (built) | `src/api/node/frames.ts`, `nodeKeys.drafts(roomId)` |
| What each node is doing in a room (working, waiting on a card) | Node chats (built) | `src/api/node/frames.ts`, `nodeKeys.live(roomId)` |
| "I am looking at this conversation" heartbeat | Shared (built) | `src/api/presence.ts` (`usePresence`), used by the Agents thread and the Node chat |

Data that two areas read: import the other area's hook, don't copy it. Today + Needs me owns `useShell` (`src/api/hub/shell.ts`, the Needs me count) and `usePendingDecisions` (`src/api/hub/decisions.ts`, the Agents "Needs you" group reads it too). Node chats owns `useNodeBootstrap` and `nodeKeys` (`src/api/node/bootstrap.ts`, which Node create reads for nodes, rooms and templates).

## Memory: use the gate for every heavy command

This machine also runs the production Ensemble API. Wrap heavy commands with `/home/akash/codes/ensemble-app-heavy.sh`:

```bash
/home/akash/codes/ensemble-app-heavy.sh job pnpm check
```

```bash
/home/akash/codes/ensemble-app-heavy.sh job npx expo export --platform ios --platform android --output-dir /tmp/<area>-export
```

```bash
/home/akash/codes/ensemble-app-heavy.sh web npx expo start --web --port <your port>
```

Stop the web server as soon as the screenshots are taken. Never run more than one dev server per session.

| Area | Web preview port |
| --- | --- |
| Today + Needs me (`today-needs-me`) | 8101 |
| Agents (`agents`) | 8102 |
| Node chats (`node-chats`) | 8103 |
| Node create + profiles (`node-create`) | 8104 |
| Pages & Boards (`pages`) | 8105 |
| More + Settings + account (`more-settings`) | 8106 |

## Checking work

- `pnpm check` (through the gate) must pass.
- `npx expo export` for iOS and Android must bundle (through the gate).
- Screenshots of every screen you built, in `pnpm web` at 393 × 852, compared side by side with the design PNG. A screen that changes on iPad also at 1024 × 1366 and 1366 × 1024. The preview draws a device's status bar, home indicator and an opaque header (`PreviewInsets`), so content under the top bar in a screenshot is a real bug. Attach them to the PR (or save under `/tmp` and describe them). Web is only a rough look; say so.
- The app must still run in Expo Go: no new native modules.
- Mock mode (`EXPO_PUBLIC_USE_MOCKS=1`) shows every screen fully; real mode calls the API through `src/api` hooks.
