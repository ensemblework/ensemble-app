# Project structure

Where things go. Based on Expo's own layout for new Expo Router apps (the `expo-project-structure` skill), plus folders for the API layer, sign-in and mocks.

```
ensemble-app/
├── AGENTS.md                 # Rules for every coding agent (CLAUDE.md and Copilot point here)
├── README.md
├── LICENSE.md                # FSL-1.1-MIT, same as ensemblework/ensemble
├── app.json                  # Expo config: name, bundle ids, plugins, scheme "ensemble"
├── eas.json                  # EAS cloud build profiles (Android APKs; iOS simulator)
├── package.json              # Scripts: start, check, test, build:android …
├── pnpm-workspace.yaml       # pnpm settings: hoisted node_modules, allowed build scripts
├── skills-lock.json          # Pinned agent skills (restore with `pnpm skills:restore`)
├── .env.example              # Copy to .env.local; EXPO_PUBLIC_* only, no secrets
│
├── design/                   # Approved mockups (PNG) + HTML sources. Source of truth for UI
├── docs/                     # Plan, system design, tech stack, screens, design system, devices
├── assets/                   # App icon, splash, fonts, images used by the app
├── public/excalidraw-assets/ # The whiteboard's fonts and their licences (copied by scripts/excalidraw-assets.mjs); Expo copies public/ into the app
│
├── src/
│   ├── app/                  # Expo Router: ROUTES ONLY. Every file is a screen or a layout
│   │   ├── _layout.tsx       #   Root: providers, sign-in gate, screens over the tabs (SYSTEM_DESIGN.md §3)
│   │   ├── index.tsx         #   Opens the Today tab
│   │   ├── sign-in.tsx
│   │   ├── account.tsx       #   Account sheet (the person's avatar)
│   │   ├── sign-out.tsx      #   Sheet over the account sheet
│   │   ├── settings/         #   Pushed: index, appearance, notifications, agents
│   │   ├── pair-computer.tsx #   Pushed
│   │   ├── new-thread.tsx    #   Sheet
│   │   ├── file/[id].tsx     #   View-only sheet (Markdown, code)
│   │   ├── needs-me/         #   Pushed: list, detail (no layout of its own: native back)
│   │   ├── create/           #   Modal stack: Create Node / Crew
│   │   └── (tabs)/           #   The five tabs, each with its own Stack
│   │       ├── _layout.tsx   #     Native tabs + Agents badge
│   │       ├── today/
│   │       ├── agents/       #     index, [threadId]
│   │       ├── node/         #     index, search, [roomId], node-profile/, crew/
│   │       ├── pages/        #     index, [pageId], board/[boardId], folder/, project/, whiteboard/[whiteboardId]
│   │       └── more/         #     index, runs/, routines/, metrics, recap, files
│   │
│   ├── screens/              # Screen bodies that routes render, one folder per screen
│   │   └── today/index.tsx   #   (+ components only that screen uses, next to it)
│   │
│   ├── components/           # Shared UI used by 2+ screens (kebab-case files)
│   ├── theme/                # Design tokens and type scale from the mockups
│   ├── dom/                  # "use dom" components (web views): page-editor (TipTap, and the page's pen ink), whiteboard (Excalidraw)
│   ├── vendor/               # The web's code, copied by scripts/sync-ink.mjs (never edit): ink/ (the ink layer), drawing/ (@ensemble/drawing), page-ink/ (the page host's anchors), SOURCE.json
│   │
│   ├── api/                  # Everything that talks to the hub API
│   │   ├── config.ts         #   API URL, web URL, mock mode
│   │   ├── client.ts         #   apiFetch: bearer key, errors, zod validation
│   │   ├── sse.ts            #   Server-sent events over expo/fetch
│   │   ├── stream-reconnect.ts # Reconnect backoff and refetch-after-reconnect
│   │   ├── live-events.ts    #   Merges the area event and model maps; opens the streams; node.frame, changed
│   │   ├── events/           #   Event name → queries to refresh, one file per area (WORK_SPLIT.md)
│   │   ├── query-client.ts   #   TanStack Query defaults
│   │   ├── hub/              #   Ensemble endpoints: one file per area (decisions.ts is the pattern; today.ts is home + brief)
│   │   └── node/             #   Ensemble Node endpoints (/api/node/*)
│   │
│   ├── auth/                 # Sign-in state; key in SecureStore
│   ├── mocks/                # Fixtures copied from the mockups (mock mode)
│   ├── hooks/                # Shared hooks
│   └── utils/                # Pure helpers + their *.test.ts next to them
│
├── modules/                  # (later) Local Expo modules with native code, e.g. quick-look
│
├── .agents/skills/           # Installed agent skills (Codex, Cursor, Copilot read here)
├── .claude/skills/           # Links to .agents/skills for Claude Code
├── .grok/skills/             # Links to .agents/skills for Grok
├── .claude/settings.json     # Claude Code cloud: installs dependencies at session start
├── .cursor/environment.json  # Cursor / Grok cloud agents: install command
├── scripts/cloud-setup.sh    # Shared cloud-agent setup (pnpm + dependencies)
├── scripts/excalidraw-assets.mjs # Copies Excalidraw's fonts into public/ (`--check` runs in pnpm check)
├── scripts/sync-ink.mjs      # Copies the web's ink layer into src/vendor from one commit of ensemble's main (`--check` runs in pnpm check; `--verify`, `pnpm ink:verify`, checks it against that commit on GitHub)
├── scripts/jest-*.cjs        # Jest helpers: the DOM project's setup, a stub for stylesheets, the ink's icons in tests
└── .github/                  # Copilot instructions, Copilot cloud agent setup
```

## Where does … go?

| Thing | Place |
| --- | --- |
| A new screen | Route file in `src/app/…`; its body in `src/screens/<name>/index.tsx` once it is more than a few lines |
| A component only one screen uses | Next to that screen: `src/screens/<name>/<part>.tsx` |
| A component two screens use | `src/components/<name>.tsx` (or a folder with `index.tsx`) |
| A colour, radius, size or font | `src/theme/tokens.ts` / `typography.ts` |
| A new icon | Add it to the map in `src/components/icon.tsx` (the Lucide icon from its own module, plus an SF Symbol and a Material name for native menus) |
| A call to the API | `src/api/hub/<area>.ts` or `src/api/node/<area>.ts`: schema, fetcher, keys, hook (see the `ensemble-app-api` skill) |
| A live event that should refresh a screen | Your area's map in `src/api/events/<area>.ts` |
| Data to build a screen before the API is wired | `src/mocks/<area>.ts` |
| A pure function | `src/utils/<name>.ts` with `<name>.test.ts` beside it |
| Native config (permissions, plugins) | `app.json`, never `ios/` or `android/` |
| A secret | Nowhere in the repo. The sign-in key is typed on the phone |
| A decision or design note | `docs/` (update the doc in the same pull request as the code) |

## Naming

- Files and folders: `kebab-case` (`glass-button.tsx`). Route params: `[threadId]`.
- One named export per component file; routes use a default export.
- Imports use the `@/` alias for `src/` (for example `@/components/icon`).
