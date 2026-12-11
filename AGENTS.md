# AGENTS.md

Rules for every coding agent working in this repo (Claude Code, Codex, Cursor, GitHub Copilot, Grok). `CLAUDE.md` and `.github/copilot-instructions.md` point here.

## What this is

The Ensemble phone app: **Ensemble** (Today, Agents, Needs me, Pages & Boards, More) and **Ensemble Node** (chats with nodes and crews) in **one** Expo / React Native app. iPhone first; iPad, Android phones and tablets from the same code (one code path, width breakpoints: docs/SYSTEM_DESIGN.md §3, "iPad and tablets"). For the owner and friends, installed by hand; no store releases.

The backend is **not** here. The app is a client of the existing hub API (`ensemblework/ensemble`, `apps/hub-api`), which serves both Ensemble (`/api/*`) and Node (`/api/node/*`).

## Read before you start

1. [docs/PLAN.md](docs/PLAN.md): milestones and how work is done.
2. [docs/SCREENS.md](docs/SCREENS.md): every screen, its design file, its API, its status.
3. [docs/SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md): architecture, auth, live events, server changes (S1–S5).
4. [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md): tokens, components, product rules.
5. [docs/TECH_STACK.md](docs/TECH_STACK.md) and [docs/PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md).
   Building in parallel with other sessions? [docs/WORK_SPLIT.md](docs/WORK_SPLIT.md) says which files your area owns, the memory gate for heavy commands, and your web preview port.
   Working in the cloud? [docs/CLOUD_AGENTS.md](docs/CLOUD_AGENTS.md) says what you can run (no phone, no iOS simulator) and how to start an Android build.
6. [design/README.md](design/README.md): the approved mockups. **The mockups are the source of truth for UI.**

## Hard rules

