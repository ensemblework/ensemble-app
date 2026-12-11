# Plan

How the Ensemble phone app gets built, as ordered milestones. There are no dates or deadlines: each milestone is done when its "Done when" list is true. Work happens screen by screen, with any coding agent (Claude Code, Codex, Cursor, Copilot, Grok), following [../AGENTS.md](../AGENTS.md).

Read first: [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) · [TECH_STACK.md](TECH_STACK.md) · [SCREENS.md](SCREENS.md) · [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) · [RUNNING_ON_DEVICES.md](RUNNING_ON_DEVICES.md)

**Focus:** iPhone first (the owner's phone). Android comes from the same code and is checked at the end of each milestone, not designed separately.

**Where it stands:** M2 to M8 are built (✅); what is still left in one is listed under it as **Left**. M9 waits for development builds. Every screen's state is in [SCREENS.md](SCREENS.md); the server changes a left item needs are in [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md#13-server-changes-the-phone-needs).

## M0 · Foundation ✅

The setup in this repo.

- Expo SDK 58 app with Expo Router, TypeScript, pnpm, ESLint, Jest.
- All routes from the design index exist; unbuilt ones show a placeholder naming their design file and API.
- Design tokens (`src/theme`) and the first shared components (`src/components`).
- API client, live-event stream, sign-in store, mock mode, and two reference API modules (`src/api/hub/decisions.ts`, `src/api/node/bootstrap.ts`).
- **Today** built as the reference screen (mock data).
- Agent skills installed for Claude Code, Codex, Cursor, Copilot and Grok; project skills for building screens and adding API calls.
- Docs: this plan, system design, tech stack, screens, design system, devices.

## M1 · On the phones

Get the skeleton onto real devices, before building more.

- Sign in to Expo on this computer (`eas login`) and link the project (`eas init`, which writes the project id into `app.json`).
- iPhone: open the app in **Expo Go** from `pnpm start` (same Wi-Fi) or `pnpm start:tunnel`.
- Android: first cloud build, `pnpm build:android` (an APK), installed on the Android phone.

**Done when:** Today and all placeholder screens open on the iPhone (Expo Go) and on Android (APK); tabs, the account sheet, Settings and Needs me can be reached.

## M2 · Design system ✅

Build every shared component the screens need, once, before the screens. The components, the Markdown and code views, the Skia node faces (including legacy looks) and the Node tab PNG are in the repo. The gallery is `src/app/dev/gallery.tsx` (hidden in a release build).

- Components in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md#components): header capsule, list row, segmented control, chat bubbles (node, own, agent), tool-call row, steps summary, Allow card, file chip, link chip, date pill, glance card, board card, property row, empty state, error state, loading skeleton.
- **Markdown renderer** (`marked` lexer → components) and **code view** (`prism-react-renderer`).
- **Node faces**: port `node-face.js` from ensemble-node to Skia (all shapes, colours, eyes, states, and the legacy fallbacks) and export a PNG for the Node tab icon.
- A development-only **gallery** route (`src/app/dev/gallery.tsx`, hidden in production) showing every component.

**Done when:** every component in the list renders in the gallery on the iPhone and matches the mockups side by side. The member cluster is built too. The image stack (Node chats), the diff view (Agents) and the context menu (`@expo/ui`, used directly) come with their screens.

## M3 · Real data ✅

- Mock mode is off unless `EXPO_PUBLIC_USE_MOCKS=1` (design fixtures, so Expo Go works with no account).
- Paste-key sign-in checks `GET /api/shell` against the fields the app reads (`needsMe`, `user`).
- Live events: the hub stream (`POST /api/events/ticket`, then `GET /api/events`) and the Node stream (`GET /api/node/events`). Each event invalidates the queries its area lists in `src/api/events/<area>.ts`, merged by `src/api/live-events.ts`. `node.frame` merges into the in-progress message. Reconnect with backoff, then refetch. Streams run only in the foreground; returning refetches. Needs me (`GET /api/shell` and pending decisions) also polls every 30 s.
- Today reads `GET /api/today/home` and `GET /api/brief/today`. The Agents badge and Today's waiting banner use `shell.needsMe`.
- Phone sign-in: approve on the web, a `mobile` key (server change S1). Paste a key stays as the fallback.

**Done when:** the owner signs in on the iPhone with a pasted key and Today, the Agents badge and the Needs me count show real, live numbers.

## M4 · Agents and Needs me (the hero) ✅

- Needs me: list, detail, all-clear state; Allow / Deny / Reply / Apply from the list and the detail.
- Agents home: Needs you group with inline actions, Pinned, Active, computer picker, composer.
- Thread: live turns, thought and steps rows, Allow card, Steer, Stop; finished thread with file chips and the CI line.
- New thread sheet (prompt, images, repository, run mode).
- The thread terminal behind its setting, through the Code relay (server change S2, done in ensemblework/ensemble#489). Everything else a thread needs is in the chat: no Changes review (as the Claude and ChatGPT iPhone apps).

**Done when:** from the iPhone the owner can start a thread on a paired computer, watch it, answer its permission requests, and review and push its changes.

**Left:** the progress text, `#PR` chip and checks in Agents rows (server change S8); New thread's Advanced row (branch, worktree, cloud run); opening a finished turn's images and binary files (server change S9).

## M5 · Node ✅

- Chats list (All / Unread / Groups, unread counts, Needs you, crew clusters) and Search.
- Node chat and crew chat: streaming replies, tool rows, link and file chips, reply with quote, long-press menu (React, Reply, Copy, Pin, Trace, Delete own), Stop, empty chat with suggestions.
- Files in chats open the native share menu, never an in-app viewer (on a tablet, a PDF, a deck or a picture can also open for annotation).
- Create: Node (templates → name and look → instructions) and Crew (name, suggestions, new and existing nodes). **Server change S4** first, so the new face options save.
- Node profile, crew profile, edit crew, members (make lead, remove, add), export, delete.
- Approval cards answered in the chat where the server takes the answer from the phone; the ones that need the web (a secret, a sign-in, a computer request) open there.

**Done when:** every Node screen in SCREENS.md works against the real API on the iPhone.

## M6 · Pages and Boards ✅

- Pages list (tree, favourites) and the Pages / Boards switch.
- Page: native properties, TipTap editor in an Expo DOM component using Ensemble's page schema, save with the loaded revision, conflict handling, the page menu (Duplicate, Move to board, Delete with Undo), and Assign to an agent from a task's page.
- Board: one column per swipe, exactly one tag per card, open a card, move a card.

**Done when:** a page edited on the phone shows the same content on the web, and a board card moved on the phone moves on the web.

**Left:** pages nested inside a task's page show at the top of the tree, not under the task (server change S7).

## M7 · More, Files and Settings ✅

- Runs and a run's detail; Routines and Run now; Metrics (limits, usage, resets, one or two small charts); Weekly recap.
- Files: Documents vs "From agents · view only"; native share menu for documents; view-only sheet for Markdown and code; on a tablet, Annotate for PDFs, slides and pictures.
- Settings (including "Show terminal in threads", off by default), account sheet, Pair a computer.

**Done when:** every More and Settings screen in SCREENS.md works against the real API.

**Left:** "Open in Files" for a document (native code, with Quick Look in M9); a new routine and editing one stay on the web (no phone design).

## M8 · Polish and Android pass ✅

- Every screen has loading, error, empty and content states.
- Haptics and motion per the `expo-animation` skill; no motion for its own sake.
- Accessibility: VoiceOver labels, Dynamic Type up to the largest sizes, contrast on true black.
- Persist the query cache (`expo-sqlite`) for instant start.
- Android pass: back gesture, Material icons, keyboard, safe areas.
- Upgrade to the newest Expo SDK if Expo Go has moved on (`expo-upgrade` skill).

**Done when:** a walk through every screen on both phones finds no broken state, clipped text or unreachable action.

**Left:** persisting the query cache; the Android pass on an Android phone (after the first APK, M1); on the iPhone, a look at what only the phone shows (the Agents composer just above the floating tab bar, approval cards answered in a Node chat).

## M8b · iPad and tablets (in progress)

- The app is a real iPad app (`supportsTablet`), turns every way on a tablet, and stays in portrait on phones.
- One code path with width breakpoints: list and detail in Agents, Node, Pages and More (side by side on a wide window, the detail full width in portrait with the list over it on request); readable widths everywhere else; Today in two columns on a wide window; menus as popovers by their control; the board in whole columns with their own headers.
- Room for Apple Pencil: nothing in the page editor's bottom right corner on iPad; the list can be hidden to give a page the whole width.

**Done when:** every screen works on an iPad in portrait, landscape and Split View, in Expo Go, and nothing changed on the iPhone.

**Left:** the walk through on a real iPad in Expo Go: the list in SYSTEM_DESIGN.md §16 ("iPad on a real device", (a) to (f)), with device screenshots. Built and checked in the web preview at iPad sizes and through the router in tests. Bigger text (Dynamic Type) widening the list, and keyboard shortcuts, come after. The whiteboard is built (Pages & Boards → Whiteboards, SYSTEM_DESIGN.md §3, "The whiteboard"), with live collaboration (other people's cursors and strokes in progress, as on the web) and its device check in §16. Pen ink on pages and task pages is built (§3, "Pen ink on a page"), with the Pencil probe's six answers and its device check in §16 left.

## M9 · Native extras (development builds)

Waits for development builds; nothing here is built yet. iPhone development builds are made on the Mac with Xcode and a free Apple ID (re-signed every 7 days). Android can go first with a free EAS build.

- Quick Look for documents (local Expo module).
- Push notifications (**server change S3**) on **Android**: Needs me, failed runs, finished work. iPhone push needs a paid Apple account, which is not planned; the iPhone relies on badges and live updates while the app is open.
- Voice input for the mic button.

**Done when:** each feature works on the devices that have a development build.

## Later, outside v1

- "Work here" panel in crew chats (needs a design).
- Rooms (people and their nodes together).
- Store releases or over-the-air updates (not wanted for now).

## How each piece of work is done

1. Pick a screen or component from [SCREENS.md](SCREENS.md) or this plan.
2. Branch from `main`, build it with the `ensemble-app-build-screen` skill (and `ensemble-app-api` for new endpoints).
3. Run `pnpm check`. Look at the result on the iPhone (Expo Go) and attach screenshots to the pull request.
4. Open a pull request to `main`; a fresh-eyes review, then merge.
5. Update SCREENS.md (status) and any doc the change affects, in the same pull request.
