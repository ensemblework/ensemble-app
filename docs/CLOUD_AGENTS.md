# Cloud agents

How Claude Code (cloud), Cursor / Grok Build cloud agents, GitHub Copilot's cloud agent and Codex (cloud) work on this repo, and what each needs from you once.

## What a cloud agent can and can't do here

| Can | Can't |
| --- | --- |
| Read the designs, docs and skills (all committed) | Open the app on your phone (Expo Go needs your dev server and your phone) |
| Write code and run `pnpm check` (typecheck, lint, tests) | Run the iOS simulator (no macOS in the cloud) |
| Look at screens with `pnpm web` in a browser, if the agent has one | Build an installable iPhone app or use Expo's cloud simulators (paid plans, not used) |
| Start an **Android APK build on EAS** (needs `EXPO_TOKEN`, below) | Sign in to Expo or Ensemble with your password |
| Open a pull request with screenshots | |

So the loop is: the agent opens a PR → you pull the branch and look at it in Expo Go (`pnpm start`) → merge. For Android, the agent can also attach an EAS build link.

## Automatic setup (already in the repo)

| Agent | File | What it does |
| --- | --- | --- |
| Claude Code (cloud) | `.claude/settings.json` (SessionStart hook) → `scripts/cloud-setup.sh` | Activates pnpm 12 and installs dependencies when a cloud session starts. Does nothing in local sessions |
| Cursor / Grok Build | `.cursor/environment.json` (`install`) → `scripts/cloud-setup.sh` | Same, when the agent's machine is built |
| GitHub Copilot | `.github/workflows/copilot-setup-steps.yml` | Node 24, pnpm, dependencies. Not CI: it runs only when Copilot starts |
| Codex (cloud) | none in the repo: set the setup script below | |

All agents read `AGENTS.md` and the skills in `.agents/skills/` (Claude Code via `.claude/skills/`, Grok via `.grok/skills/`).

## One-time settings per agent

You only need `EXPO_TOKEN` if you want agents to start EAS builds. Everything else works without it.

**Make the token first** (after `eas login` and `eas init`, see [RUNNING_ON_DEVICES.md](RUNNING_ON_DEVICES.md#accounts)): expo.dev → your avatar → **Account settings** → **Access tokens** → **Create token**, name it `cloud-agents`. Copy it once; Expo won't show it again. Revoke it there if it ever leaks.

| Agent | Where to put `EXPO_TOKEN` | Other settings |
| --- | --- | --- |
| Claude Code (cloud) | claude.ai/code → your environment → **Environment variables**: `EXPO_TOKEN=…` | Network access: add `expo.dev`, `api.expo.dev` and `storage.googleapis.com` to the allowed hosts (or choose full access). npm is allowed by default |
| Cursor / Grok Build | Cloud Agents dashboard → **Secrets** tab → `EXPO_TOKEN` | Pick Node 22 or newer if the environment asks |
| GitHub Copilot | Repo **Settings** → **Secrets and variables** → **Agents** → **Secrets** → `EXPO_TOKEN` | — |
| Codex (cloud) | chatgpt.com/codex → Settings → Environments → this repo → **Environment variables** (not Secrets: secrets disappear after setup) → `EXPO_TOKEN` | Setup script: `bash scripts/cloud-setup.sh`. Node 22+. Agent internet access: allow `expo.dev`, `api.expo.dev`, `storage.googleapis.com` |

Never paste the token into a file in the repo or into a chat with the agent.

## Commands for agents

```bash
pnpm check
```

```bash
pnpm web
```

Android APK on EAS (only after the first Android build was made on your computer, so the signing key exists on EAS):

```bash
npx --yes eas-cli@27 build --platform android --profile preview --non-interactive --no-wait
```

The command prints a build page link; put it in the PR.

## Rules for agents (also in AGENTS.md)

- Stay inside Expo Go: no new native modules without saying so in the PR.
- Never commit secrets, `.env.local`, keystores or tokens.
- Say in the PR how the change was checked (`pnpm check`, web preview, EAS build) and what you could not check.
