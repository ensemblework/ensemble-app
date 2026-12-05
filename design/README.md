# Ensemble iPhone app — final design set

> **Update for the app build:** the app is now **iPhone first, with Android from the same code** (Expo / React Native), and it is built with any coding agent (Claude Code, Codex, Cursor, Copilot, Grok), not only Cursor. Where this file says "iPhone-only" or "with Cursor", read it that way. The screens and product rules below are unchanged and remain the source of truth. How they map to code: [../docs/DESIGN_SYSTEM.md](../docs/DESIGN_SYSTEM.md) and [../docs/SCREENS.md](../docs/SCREENS.md).

Designs only, for an **iPhone-only** Ensemble app (no Android). These mockups are the agreed UI/UX to implement later **with Cursor**. This package is for collaboration and for building the app; it is not a codebase.

Approved as final in December 2026. Hub screens (Today, Agents, Needs me, Pages & Boards, More, Settings) come from design pass **v3**. The Node tab, including Crew, comes from **v5**, in the Grok Bot style, matched to the live site at [node.ensemblework.com/chat](https://node.ensemblework.com/chat) and to [app.ensemblework.com](https://app.ensemblework.com).

All screens are mockups with mock data. Nothing here is production code.

## What’s in this folder

| Folder | What it holds |
| --- | --- |
| `00-overviews/` | Contact sheets: a combined final overview, the v3 Hub overview, and the v5 Node overview |
| `01-today/` | Today tab |
| `02-agents/` | Agents tab (hero) |
| `03-needs-me/` | Needs me, opened from the Agents badge or the Today banner — not its own tab |
| `04-node/` | Node tab: chats, node and crew threads, Create (Node and Crew), profiles |
| `05-pages-and-boards/` | Pages & Boards tab |
| `06-more/` | More tab, plus Runs, Routines, Metrics, Weekly recap, and Files |
| `07-settings/` | Settings, opened only from the avatar sheet |
| `source/` | HTML mockups and the Python generators, so screens can be re-rendered. See `source/README.md` |

Every screen PNG is **393×852 pt at 3×** (1179×2556 px), except:

- `01-today/02-today-full-scroll.png` — 393×1900 pt
- `04-node/19-crew-members-full.png` — 393×1500 pt
- `04-node/23-create-crew-full.png` — 393×1600 pt
- the overviews, which are contact sheets

## Tab structure and navigation

Five tabs, left to right:

**Today · Agents · Node · Pages & Boards · More**

- **Today** is the morning glance: the same kinds of information as Ensemble’s web Today, laid out for a phone.
- **Agents** is the hero tab. It is minimal, in a Cursor / Orca style. A composer sits above the tab bar. The tab badge counts items that need you.
- **Node** is a first-class tab in the same app, designed in the Grok Bot style: a chat list of nodes and crews with character avatars, floating glass controls, a header capsule, bubbles, file chips, and a capsule composer.
- **Pages & Boards** follows the Notion iOS app: a page tree, an editable document, and a board with one column per swipe.
- **More** holds Runs, Routines, Metrics, Weekly recap, and Files. Settings is not listed here.

**Needs me** is not a sixth tab. It opens from the amber badge and the “Needs you” group on Agents, and from the “waiting on you” banner on Today.

**Settings** opens only from the **avatar sheet** (tap the “A” avatar on Today, Agents, or Node). There is no gear icon on Today.

On Node, **tapping a node or crew in the Chats list opens that chat**. The **+** button goes straight to **Create**. There is no generic “What are we working on?” new-chat page and no node-picker intercept.

## Design system

- **Theme:** true-black dark (`#000`). Sparse, clean, and minimal.
- **Artboard:** iPhone, 393×852 pt, rendered at 3×. Status bar and home indicator are drawn on every screen.
- **Accents:**
  - **Orange** (`--acc`) is for send and stop only (the composer send button, a live-thread Stop).
  - **Amber** is only for Needs you (badges, banners, “Needs you” labels).
  - A **warm peach / pink tint** is used for the user’s own bubbles in Node chats, following the live Node web app and the Grok Bot references.
- **Style by area:**
  - **Node and Crew** follow the **Grok Bot** iPhone app: floating glass round buttons, a floating name capsule in the header, rounded bubbles, file chips, a capsule composer with + / mic / orange send, and a floating search capsule on the chat list.
  - **Agents** follows **Cursor** (minimal list, Changes / diff review, review actions) and **Orca** (grouped lists, the new-thread sheet, Today-like glance cards).
  - **Pages & Boards** follows the **Notion** iOS app.
- **Type:** a tight sans-serif scale; titles are heavy, around 28–32 px; body around 15–16 px; meta and timestamps 12–13 px in muted grey.
- **Controls:** large rounded glass icon buttons (44 px), 52–54 px composer, 66 px floating tab bar with a 33 px corner radius.
- **Character avatars** on Node are colourful blob characters with two eyes (placeholder art — see Open items).

## Product rules (lock these in)

1. **No editing of code files or agent artifacts** on the phone. Markdown, source, patches, and other agent output are **view-only**. **Pages and Boards may be edited.**
2. **PDFs, Office files, images, and other documents are not opened inside the app.** They use the native iOS menu: Quick Look, Open in Files, Save to Files, Share. This is the same in Node chats and in the Files tab. **Only code and Markdown/text** may use a simple in-app view-only sheet (share, no editor).
3. **The terminal view** in an Agents thread appears only when **Settings → AI → “Show terminal in threads”** is on (off by default).
4. **Board cards show exactly one tag.** Further properties are visible after opening the page.
5. **Node has no generic new-chat / node-picker home.** Tap a row to chat. **+** opens Create.
6. **Create** offers **Node** and **Crew** only. **Room is out of v1** (rooms are groups of people and their nodes; skipped for now).
7. In **Changes**, **Accept**, **Reject**, and **Commit & push** are **review actions**, not code editing.
8. **Metrics** shows each connected agent’s **limits and usage**, reset times, and **one or two small charts** — not the full web Metrics page.
9. Files is in v1, under More.
10. **No emoji in the app's own UI.** Page icons, pinned tiles and page headers use monochrome line icons. Emoji stay only in what a person typed: Node chat messages, and reactions.

## Canonical Today and Agents home

`01-today/01-today.png` and `02-agents/01-agents-home.png` are the **v5** screens with the **Node tab live** (character-face icon and attention dot). They replace `v3-t1-today` and `v3-a1-agents-home`, which still used a reserved Node slot. Content is otherwise the same.

`01-today/02-today-full-scroll.png` is the v3 Today layout, **re-rendered with that same live Node tab** so the Today folder is consistent.

Every screen that shows a tab bar uses that same Node icon: the coral face and the amber attention dot. Runs, routines, a thread, a page and Needs me have no tab bar.

## Screen index

### Overviews

| Path | Screen | What it shows | Key interactions | Source |
| --- | --- | --- | --- | --- |
| `00-overviews/final-overview.png` | Final overview | A contact sheet. Build from the screen PNGs in the numbered folders | Index only | Combined from an earlier render of those screens |
| `00-overviews/v3-overview.png` | v3 Hub overview | The v3 Hub pass, kept as that pass | Index only | Design pass v3 |
| `00-overviews/v5-node-overview.png` | v5 Node overview | The full Node and Crew set | Index only | Design pass v5 |

### 01 — Today

| Path | Screen | What it shows | Key interactions | Source |
| --- | --- | --- | --- | --- |
| `01-today/01-today.png` | Today | Greeting, glance chips (open, due, overdue, agents), “waiting on you” banner, Pinned, Morning brief, Focus now | Banner opens Needs me; avatar opens the avatar sheet; Node tab is live | Ensemble web Today, laid out for iPhone. **Canonical screen is v5** (v3 content + live Node tab). Inspired by Orca glance cards |
| `01-today/02-today-full-scroll.png` | Today, full scroll | Everything above, plus Triage, Reminders, Agents at work, and Your week | Recap link; “Add to board / Later” on triage | Same content as v3-t1b, re-rendered with the live Node tab. Meetings and diagrams are omitted (those features are excluded) |

### 02 — Agents

| Path | Screen | What it shows | Key interactions | Source |
| --- | --- | --- | --- | --- |
| `02-agents/01-agents-home.png` | Agents home | Needs you group with Allow / Reply / Apply, then Pinned and Active rows with agent logos and a status dot; composer above the tab bar | Needs you row / badge opens Needs me; row opens a thread; composer starts a thread; avatar opens Settings | **Canonical screen is v5** (v3 list + live Node tab). Grouping from Orca; logos as requested; Cursor-like minimal list |
| `02-agents/02-thread-live.png` | Thread · live | Header capsule, Chat / Changes, bubbles, an Allow card, Steer + Stop | Allow / Deny; Stop (orange); Chat vs Changes | Cursor + Grok Bot header/composer patterns |
| `02-agents/03-thread-artifacts.png` | Thread · finished | View-only file chips (Markdown, code), image stack, Changes card, CI line | File chips open the view-only sheet (code/md) or the native menu (documents); View PR | Grok Bot file chips and image stack |
| `02-agents/04-changes-review.png` | Changes review | Read-only diff; Accept, Reject, Commit & push — review only, no editing | Accept / Reject / Commit & push | Cursor iOS Changes / diff |
| `02-agents/05-new-thread-sheet.png` | New thread | Prompt, image thumbs with remove badges, run mode, orange send | Attach images; send | Orca-style create sheet |
| `02-agents/06-thread-terminal-advanced.png` | Terminal (advanced) | Terminal tab on a thread | Only if Settings → “Show terminal in threads” is on | Orca-like terminal; behind the advanced setting |

### 03 — Needs me

| Path | Screen | What it shows | Key interactions | Source |
| --- | --- | --- | --- | --- |
| `03-needs-me/01-needs-me.png` | Needs me | Approvals, replies, and Apply-queue items with inline actions | Allow / Reply / Apply from the list; row opens detail | Ensemble Needs me, phone layout |
| `03-needs-me/02-needs-me-detail.png` | Needs me · detail | Full command and labelled details | Allow / Deny | Same |
| `03-needs-me/03-needs-me-clear.png` | Needs me · all clear | Empty state | — | Same |

### 04 — Node

Character avatars are placeholders. Account shown: Akash sharma. Crew used: **EnsembleWork** (TechLead leads; members SWE-1, SWE-2, Docs, issue-maintainer).

| Path | Screen | What it shows | Key interactions | Source |
| --- | --- | --- | --- | --- |
| `04-node/01-chats.png` | Chats (Node root) | Search chats capsule (the app now has a search button in the top bar instead, at the owner's request); All / Unread / Groups; rows with avatar, name, time, one-line preview. EnsembleWork is a locked crew with a member cluster | Tap a row to open that chat; **+** opens Create; avatar opens the avatar sheet; search capsule opens Search | Live Node chats drawer, in the Grok Bot list style |
| `04-node/02-search.png` | Search | “Search every conversation”; All / People / Nodes | Segmented control; query and results | Live Node search, Grok Bot-style glass card |
| `04-node/03-chat-researcher.png` | Node chat | Header capsule (avatar, Researcher, `@researcher · researcher`, •••); date pill; peach user bubble; grey node bubble with markdown and globe link chips; ↓ button | Avatar opens the node profile; links; composer “Message Researcher” with + / mic / orange send | Live Researcher chat + Grok Bot chat chrome |
| `04-node/04-chat-files.png` | Chat · files + tools | PDF file chips; collapsed “Used 16 tools · Deep research, Search papers, Save file” | A PDF chip opens the native iOS menu, not an in-app viewer | Live Researcher chat |
| `04-node/05-chat-tools-expanded.png` | Chat · tools expanded | Expanded tool rows | Collapse / expand tools | Live Researcher chat |
| `04-node/06-menu-node-message.png` | Long-press (node message) | React, Reply, Copy, Pin, Trace | Long-press a node message | Grok Bot + Node message actions |
| `04-node/07-menu-own-message.png` | Long-press (own message) | Same actions, plus **Delete** (own messages only) | Long-press your message | Same |
| `04-node/08-reply.png` | Reply with quote | Quoted-reply chip above the composer | Dismiss the quote; send | Grok Bot + live Node |
| `04-node/09-pdf-native-actions.png` | PDF · native actions | Native sheet on a PDF chip: Quick Look, Open in Files, Save to Files, Share, Cancel | No in-app PDF opener | Product rule, same menu as Files |
| `04-node/10-empty-chat.png` | New node chat | Large TechLead avatar, “Say hi to TechLead”, four suggestion chips | Tap a suggestion or type | Live TechLead empty state |
| `04-node/11-create-node-templates.png` | Create · Node templates | Node / Crew control (no Room); Start from scratch and the ten role templates | Pick Node or Crew; pick a template | Live Create node form |
| `04-node/12-create-node-appearance.png` | Create · name & look | Name (Scout), Handle (@scout), Role, Appearance (9 shapes, 8 colours, 3 eye styles, live preview) | Continue | Live Create node form |
| `04-node/13-create-node-instructions.png` | Create · instructions | Instructions, Chat model “Default (GPT-5 mini)” with the credits note, Create node | Create node | Live Create node form |
| `04-node/14-node-profile.png` | Node profile | Large avatar, name, @handle, Edit, then Routines / Library / Instructions / Model | Opened from the header avatar; Edit and the rows | Grok Bot profile pattern, aligned with the crew profile. **Row contents are still inferred** (live node settings were not opened) |
| `04-node/15-crew-chat.png` | Crew chat | EnsembleWork capsule (cluster, “5 nodes · TechLead leads”), Work here button, •••; approval pill; @mention chips; tools (“1 failed”); “Stop everything”; system line “Stopped 4 plans. What was already done stays.”; composer “Message your crew” | Header opens the crew profile; mentions; Work here (panel not yet designed) | Live EnsembleWork chat + Grok Bot chrome. Copy is slightly shortened to fit the phone |
| `04-node/16-crew-profile.png` | Crew profile | Large member cluster, EnsembleWork, Edit, grouped Routines / Library / Members | Edit; Members (5) | Grok Bot team profile, merged with live Crew settings. **Routines and Library are kept as drawn** (Grok Bot pattern; not on the live web settings page) |
| `04-node/17-crew-edit.png` | Crew · edit | Name + Save; Group answers Coordinated / Independent, with the hint “When a message names several nodes.” | Save; switch Coordinated / Independent | Live Crew settings |
| `04-node/18-crew-members.png` | Crew members | Name, Group answers, Nodes in this crew (5) with the lead note, TechLead with a Lead crown, ••• on members; start of Your nodes | ••• for Make lead / Remove | Live Crew settings, phone layout |
| `04-node/19-crew-members-full.png` | Crew members, full | Full list: Your nodes with “✓ In the crew” or “+ Add”; Export as Markdown; Delete crew | Add / remove; export; delete | Live Crew settings (393×1500 pt) |
| `04-node/20-crew-member-actions.png` | Member actions | Make lead / Remove from a member’s ••• menu | Make lead; Remove | Live actions, as a phone menu |
| `04-node/21-create-crew.png` | Create crew | Crew tab; intro copy; Crew name “Software team”; suggestions (Software team, Research desk, Start empty); New nodes empty state; start of Your nodes; sticky Create crew | Switch to Node; pick a suggestion; Add a node / Add from a template | Live Create crew form |
| `04-node/22-create-crew-nodes.png` | Create crew · your nodes | The nine existing nodes as a multi-select list (checkbox, avatar, bold name, mono @handle, role) and the Create crew footer | Select nodes; Create crew | Live Create crew form (scrolled) |
| `04-node/23-create-crew-full.png` | Create crew, full | The entire form in one tall screen | Same | Live Create crew form (393×1600 pt) |
| `04-node/24-create-crew-templates.png` | Create crew · templates | “Add from a template…” with the ten roles | Pick a role to add as a new node | Live form + the Node template set |

### 05 — Pages & Boards

| Path | Screen | What it shows | Key interactions | Source |
| --- | --- | --- | --- | --- |
| `05-pages-and-boards/01-pages-list.png` | Pages | Notion-style tree, monochrome line icons, favourites | Open a page; switch to the Board | Notion iOS |
| `05-pages-and-boards/02-page-doc.png` | Page (editable) | Properties at the top, document blocks, hand-off to an agent | Edit (allowed here); hand off | Notion iOS |
| `05-pages-and-boards/03-board.png` | Board | One column per swipe; **exactly one tag per card** | Swipe columns; open a card | Notion iOS; one-tag rule as specified |

### 06 — More

| Path | Screen | What it shows | Key interactions | Source |
| --- | --- | --- | --- | --- |
| `06-more/01-more.png` | More | Rows for Runs, Routines, Metrics, Weekly recap, and Files | Open each destination | App IA |
| `06-more/02-runs.png` | Runs | Run list with status | Open a run | Ensemble Runs, refined |
| `06-more/03-routines.png` | Routines | Routine cards | Open a routine | Ensemble Routines |
| `06-more/04-routine-detail.png` | Routine detail | Run now, Apply queue, latest result | Run now | Same |
| `06-more/05-metrics.png` | Metrics | Per-agent limits, usage bars, reset times, one small chart | — | Skimmed from Ensemble Metrics (limits and usage only) |
| `06-more/06-weekly-recap.png` | Weekly recap | Optional weekly summary | — | Optional in v1 |
| `06-more/07-files.png` | Files | Documents vs “From agents · view only” | Documents open the native menu; code/md open the view-only sheet | Ensemble Files + the file rules |
| `06-more/08-file-viewer-md.png` | File viewer · markdown | Read-only Markdown sheet, share only, “View only” | Share; close. No edit | Grok Bot view-only sheet |
| `06-more/09-file-viewer-code.png` | File viewer · code | Read-only Python, no editor | Share; close. No edit | Grok Bot view-only sheet |
| `06-more/10-files-native-action-sheet.png` | Native file actions | Quick Look, Open in Files, Save to Files, Share, Cancel on a PDF | Native only — no in-app document opener | iOS document menu |

### 07 — Settings

| Path | Screen | What it shows | Key interactions | Source |
| --- | --- | --- | --- | --- |
| `07-settings/01-avatar-sheet.png` | Avatar sheet | Account, Settings, Pair a computer, Notifications, Help, Sign out | The only way into Settings. Sign out opens the confirmation | App IA |
| `07-settings/02-settings.png` | Settings | Includes **“Show terminal in threads”** in the AI group, off by default | Toggle the terminal; other account and AI settings | Ensemble Settings, phone layout |
| `07-settings/03-sign-out.png` | Sign out | Confirmation over the account sheet. Warns that paired computers keep their own key, and lists them | Sign out, or Cancel. A computer row opens Connected computers on the web | App IA. The list is every paired computer |
| `07-settings/04-pair-computer.png` | Pair a computer | A 10-minute code, Copy, and a one-line note | The computer enters the code | `POST /api/devices/pair` |
| `07-settings/05-sign-in.png` | Sign in | Start. Approve this phone on the web | Sign in, or Paste a key instead | Device flow, `POST /api/cli/auth/start` with scopes `["mobile"]` |
| `07-settings/06-sign-in-waiting.png` | Sign in · waiting | The code, Copy, Open Ensemble on the web, and a waiting indicator | The web page stays open. This screen waits. The code lasts 10 minutes | Poll `POST /api/cli/auth/token` |
| `07-settings/07-sign-in-approved.png` | Sign in · approved | Signed in, with the account | The key stays on this phone | Token returns scopes `["mobile"]`. The web page does not redirect back |
| `07-settings/08-sign-in-expired.png` | Sign in · expired | The code has expired | Try again, or Paste a key instead | Poll error `expired_token` |
| `07-settings/09-sign-in-denied.png` | Sign in · not approved | This sign-in was declined | Try again, or Paste a key instead | Poll error `access_denied` |
| `07-settings/10-sign-in-paste.png` | Paste a key | Secondary path: a key from Settings, Editors | Sign in, or Use a code instead | `GET /api/shell` |

## Mock or inferred items

Call these out so they are not treated as live product copy or confirmed settings.

**Mock data (invented for the mockups, not read from a live account state):**

- Unread counts (for example Researcher “2”), the Unread filter “1”, and the Agents tab badge “3”
- “Needs you” on Flight-booking in the Node chat list
- Search results for the query “papers”
- Agent names, thread titles, diffs, file names, and metrics numbers on the Hub screens
- The PDF preview *filename and size* on the native sheet (the paper itself is never shown in-app)
- Sign-in code `BCDF-GHJK` and pairing code `K7NP-4H2Q`. Both use the real alphabets (user code and pairing code). They are examples, not live codes
- The sign-out sheet lists one computer, Akash’s-HomeServer, because the account sheet says “1 paired”. The list is every paired computer. The API does not say which phone paired one, so the sheet does not filter or label them that way. Unpair opens Connected computers on the web

**Inferred or borrowed, and marked where the screen allows it:**

- **Node profile** (`04-node/14-node-profile.png`) — layout follows the crew / Grok Bot profile (avatar, name, @handle, Edit, then rows). The Routines, Library, Instructions, and Model *values* were not checked against live node settings. The screen carries an “Inferred layout” tag.
- **Crew profile Routines and Library** (`04-node/16-crew-profile.png`) — kept as drawn, as approved. Those two rows come from the Grok Bot team-profile pattern. Live Ensemble Crew settings show Name, Group answers, members, Export, and Delete, and do not show Routines or Library. Members, edit, and create-crew fields *are* from the live site.
- **Work here** in the crew chat header is shown as a button only; the panel it opens was not in the walkthrough and is not designed.
- **Placeholder blob characters** stand in for Node’s real character art (shapes, colours, and eyes follow the Node face system; they are not the final designs).
- The EnsembleWork crew chat is slightly shortened so the distinctive UI fits one phone screen; the wording is from the live chat.
- Today’s section order was built from Ensemble docs and a walkthrough, and may not match a given day’s live Today exactly. Meetings and diagrams were left out because those features are excluded.

## Open items / next steps

When you start building, or in a later design pass:

1. **Work here** — design the panel opened by the checklist button in a crew chat header, once its live behaviour is confirmed.
2. **Room** — intentionally skipped for v1 (Create is Node + Crew only). Revisit if rooms should land on the phone.
3. **Real character art** — replace the placeholder blob avatars with the final Node faces.
4. **Node settings** — open live node settings (read-only) and verify or replace the inferred profile rows (Routines, Library, Instructions, Model).
5. **Markdown / code viewer in a Node chat** — the rule is already specified (in-app view-only for code and Markdown, same idea as `06-more/08` and `09`). A Node-chat example was not drawn because the Researcher thread only had PDFs.
6. **Implement the app** — these mockups are the source of truth for a later implementation. No application code is included here.

## References

- **Cursor** iOS app — Agents list, live threads, and the Changes / diff review.
- **Orca** iOS app — grouped lists, glance / Today-style cards, the new-thread sheet, terminal.
- **Grok Bot** iOS app — the entire Node tab: chat list, floating glass controls, header capsule, bubbles, file chips, view-only sheet, composer, crew profile pattern.
- **Notion** iOS app — Pages tree, page editor, and the board (one tag per card).
- **Ensemble** web app, [app.ensemblework.com](https://app.ensemblework.com) — product structure, Today, Agents, Needs me, Pages, Board, Runs, Routines, Metrics, Files, Settings.
- **Ensemble Node** web app, [node.ensemblework.com/chat](https://node.ensemblework.com/chat), and the `ensemblework/ensemble-node` docs — chats, Create node / crew, Researcher and EnsembleWork conversations, crew settings.

Earlier design passes (v1, v2, v4) and dropped explorations — the generic Node new-chat / node-picker page, the in-app PDF sheet, and Room — are **not** in this package.

## How this set was chosen

| Area | Final source | Notes |
| --- | --- | --- |
| Today (first screen), Agents home | v5 | Same v3 content, with the Node tab live |
| Today full scroll | v3 layout, re-rendered | Live Node tab, so it matches the first Today screen |
| Agents threads, Needs me, Pages & Boards, More, Files, Settings | v3 | Approved Hub designs |
| Node and Crew | v5 | Approved after the live Node walkthrough |

v1, v2, and v4 mockups, including v4’s new-chat hero, Chat-with sheet, and in-app PDF viewer, were superseded and are omitted.
