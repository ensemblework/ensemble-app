# Ensemble app

**Ensemble** and **Ensemble Node** in one phone app. iPhone first, Android from the same code. Built with Expo (SDK 58) and React Native.

- **Ensemble**: Today, Agents (coding agents running on your paired computer), Needs me, Pages & Boards, Runs, Routines, Metrics, Files.
- **Ensemble Node**: chats with your nodes and crews.

The app is a client of the existing Ensemble API (`api.ensemblework.com`, self-hosted); there is no backend in this repo. It is for personal use and installed by hand: no App Store or Play Store.

> **Status:** every screen in the designs is in the app (milestones M2 to M8): Today, Agents, Needs me, Node, Pages & Boards, More and Settings, on the real API once you sign in and on the design fixtures in mock mode. A few details wait on server changes; what is left is listed in [docs/PLAN.md](docs/PLAN.md). The native extras (M9: Quick Look, Android push, voice) wait for development builds. Every screen's state: [docs/SCREENS.md](docs/SCREENS.md).

## Install on Android

Download the APK from the [latest release](https://github.com/ensemblework/ensemble-app/releases/latest) on the phone or tablet and open it. It works on its own (no dev server), on any network, with the real Ensemble once you sign in. Android asks once to allow installs from your browser. A newer release installs over the old one and keeps you signed in. iPhone and iPad: see [docs/RUNNING_ON_DEVICES.md](docs/RUNNING_ON_DEVICES.md).

## Run it

```bash
pnpm install
```

```bash
pnpm start:lan
```

Scan the QR code with **Expo Go** (App Store / Play Store). Sign in with a key for real data. Set `EXPO_PUBLIC_USE_MOCKS=1` to use the design fixtures with no account. Details, Android APKs, and iPhone options without a paid Apple account: [docs/RUNNING_ON_DEVICES.md](docs/RUNNING_ON_DEVICES.md).

## Docs

| Doc | What's in it |
| --- | --- |
| [docs/PLAN.md](docs/PLAN.md) | Milestones and how work is done |
| [docs/SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md) | Architecture, auth, live updates, files, server changes needed |
| [docs/TECH_STACK.md](docs/TECH_STACK.md) | Every library and why |
| [docs/SCREENS.md](docs/SCREENS.md) | Every screen: route, design, API, status |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Tokens, components, product rules |
| [docs/PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md) | Where things go |
| [docs/RUNNING_ON_DEVICES.md](docs/RUNNING_ON_DEVICES.md) | Accounts, iPhone, Android, friends' phones, EAS builds |
| [docs/CLOUD_AGENTS.md](docs/CLOUD_AGENTS.md) | Claude Code, Cursor / Grok, Copilot and Codex in the cloud: setup and secrets |
| [design/README.md](design/README.md) | The approved mockups |

## Working with coding agents

Rules for Claude Code, Codex, Cursor, Copilot and Grok are in [AGENTS.md](AGENTS.md). Agent skills (Expo's official skills, React Native, UI/UX, debugging, verification, and two project skills) are committed in `.agents/skills/` and linked for each agent, so cloud agents get them too. Restore or update them with:

```bash
pnpm skills:restore
```

## Checks

```bash
pnpm check
```

Typecheck, lint and tests (a few seconds). There is no GitHub CI on purpose: run this before every pull request.

## Related repos

- [ensemblework/ensemble](https://github.com/ensemblework/ensemble): the Ensemble web app, API, CLI and desktop app.
- [ensemblework/ensemble-node](https://github.com/ensemblework/ensemble-node): the Ensemble Node website.

## License

[FSL-1.1-MIT](LICENSE.md), the same as `ensemblework/ensemble`.
