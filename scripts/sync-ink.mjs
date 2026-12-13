#!/usr/bin/env node
/**
 * The web's ink layer, vendored (docs/SYSTEM_DESIGN.md §3, "Pen ink on a page"). The app's page editor hosts the
 * same ink layer as Ensemble's web pages: these files are copied from one commit of ensemblework/ensemble, never
 * edited here. A fix goes to the web first, then a sync brings it.
 *
 *   node scripts/sync-ink.mjs --from <ensemble checkout> [--commit <sha>]   copy (default: that checkout's origin/main)
 *   node scripts/sync-ink.mjs --check                                      the copies are as synced (pnpm check)
 *   node scripts/sync-ink.mjs --check --from <ensemble checkout>           ...and match the commit in SOURCE.json
 *   node scripts/sync-ink.mjs --verify                                     ...fetching that commit from GitHub, and
 *                                                                          checking it is on main there (PR checklist;
 *                                                                          GITHUB_TOKEN, if set, lifts GitHub's rate limit)
 *
 * Files are read from the commit (`git show`), not the checkout's working tree. Only import specifiers change:
 * the drawing package and the web's undo helper point at their copies here, the web's block-id rules at the
 * app's own (src/dom/page-editor/block-ids.ts, kept in step with the web's page-blocks), `lucide-react` at the
 * app's list of single-icon imports (Metro would load the whole icon set), relative imports lose their `.js`, and
 * `"use client"` goes (Metro has no server components here). A commit must be on the checkout's origin/main.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR = 'src/vendor';
const SOURCE_FILE = `${VENDOR}/SOURCE.json`;
const REPO = 'ensemblework/ensemble';

const SOURCES = [
  {
    from: 'packages/drawing/src',
    to: `${VENDOR}/drawing`,
    files: ['anchor.ts', 'factory.ts', 'file.ts', 'index.ts', 'limits.ts', 'merge.ts', 'order.ts', 'render-spec.ts', 'spec.ts', 'stroke.ts', 'style.ts', 'types.ts', 'validate.ts'],
  },
  {
    from: 'apps/hub-web/components/ink',
    to: `${VENDOR}/ink`,
    files: ['bar.ts', 'context.ts', 'cursor.ts', 'cut.ts', 'driver.ts', 'element.ts', 'fine-pointer.ts', 'frame.tsx', 'geometry.ts', 'gestures.ts', 'history.ts', 'index.ts', 'ink.css', 'input.ts', 'overlay.tsx', 'pen-lock.ts', 'root.tsx', 'roving.ts', 'selection-bar.tsx', 'store.ts', 'surface.tsx', 'theme.ts', 'tool-row.tsx'],
  },
  { from: 'apps/hub-web/lib', to: `${VENDOR}/ink`, files: ['undo-ui.ts'] },
  { from: 'apps/hub-web/components/editor/page-ink', to: `${VENDOR}/page-ink`, files: ['anchors.ts', 'layout-pass.ts', 'ink-undo.ts'] },
  // Teach my handwriting's boxes, guide lines and glyphs (Settings › Handwriting, src/dom/handwriting).
  { from: 'apps/hub-web/components/handwriting', to: `${VENDOR}/handwriting`, files: ['teach.ts'] },
  // The PowerPoint reader the web's slide preview uses, for annotating slides on a tablet (src/dom/file-annotate).
  { from: 'apps/hub-web/lib/files', to: `${VENDOR}/files`, files: ['pptx.ts'] },
  // The whiteboard's pixel eraser: plain geometry over Excalidraw's freedraw shape (src/dom/whiteboard).
  { from: 'apps/hub-web/components/whiteboard', to: `${VENDOR}/whiteboard`, files: ['pixel-eraser.ts'] },
  // The paper behind ink: each background as CSS layers of small SVG tiles (pages, diagrams, whiteboards, the picker).
  { from: 'apps/hub-web/lib/draw', to: `${VENDOR}/draw`, files: ['paper.ts'] },
  // The backgrounds a drawing can have, their names, and how a stored value is read (src/api/hub/drawing.ts).
  { from: 'packages/shared-types/src', to: `${VENDOR}/shared`, files: ['drawing-backgrounds.ts'] },
];

const SPECIFIERS = new Map([
  ['@ensemble/drawing', '@/vendor/drawing'],
  ['../../lib/undo-ui', './undo-ui'],
  ['@/lib/undo-ui', '@/vendor/ink/undo-ui'],
  ['@ensemble/shared-types/page-blocks', '@/dom/page-editor/block-ids'],
  ['lucide-react', '@/dom/page-editor/ink-icons'],
  ['../ink/element', '@/vendor/ink/element'],
  ['@ensemble/shared-types/drawing-backgrounds', '@/vendor/shared/drawing-backgrounds'],
]);

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

/** One source file as the app keeps it. */
export function transform(text, { path, commit }) {
  const css = path.endsWith('.css');
  const header = css
    ? `/* Vendored from ${REPO}@${commit} ${path} by scripts/sync-ink.mjs. Do not edit: change the web, then sync. */\n`
    : `// Vendored from ${REPO}@${commit} ${path} by scripts/sync-ink.mjs. Do not edit: change the web, then sync.\n`;
  if (css) return header + text;
  const body = text
    .replace(/^(["'])use client\1;?\r?\n(\r?\n)?/, '')
    .replace(/(\bfrom\s+|\bimport\s+|\bimport\(\s*)(["'])([^"'\n]+)\2/g, (match, lead, quote, specifier) => {
      let next = SPECIFIERS.get(specifier) ?? specifier;
      if (next.startsWith('.') && next.endsWith('.js')) next = next.slice(0, -3);
      return `${lead}${quote}${next}${quote}`;
    });
  return header + body;
}

function git(checkout, args, { quiet = false } = {}) {
  return execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...(quiet ? { stdio: ['ignore', 'pipe', 'pipe'] } : {}) });
}

/** Every vendored file, made from `commit` of the checkout. */
function derive(checkout, commit) {
  const out = [];
  for (const source of SOURCES) {
    for (const file of source.files) {
      const path = `${source.from}/${file}`;
      const text = transform(git(checkout, ['show', `${commit}:${path}`]), { path, commit });
      out.push({ to: `${source.to}/${file}`, from: path, text });
    }
  }
  return out;
}

function listed(dir) {
  const files = [];
  if (!existsSync(dir)) return files;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listed(path));
    else files.push(relative(ROOT, path));
  }
  return files;
}

function argument(name) {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
}

function check(from) {
  const problems = [];
  if (!existsSync(join(ROOT, SOURCE_FILE))) {
    console.error(`sync-ink: ${SOURCE_FILE} is missing. Run node scripts/sync-ink.mjs --from <ensemble checkout>.`);
    process.exit(1);
  }
  const source = JSON.parse(readFileSync(join(ROOT, SOURCE_FILE), 'utf8'));
  const known = new Set(source.files.map((file) => file.to));
  // The files this script copies, and the ones SOURCE.json lists, are the same (a file added here was synced).
  const wanted = SOURCES.flatMap((item) => item.files.map((file) => ({ to: `${item.to}/${file}`, from: `${item.from}/${file}` })));
  for (const file of wanted) {
    const entry = source.files.find((row) => row.to === file.to);
    if (!entry) problems.push(`${file.to} is in scripts/sync-ink.mjs but was never synced (run the sync)`);
    else if (entry.from !== file.from) problems.push(`${file.to} came from ${entry.from}, not ${file.from}`);
  }
  for (const file of source.files) if (!wanted.some((row) => row.to === file.to)) problems.push(`${file.to} is in SOURCE.json but not in scripts/sync-ink.mjs`);
  for (const file of source.files) {
    const path = join(ROOT, file.to);
    if (!existsSync(path)) problems.push(`${file.to} is missing`);
    else if (sha256(readFileSync(path, 'utf8')) !== file.sha256) problems.push(`${file.to} was edited here (vendored files change only through a sync)`);
  }
  for (const dir of new Set(SOURCES.map((item) => item.to))) {
    for (const file of listed(join(ROOT, dir))) if (!known.has(file)) problems.push(`${file} is not from the web (remove it, or add it to scripts/sync-ink.mjs)`);
  }
  if (from) {
    for (const file of derive(from, source.commit)) {
      const path = join(ROOT, file.to);
      if (existsSync(path) && readFileSync(path, 'utf8') !== file.text) problems.push(`${file.to} differs from ${REPO}@${source.commit.slice(0, 10)} ${file.from}`);
    }
  }
  if (problems.length) {
    console.error(`sync-ink: the vendored ink layer is not as synced:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`sync-ink: ${source.files.length} vendored files match ${REPO}@${source.commit.slice(0, 10)}${from ? ' (checked against the commit)' : ''}.`);
}

/** A commit vendored must be on ensemble's main: a branch's ink (a pull request not merged yet) never ships here. */
function onMain(checkout, commit) {
  try {
    execFileSync('git', ['-C', checkout, 'merge-base', '--is-ancestor', commit, 'origin/main'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function sync(from, commitArg) {
  const commit = git(from, ['rev-parse', commitArg ?? 'origin/main']).trim();
  if (!onMain(from, commit)) {
    console.error(`sync-ink: ${commit.slice(0, 10)} is not on ${REPO}'s main (fetch the checkout, or wait for the pull request to merge).`);
    process.exit(1);
  }
  const files = derive(from, commit);
  for (const dir of new Set(SOURCES.map((item) => item.to))) rmSync(join(ROOT, dir), { recursive: true, force: true });
  for (const file of files) {
    const path = join(ROOT, file.to);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.text);
  }
  const source = { repo: REPO, commit, files: files.map((file) => ({ to: file.to, from: file.from, sha256: sha256(file.text) })) };
  writeFileSync(join(ROOT, SOURCE_FILE), `${JSON.stringify(source, null, 2)}\n`);
  console.log(`sync-ink: ${files.length} files from ${REPO}@${commit.slice(0, 10)}.`);
}

/** Stops with one line (no stack trace): `--verify` needs GitHub, and its failures are the network's. */
function fail(message) {
  console.error(`sync-ink: ${message}`);
  process.exit(1);
}

/** The first line of what a failed call said (a git error's stderr, or the error's message). */
function firstLine(error) {
  const text = String(error?.stderr || error?.cause?.message || error?.message || error);
  return text.trim().split('\n')[0];
}

/** Whether `commit` is on ensemblework/ensemble's main, by GitHub's compare (main is ahead of it, or it is main). */
async function onMainOnGitHub(commit) {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'ensemble-app-sync-ink' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  let response;
  try {
    response = await fetch(`https://api.github.com/repos/${REPO}/compare/${commit}...main`, { headers });
  } catch (error) {
    fail(`GitHub could not be reached (${firstLine(error)}); --verify needs the network.`);
  }
  if (response.status === 403 || response.status === 429) fail(`GitHub refused the compare (${response.status}, most likely its rate limit): try again later, or set GITHUB_TOKEN.`);
  if (!response.ok) fail(`GitHub's compare of ${commit.slice(0, 10)} with main answered ${response.status}.`);
  const { status } = await response.json();
  return status === 'ahead' || status === 'identical';
}

/**
 * `--check --from` against the pinned commit fetched from GitHub alone (ensemblework/ensemble is public), after
 * GitHub confirms the commit is on main (a shallow fetch cannot show that).
 */
async function verify() {
  const source = JSON.parse(readFileSync(join(ROOT, SOURCE_FILE), 'utf8'));
  if (!(await onMainOnGitHub(source.commit))) {
    console.error(`sync-ink: ${source.commit.slice(0, 10)} is not on ${REPO}'s main.`);
    process.exit(1);
  }
  const dir = mkdtempSync(join(tmpdir(), 'sync-ink-'));
  // Gone however this ends: `check` and `fail` stop the process.
  process.once('exit', () => rmSync(dir, { recursive: true, force: true }));
  git(dir, ['init', '-q']);
  try {
    git(dir, ['fetch', '-q', '--depth', '1', `https://github.com/${REPO}.git`, source.commit], { quiet: true });
  } catch (error) {
    fail(`${source.commit.slice(0, 10)} could not be fetched from GitHub (${firstLine(error)}).`);
  }
  check(dir);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const from = argument('--from');
  if (process.argv.includes('--verify')) await verify();
  else if (process.argv.includes('--check')) check(from);
  else if (from) sync(from, argument('--commit'));
  else {
    console.error('usage: node scripts/sync-ink.mjs --from <ensemble checkout> [--commit <sha>] | --check [--from <ensemble checkout>] | --verify');
    process.exit(64);
  }
}
