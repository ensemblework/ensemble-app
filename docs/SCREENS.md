# Screens

Every screen in the app: its route file (under `src/app/`), the design to build it from (under `design/`), the API it uses, and its status. Unbuilt routes render `ScreenPlaceholder` with the same information, so the app can be walked through on a phone.

Status: ✅ built · 🟡 partly built or mock data only · ⬜ placeholder. Update this file in the same pull request that changes a screen.

Endpoint details and server changes (S1–S5): [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md#8-feature-by-feature).

## Today

| Status | Screen | Route | Design | API | Notes |
| --- | --- | --- | --- | --- | --- |
| ✅ Built | Today | `(tabs)/today/index.tsx` | `01-today/01-today.png`<br>`01-today/02-today-full-scroll.png` | `GET /api/shell`<br>`GET /api/today/home`<br>`GET /api/brief/today`<br>`GET /api/workspace?live=1`<br>`PATCH /api/tasks/:id  (triage)` | Greeting, glance, banner (opens /needs-me), pinned, brief, focus, Triage (one proposal at a time: Add to board or Later, which puts it off until 09:00 tomorrow), Reminders, Agents at work (running and queued runs, the agents and their computer; "Need you" is `shell.needsMe`; Runs opens /more/runs) and Your week (board tasks finished each of the last seven days and the streak; Recap opens /more/recap). A Node room's request is left out of Triage: it is answered in that room. Mock fixtures when `EXPO_PUBLIC_USE_MOCKS=1`. Loading, error with retry, and empty states. Pinned tiles use `GlanceCard` (line icon or none, never emoji). |

## Agents

| Status | Screen | Route | Design | API | Notes |
| --- | --- | --- | --- | --- | --- |
| ⬜ Placeholder | Agents | `(tabs)/agents/index.tsx` | `02-agents/01-agents-home.png` | `GET /api/agent/threads`<br>`GET /api/decisions?surface=hub`<br>`GET /api/shell` | Hero tab. Needs you group (Allow / Reply / Apply inline), Pinned, Active. Computer picker capsule. Composer above the tab bar starts a thread (opens /new-thread). Avatar opens /account. The tab badge is `shell.needsMe` (polled every 30 s, and refreshed by live events). |
| ⬜ Placeholder | Agent thread | `(tabs)/agents/[threadId].tsx` | `02-agents/02-thread-live.png`<br>`02-agents/03-thread-artifacts.png`<br>`02-agents/04-changes-review.png`<br>`02-agents/06-thread-terminal-advanced.png` | `GET /api/agent/threads/:id`<br>`POST /api/agent/threads/:id/steer`<br>`POST /api/agent/jobs/:id/stop`<br>`POST /api/decisions/:id/decide`<br>`POST /api/devices/:id/code  (reviews, diff, accept, discard, commit, push; phone keys allowed since ensemblework/ensemble#489)` | Chat / Changes segmented control in the header. Changes are review only: Accept, Reject, Commit & push. Terminal tab only when Settings > Show terminal in threads is on. |
| ⬜ Placeholder | New thread | `new-thread.tsx` | `02-agents/05-new-thread-sheet.png` | `POST /api/agent/threads`<br>`POST /api/documents  (images)` | Prompt, image thumbnails, repository, run mode, orange send. |

## Needs me

| Status | Screen | Route | Design | API | Notes |
| --- | --- | --- | --- | --- | --- |
| ✅ Built | Needs me | `needs-me/index.tsx` | `03-needs-me/01-needs-me.png`<br>`03-needs-me/03-needs-me-clear.png` | `GET /api/decisions?surface=hub`<br>`POST /api/decisions/:id/decide`<br>`GET /api/node/approvals`<br>`GET /api/routines` + `GET /api/assistant/conversations/:id/messages`<br>`POST /api/assistant/apply`<br>`GET /api/tasks?needsMe=true` | A modal, not a tab: Today's banner, and the Agents badge and Needs you group, open it. Filters All / Approvals / Replies / Apply (pills; on iOS also the header filter menu). Allow, Deny and Allow for this session; Reply with an option or a typed reply; Apply or Dismiss a routine's changes held for Apply (Dismiss hides it on this phone only: the server has no dismiss). A Node run's sign-in or captures card opens in Ensemble Node on the web. Blocked board tasks show under All so the list matches the badge. Requests only someone else can answer are listed apart. A card leaves at once and comes back with the reason if the answer fails (the typed reply is kept); answered elsewhere first, it stays gone with a note. All clear when nothing waits; View agents opens the Agents tab. `usePendingDecisions` and `useDecide` (used by Agents) poll every 30 s and are optimistic. |
| ✅ Built | Needs me detail | `needs-me/[id].tsx` | `03-needs-me/02-needs-me-detail.png` | `POST /api/decisions/:id/decide {decision, scope, reason, confirmed}` | "Needs you · 1 of 3" capsule, the full command, labelled details (tool, agent, folder, computer, time left, or the tool's input), Open thread (/agents/[threadId], for a run's request), Deny / Allow and Allow for this session at the bottom; a question shows its options and the reply box. On iOS the ••• menu has Copy command and Open thread. Waits for the answer, then goes back; a failure stays with the reason. A paired computer's request is once only, and a high-risk one says to approve it on that computer. |

## Node

| Status | Screen | Route | Design | API | Notes |
| --- | --- | --- | --- | --- | --- |
| ⬜ Placeholder | Chats | `(tabs)/node/index.tsx` | `04-node/01-chats.png` | `GET /api/node/bootstrap`<br>`GET /api/node/events  (live)` | Tap a row to open that chat. + opens /create. No generic new-chat page. Search capsule opens /node/search. Crew rows use `MemberCluster` (54/36); unread counts use `ListRow` with `badgeTone="accent"`. |
| ⬜ Placeholder | Search chats | `(tabs)/node/search.tsx` | `04-node/02-search.png` | `GET /api/node/search?q=&roomId=&author=&limit=` | All / People / Nodes segmented control. |
| ⬜ Placeholder | Node or crew chat | `(tabs)/node/[roomId].tsx` | `04-node/03-chat-researcher.png`<br>`04-node/04-chat-files.png`<br>`04-node/05-chat-tools-expanded.png`<br>`04-node/06-menu-node-message.png`<br>`04-node/07-menu-own-message.png`<br>`04-node/08-reply.png`<br>`04-node/09-pdf-native-actions.png`<br>`04-node/10-empty-chat.png`<br>`04-node/15-crew-chat.png` | `GET /api/node/rooms/:id/messages?after&before&limit`<br>`POST /api/node/rooms/:id/messages`<br>`POST /api/node/rooms/:id/read`<br>`POST /api/node/rooms/:id/stop`<br>`POST /api/node/messages/:id/reactions`<br>`GET|POST /api/node/rooms/:id/pins`<br>`DELETE /api/node/messages/:id`<br>`POST /api/documents  (attachments)`<br>`node.frame / node.message events  (streaming)` | Long-press menu: React, Reply, Copy, Pin, Trace (+ Delete on own messages). PDFs and documents open the native share menu, never an in-app viewer. |
| ⬜ Placeholder | Node profile | `(tabs)/node/node-profile/[nodeId].tsx` | `04-node/14-node-profile.png` | `GET /api/node/bootstrap  (node)`<br>`PATCH /api/node/nodes/:id` | Row contents (Routines, Library, Instructions, Model) are inferred in the design; verify against live node settings. Node has no Library feature on the server yet. |
| ⬜ Placeholder | Crew profile | `(tabs)/node/crew/[roomId]/index.tsx` | `04-node/16-crew-profile.png` | `GET /api/node/bootstrap  (room)` | `MemberCluster` (120/68), name, Edit, Routines / Library / Members rows. |
| ⬜ Placeholder | Edit crew | `(tabs)/node/crew/[roomId]/edit.tsx` | `04-node/17-crew-edit.png` | `PATCH /api/node/rooms/:id {title, mode}` | Group answers: Coordinated / Independent. |
| ⬜ Placeholder | Crew members | `(tabs)/node/crew/[roomId]/members.tsx` | `04-node/18-crew-members.png`<br>`04-node/19-crew-members-full.png`<br>`04-node/20-crew-member-actions.png` | `POST /api/node/rooms/:id/nodes`<br>`DELETE /api/node/rooms/:id/members/:memberId`<br>`PATCH /api/node/rooms/:id {leadNodeIds}`<br>`GET /api/node/rooms/:id/export`<br>`DELETE /api/node/rooms/:id` | Make lead / Remove from a member's menu. Export as Markdown goes to the share sheet. |
| ⬜ Placeholder | Create | `create/index.tsx` | `04-node/11-create-node-templates.png`<br>`04-node/21-create-crew.png`<br>`04-node/22-create-crew-nodes.png`<br>`04-node/23-create-crew-full.png`<br>`04-node/24-create-crew-templates.png` | `GET /api/node/bootstrap  (templates)`<br>`POST /api/node/crews {title, nodeIds, leadNodeId}` | Node / Crew only (no Room in v1). |
| ⬜ Placeholder | Create node: name and look | `create/node-look.tsx` | `04-node/12-create-node-appearance.png` | — | Name, handle, role, appearance (shapes, colours, eyes) with a live NodeFace preview. Check the server's accepted avatar values first (docs/SYSTEM_DESIGN.md, open issues). |
| ⬜ Placeholder | Create node: instructions | `create/node-instructions.tsx` | `04-node/13-create-node-instructions.png` | `POST /api/node/nodes` | Instructions, chat model, Create node. |

## Pages & Boards

| Status | Screen | Route | Design | API | Notes |
| --- | --- | --- | --- | --- | --- |
| ⬜ Placeholder | Pages & Boards | `(tabs)/pages/index.tsx` | `05-pages-and-boards/01-pages-list.png` | `GET /api/pages?all=true`<br>`GET /api/boards` | Notion-style page tree with favourites; Pages / Boards switch. |
| ⬜ Placeholder | Page | `(tabs)/pages/[pageId].tsx` | `05-pages-and-boards/02-page-doc.png` | `GET /api/pages/:id`<br>`PUT /api/pages/:id  (TipTap JSON, send _base; 409 SAVE_CONFLICT on overlap)` | Editable. Properties are native; the document body is a TipTap editor in an Expo DOM component. Hand off to an agent button. |
| ⬜ Placeholder | Board | `(tabs)/pages/board/[boardId].tsx` | `05-pages-and-boards/03-board.png` | `GET /api/boards/:id`<br>`POST /api/tasks/:id/move`<br>`GET /api/labels` | One column per swipe. Exactly one tag per card. |

## More

| Status | Screen | Route | Design | API | Notes |
| --- | --- | --- | --- | --- | --- |
| ✅ Built | More | `(tabs)/more/index.tsx` | `06-more/01-more.png` | — | Built: rows to each destination. |
| ⬜ Placeholder | Runs | `(tabs)/more/runs/index.tsx` | `06-more/02-runs.png` | `GET /api/runs`<br>`GET /api/workspace?live=1` |  |
| ⬜ Placeholder | Run | `(tabs)/more/runs/[runId].tsx` | `06-more/02-runs.png` | `GET /api/runs/:id`<br>`GET /api/agent/jobs/:id/logs` | No design yet: reuse the Agents thread layout. |
| ⬜ Placeholder | Routines | `(tabs)/more/routines/index.tsx` | `06-more/03-routines.png` | `GET /api/routines` |  |
| ⬜ Placeholder | Routine | `(tabs)/more/routines/[routineId].tsx` | `06-more/04-routine-detail.png` | `GET /api/routines/:id`<br>`POST /api/routines/:id/run` | Run now, Apply queue, latest result. |
| ⬜ Placeholder | Metrics | `(tabs)/more/metrics.tsx` | `06-more/05-metrics.png` | `GET /api/subscriptions/usage`<br>`GET /api/metrics/summary?days=&provider=` | Per-agent limits, usage bars, reset times, one or two small charts. Not the full web Metrics page. |
| ⬜ Placeholder | Weekly recap | `(tabs)/more/recap.tsx` | `06-more/06-weekly-recap.png` | `GET /api/recap/week?date=` | Optional in v1. |
| ⬜ Placeholder | Files | `(tabs)/more/files.tsx` | `06-more/07-files.png`<br>`06-more/10-files-native-action-sheet.png` | `GET /api/documents`<br>`GET /api/documents/:id/original` | Documents open the native menu (Quick Look, Open in Files, Save to Files, Share). Code and Markdown open /file/[id], view only. |

## Settings & account

| Status | Screen | Route | Design | API | Notes |
| --- | --- | --- | --- | --- | --- |
| 🟡 Partial | Account sheet | `account.tsx` | `07-settings/01-avatar-sheet.png`<br>`07-settings/03-sign-out.png` | `POST /api/cli/logout`<br>`GET /api/devices` | Built: Settings, Pair a computer, Sign out. Notifications and Help rows still to add. Sign out confirms first. Paired computers keep their own key. The list is every paired computer (the API does not say which phone paired one) and each row opens Connected computers on the web. |
| 🟡 Partial | Sign in | `sign-in.tsx` | `07-settings/05-sign-in.png`<br>`07-settings/06-sign-in-waiting.png`<br>`07-settings/07-sign-in-approved.png`<br>`07-settings/08-sign-in-expired.png`<br>`07-settings/09-sign-in-denied.png`<br>`07-settings/10-sign-in-paste.png` | `POST /api/cli/auth/start`<br>`POST /api/cli/auth/token`<br>`GET /api/shell` | Built: paste a key; the shell response is checked (`needsMe`, `user`). Approved design is the device flow: the phone shows a code, you approve it on the web, and the app waits until a key with scopes `["mobile"]` arrives. The web page does not redirect back. Expired and declined each have a retry. Paste a key stays as the secondary path. |
| ⬜ Placeholder | Pair a computer | not routed | `07-settings/04-pair-computer.png` | `GET /api/devices`<br>`POST /api/devices/pair` | Design only. No route yet; the account row still opens Settings. A 10-minute code, plus a note that the computer keeps its own key after the phone signs out. |
| ⬜ Placeholder | Settings | `settings.tsx` | `07-settings/02-settings.png` | `GET|PATCH /api/settings`<br>`GET|PUT /api/preferences/:key` | Opened only from the account sheet. AI group has Show terminal in threads (off by default). |

## Shared

| Status | Screen | Route | Design | API | Notes |
| --- | --- | --- | --- | --- | --- |
| ⬜ Placeholder | File (view only) | `file/[id].tsx` | `06-more/08-file-viewer-md.png`<br>`06-more/09-file-viewer-code.png` | `GET /api/documents/:id`<br>`GET /api/documents/:id/original` | Markdown and code only. Share, no editor. Uses `MarkdownView` and `CodeView`. |
| ✅ Dev only | Component gallery | `dev/gallery.tsx` | The component crops in `design/` | — | Every shared component, in each state. Redirects home when `__DEV__` is false. Not linked from the tabs. |
