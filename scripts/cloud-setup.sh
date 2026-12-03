#!/usr/bin/env bash
# Prepares a cloud agent's machine for this repo: checks Node 22+, activates the
# pnpm version from package.json (corepack), and installs dependencies.
# Safe to run again; it skips the install when nothing changed.
#
# Used by:
#   Claude Code (cloud)   .claude/settings.json SessionStart hook
#   Cursor / Grok Build   .cursor/environment.json "install"
#   Codex (cloud)         environment setup script: bash scripts/cloud-setup.sh
#   Copilot               .github/workflows/copilot-setup-steps.yml does the same steps itself
#
# In a LOCAL Claude Code session the hook does nothing (CLAUDE_CODE_REMOTE is not "true").
set -euo pipefail

if [ -n "${CLAUDE_PROJECT_DIR:-}" ] && [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "$(dirname "$0")/.."

node_major=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
if [ "$node_major" -lt 22 ]; then
  echo "cloud-setup: Node 22 or newer is needed (found: ${node_major}). Choose Node 22 or 24 in the agent's environment settings." >&2
  exit 1
fi

export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
wanted=$(node -p 'require("./package.json").packageManager.split("@")[1]')
if [ "$(pnpm --version 2>/dev/null || true)" != "$wanted" ]; then
  corepack enable
  corepack prepare "pnpm@${wanted}" --activate
fi

hashes=node_modules/.cloud-setup.sha256
if ! sha256sum --check --status "$hashes" 2>/dev/null; then
  rm -f "$hashes"
  pnpm install --frozen-lockfile
  sha256sum scripts/cloud-setup.sh package.json pnpm-lock.yaml pnpm-workspace.yaml > "$hashes" || rm -f "$hashes"
fi

echo "cloud-setup: ready (node $(node -v), pnpm $(pnpm -v)). EAS CLI runs with: npx --yes eas-cli@27 <command>"