- **Build from the design.** Open the screen's PNG in `design/` and its HTML in `design/source/html/` for exact sizes (1 CSS px = 1 pt). When a generic skill and the mockup disagree, the mockup wins.
- **Product rules** (DESIGN_SYSTEM.md): code and agent output are view-only; documents (PDF, Office, images) open only through the native share menu, except Annotate on a tablet (PDFs, slides and pictures with pen ink); terminal only behind its setting; one tag per board card; Node has no new-chat page; Create is Node and Crew only; orange is only send/stop; amber is only "Needs you". No emoji in the app's own UI (page icons, pinned tiles, list rows, headings, empty states): use a monochrome line icon from `Icon`, or no icon, also when the API sends an emoji icon. Emoji in Node chat messages and message reactions still render, because that is the person's content.
- **Don't build what wasn't asked for.** Features marked later (Room, "Work here", push, voice) stay unbuilt and unlinked. Never link to a screen that isn't in SCREENS.md.
- **Expo Go first.** Everything must keep running in Expo Go (the owner has no paid Apple account). Before adding a library with native code, check it is in Expo Go. `expo-dev-client` is installed for the Android development build, so `npx @expo/agent-cli status` always reports "Expo Go: not compatible" for it; ignore those dev-client reasons. The real check: the library is in Expo Go's bundled modules for this SDK (`node_modules/expo/bundledNativeModules.json` and the Expo docs), and no app code imports a native module Expo Go lacks. If it isn't, stop and say so in the PR.
- **No backend code here.** A needed server change is a separate PR to `ensemblework/ensemble`; list it in SYSTEM_DESIGN.md section 13.
- **`src/vendor` is the web's code** (its ink layer and drawing package, copied by `scripts/sync-ink.mjs`). Never edit it here: change ensemblework/ensemble, then sync (`pnpm ink:sync <ensemble checkout>`, from its main only). `pnpm check` fails on a hand edit; `pnpm ink:verify` proves the copies match the commit and that it is on ensemble's main (run it before a pull request that syncs; it needs the network, and `GITHUB_TOKEN` if GitHub's rate limit refuses).
- **API calls only through `src/api`.** Screens never call `fetch`. Every endpoint gets a zod schema of the fields used, a fetcher, query keys and a hook, plus a mock in `src/mocks` (the `ensemble-app-api` skill).
- **Tokens only.** No hard-coded colours, radii or font sizes in screens; use `src/theme`.
- **No secrets** in the repo, ever. `EXPO_PUBLIC_*` values are public. The sign-in key lives in SecureStore only.
- **Docs change with the code.** Update SCREENS.md status and any affected doc in the same PR. Docs describe the current state; no history, and **no dates, timelines or deadlines in plans**.
- **Copy:** short plain sentences, British spelling, no em dashes or `--` in text users see.

## Expo has changed: do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json` (now **58**).
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v58.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt (an index of all Expo docs with corrections to common LLM misconceptions). Follow its links to the page you need; never answer from memory.

## Commands

```bash
pnpm install                 # dependencies (pnpm 12, hoisted node_modules)
pnpm start                   # dev server for Expo Go (iPhone) and the Android dev build; scan the QR code
pnpm start:lan               # same, with the QR code on the real LAN address (use on the owner's machine)
pnpm start:tunnel            # same, when the phone is not on the same Wi-Fi
pnpm start:tunnel:dev        # tunnel for the Android development build only
pnpm web                     # rough look in a browser (not a target platform)
pnpm check                   # typecheck + lint + tests + the whiteboard font copy + the vendored ink layer: run before every PR
pnpm ink:sync <ensemble checkout>  # copy the web's ink layer into src/vendor (from that checkout's origin/main)
npx expo install <package>   # ALWAYS use this to add packages (SDK-compatible versions)
npx expo install --fix       # fix incompatible versions
pnpm doctor                  # expo-doctor
npx @expo/agent-cli status   # devices and builds (its Expo Go line flags expo-dev-client: expected)
pnpm build:android           # EAS cloud build: installable Android APK
pnpm build:android:dev       # EAS cloud build: Android development build (the owner's Android phone)
pnpm skills:restore          # restore agent skills from skills-lock.json
```

## Navigation and routing

- **Expo Router.** Routes live in `src/app/`: every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, `Stack` and `useLocalSearchParams` from `expo-router`. In SDK 56+ never import from `@react-navigation/*`; use `expo-router/react-navigation`.
- Tabs are native tabs (`expo-router/native-tabs`); each tab has its own Stack. Needs me, Settings, Create and the sheets open from the root Stack (`src/app/_layout.tsx`).
- iPad: Agents, Node, Pages and More wrap their Stack in `SplitView` (`src/components/split-view.tsx`), so the list sits beside its detail from 700 pt wide. A list opens a row with `useOpenDetail()`, never `router.push`; scrolling screens keep a readable width (`readableContent`). Never fork a tablet screen.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Builds run in the cloud with EAS (`eas build`); no local Xcode or Android Studio. Profiles are in `eas.json`: `preview` (installable Android APK) and `development` (dev client). Free plans only: no paid Apple or Expo plan, so no EAS iPhone builds and no Expo cloud simulators; iPhone builds happen on the owner's Mac. There are **no** store submissions and **no** over-the-air update channels; don't add them. See [docs/RUNNING_ON_DEVICES.md](docs/RUNNING_ON_DEVICES.md).

- `ios/` and `android/` are generated (Continuous Native Generation). Never create or edit them by hand; configure native behaviour in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. A library with other native code needs a development build.
- Prefer Expo modules over third-party libraries, and check your skills before adding a dependency.

## Skills

Installed in `.agents/skills/` (Codex, Cursor, Copilot), linked into `.claude/skills/` (Claude Code) and `.grok/skills/` (Grok), pinned in `skills-lock.json`. Load the one that fits before you start:

| Task | Skill |
| --- | --- |
| Build or change a screen from the design | **`ensemble-app-build-screen`** (project) |
| Add or change an API call, live event or mock | **`ensemble-app-api`** (project) |
| Anything Expo; which Expo skill to use | `expo-overview` |
| Routes, tabs, stacks, sheets, headers | `expo-router` |
| Native-feeling UI, glass, SF Symbols, colours | `expo-native-ui` |
| Native controls (switch, segmented, menu, sheet) | `expo-ui` |
| Tokens and reusable components | `expo-design-system` |
| Motion, gestures, keyboard, haptics | `expo-animation` |
| Fetching, caching, loading / error / empty states | `expo-data-fetching` |
| Page editor (TipTap in a DOM component) | `expo-dom` |
| Native module (Quick Look, later) | `expo-module` |
| Development builds | `expo-dev-client` |
| Expo SDK upgrade | `expo-upgrade` |
| Folder layout | `expo-project-structure` |
| Third-party library setup | `expo-examples` |
| React Native performance (lists, renders) | `vercel-react-native-skills` |
| React patterns and composition | `vercel-react-best-practices`, `vercel-composition-patterns` |
| UI/UX review, accessibility, colour, type | `ui-ux-pro-max` |
| A bug you can't explain | `systematic-debugging` |
| Before saying "done" | `verification-before-completion` |
| Find or write more skills | `find-skills`, `skill-creator` |

## Done means

1. `pnpm check` passes (typecheck, lint, tests).
2. The screen was looked at on a phone (Expo Go on the iPhone) or, if you cannot run one, in `pnpm web` at 393 × 852, and you say which. A screen that changes on iPad is also looked at an iPad size (1024 × 1366 and 1366 × 1024). Attach screenshots to the PR.
3. Loading, error, empty and content states exist for anything that loads data.
4. It still runs in Expo Go.
5. SCREENS.md and any affected doc are updated in the same PR.

## Git

- Branch from `main`; PRs go to `main`. A fresh-eyes review before merging.
- There is no CI on purpose (it slowed work down). `pnpm check` on your machine is the gate; say in the PR that it passed.
- Never commit `.env*` (except `.env.example`), keys, signing files, or `node_modules`.
